import { recordActivity } from "./dashboard.js";
import express from "express";
import { randomUUID } from "node:crypto";
import { cleanQuestion, interpret } from "./assistantLanguage.js";
import { answerQuestion, findDocuments, getDirectory, getProfile } from "./assistantService.js";

export const historySchema = `CREATE TABLE IF NOT EXISTS assistant_history (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  turns JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;

export function rateLimit(key, maximum) {
  const windows = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [id, entry] of windows) if (entry.end <= now) windows.delete(id);
    const id = key(req);
    const entry = windows.get(id) || { end: now + 60000, count: 0 };
    windows.set(id, entry);
    if (++entry.count > maximum) {
      res.set("Retry-After", String(Math.ceil((entry.end - now) / 1000)));
      return res.status(429).json({ success: false, message: "Too many requests. Please try again in a minute." });
    }
    next();
  };
}

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail = (res, status, message) => res.status(status).json({ success: false, message });

export function registerAssistant(app, requireAuth, pool) {
  const routes = express.Router();
  routes.use(["/assistant", "/documents/search"], (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  }, rateLimit(req => req.ip, 120), requireAuth, rateLimit(req => req.user.id, 30));

  async function handle(req, res) {
    const owner = req.user.id;
    const search = req.path === "/documents/search";
    const asking = req.method === "POST";
    const question = cleanQuestion(search ? req.query.q : req.body?.question);
    if ((search || asking) && !question) {
      return fail(res, 400, "Enter a question of up to 400 characters without credentials or URLs.");
    }
    const requestId = req.body?.requestId ?? randomUUID();
    const choice = req.body?.facultyId;
    if (typeof requestId !== "string" || !uuid.test(requestId) ||
        (choice !== undefined && (typeof choice !== "string" || !uuid.test(choice)))) {
      return fail(res, 400, "Invalid selection. Please try again.");
    }

    const client = await pool.connect();
    const query = client.query.bind(client);
    try {
      const profile = await getProfile(query, owner);
      // Roles are editable in the existing profile UI. No role grants access
      // to other users' documents, profiles or conversation history.
      if (!profile || !["faculty", "hod", "admin"].includes(profile.role?.trim().toLowerCase())) {
        return fail(res, 403, "A supported university profile is required.");
      }
      if (search) {
        const plan = interpret(question);
        const rows = await findDocuments(query, owner, plan.intent.startsWith("document_") ?
          plan : { terms: question.toLowerCase().split(/\s+/) });
        return res.json({ documents: rows });
      }
      let directory;
      const department=req.query.department;
      if(department!==undefined && (typeof department!=="string" || !uuid.test(department))) return fail(res,400,"Invalid department.");
      const context = { department, query, profile, owner, directory: () => directory ??= getDirectory(query) };
      await query("BEGIN");
      try {
        // Serialize clear and send across tabs, including the first turn.
        await query("SELECT pg_advisory_xact_lock(hashtextextended($1, 1))", [owner]);
        if (req.method === "DELETE") {
          await query("DELETE FROM assistant_history WHERE user_id = $1", [owner]);
          await query("COMMIT");
          return res.json({ success: true });
        }
        const { rows } = await query("SELECT turns FROM assistant_history WHERE user_id = $1", [owner]);
        const turns = rows[0]?.turns || [];
        // Rehydrate from live records. Never persist answers, links, tokens or
        // profile details, and never resurrect a deleted document on refresh.
        async function render(turn) {
          const result = await answerQuestion(context, turn.question, turn.selection);
          return { success: true, ...turn, ...result };
        }
        if (!asking) {
          const history = [];
          for (const turn of turns) history.push(await render(turn));
          await query("COMMIT");
          return res.json({ success: true, history });
        }
        const existing = turns.find(t => t.requestId === requestId);
        if (existing) {
          const response = await render(existing);
          await query("COMMIT");
          return res.json(response);
        }
        const previous = turns.at(-1);
        const prompt = previous && interpret(previous.question).askName && interpret(question).intent === "unknown" &&
          /^[\p{L}\p{M} .-]+$/u.test(question) ? "Who is " + question + "?" : question;
        const plan = interpret(prompt);
        let selection;
        if (choice) {
          if (!plan.intent.startsWith("faculty_") || !(await context.directory()).some(row => row.id === choice)) {
            await query("ROLLBACK");
            return fail(res, 400, "Select a listed faculty member.");
          }
          selection = choice;
        } else if (plan.follow && turns.length) {
          selection = (await render(turns.at(-1))).selected;
        }
        const turn = { question: prompt, requestId, selection, timestamp: new Date().toISOString() };
        const response = await render(turn);
        // Preserve the exact confirmed identity for follow-ups across refresh.
        if (response.selected) turn.selection = response.selected;
        await query(`INSERT INTO assistant_history (user_id, turns) VALUES ($1, $2)
          ON CONFLICT (user_id) DO UPDATE SET turns = excluded.turns, updated_at = NOW()`,
          [owner, JSON.stringify([...turns, turn].slice(-20))]);
        await query("COMMIT");
        await recordActivity(query, owner, "assistant");
        return res.json(response);
      } catch (error) {
        await query("ROLLBACK");
        throw error;
      }
    } finally {
      client.release();
    }
  }
  const endpoint = (req, res) => handle(req, res).catch(() =>
    fail(res, 503, "This information is temporarily unavailable. Please try again."));
  routes.post("/assistant", endpoint);
  routes.get("/assistant/history", endpoint);
  routes.delete("/assistant/history", endpoint);
  routes.get("/documents/search", endpoint);
  app.use("/api", routes);
}
