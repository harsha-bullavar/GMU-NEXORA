import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { cleanQuestion, interpret } from "../src/assistantLanguage.js";
import { answerQuestion } from "../src/assistantService.js";
import { registerAssistant, historySchema } from "../src/assistantRoutes.js";

test("conversation, variations and scope", () => {
  for (const q of ["Hi", "HELLO!", "hey", "Good morning"]) assert.equal(interpret(q).intent, "greeting");
  for (const q of ["What can you help me with?", "Who are you?", "Help"]) assert.equal(interpret(q).intent, "help");
  assert.equal(interpret("Thank you").intent, "thanks");
  assert.equal(interpret("Show recent notices.").intent, "notices");
  assert.equal(interpret("Who won the 2011 Cricket World Cup?").intent, "unknown");
  assert.equal(interpret("Show my Gmail messages").intent, "unknown");
  assert.deepEqual(interpret("List FACULITY belonging to CSE-IY").terms, ["cse", "iy"]);
  assert.deepEqual(interpret("Find my Sample Résumé.").terms, ["sample", "resume"]);
  assert.deepEqual(interpret("Show my GitHub link").terms, ["github"]);
  assert.equal(interpret("How many documents do I have?").intent, "document_count");
  assert.equal(interpret("How many faculty members are available?").intent, "faculty_count");
});

test("reject invalid or credential-shaped input", () => {
  for (const q of ["", " \n", null, {}, "a".repeat(401), "password", "Bearer " + randomUUID()]) {
    assert.equal(cleanQuestion(q), "");
  }
});

test("faculty answers use only directory fields and clarify before following up", async () => {
  const directory = async () => ["A", "B"].map((department, i) => ({
    department, id: String(i), full_name: "Example T", role: "Faculty", phone: "PRIVATE",
  }));
  const ask = (q, id) => answerQuestion({ directory }, q, id);
  const ambiguous = await ask("Who is Example T?");
  assert.equal(ambiguous.intent, "faculty_clarify");
  assert.ok(!JSON.stringify(ambiguous).includes("PRIVATE"));
  assert.match((await ask("Which department does he belong to?")).answer, /Which faculty/);
  assert.match((await ask("Which department does he belong to?", "1")).answer, /Department: B/);
  assert.match((await ask("Show previous faculty members")).answer, /does not record/);
  assert.match((await ask("What subjects does he teach?", "0")).answer, /Not specified/);
  assert.match((await ask("Who is Professor XYZ123?")).answer, /couldn't find/);
});

test("PostgreSQL + HTTP integration using temporary tables and simulated identity", {
  skip: process.env.NEXORA_TEST_DB !== "local",
}, async t => {
  const { default: pool } = await import("../src/postgresClient.js");
  assert.ok(["localhost", "127.0.0.1"].includes(pool.options.host));
  const client = await pool.connect();
  t.after(async () => { client.release(true); await pool.end(); });
  // Session-private shadow tables. No writes to the application's tables or sequences.
  await client.query(`CREATE TEMP TABLE profiles (LIKE public.profiles INCLUDING CONSTRAINTS INCLUDING INDEXES);
    CREATE TEMP TABLE documents (LIKE public.documents);
    CREATE TEMP TABLE assistant_history (LIKE public.assistant_history INCLUDING INDEXES INCLUDING DEFAULTS);
    CREATE TEMP TABLE activity_logs (user_id uuid, activity_type text, document_id integer);
    SET search_path TO pg_temp`);
  assert.ok(historySchema.includes("IF NOT EXISTS"));
  const a = randomUUID(), b = randomUUID(), blocked = randomUUID();
  await client.query(`INSERT INTO profiles (id, email, full_name, department, role)
    SELECT id, id::text, 'Sample Person', dept, access FROM
    (VALUES ($1::uuid,'CSE-IY','Faculty'),($2::uuid,'Physics','Faculty'),($3::uuid,'Other','Unsupported')) x(id,dept,access)`, [a,b,blocked]);
  const app = express();
  app.use(express.json());
  registerAssistant(app, (req, res, next) => {
    const id = { a, b, blocked }[req.get("X-Test-User")];
    if (!id) return res.sendStatus(401);
    req.user = { id };
    next();
  }, { connect: async () => ({ query: client.query.bind(client), release() {} }) });
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  const request = async (path, user, method = "GET", body) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      headers: { "X-Test-User": user, "Content-Type": "application/json" },
      method, body: JSON.stringify(body),
    });
    return { status: response.status, ...await response.json().catch(() => ({})) };
  };
  const ask = (question, extra = {}, user = "a") => request("assistant", user, "POST", { question, ...extra });
  const history = user => request("assistant/history", user);
  assert.equal((await ask("Hello", {}, "expired")).status, 401);
  assert.equal((await ask("Hello", {}, "blocked")).status, 403);
  for (const q of ["", " ", "x".repeat(401)]) assert.equal((await ask(q)).status, 400);
  assert.equal((await ask("What is my department?", { user_id: b })).answer, "Department: CSE-IY");
  assert.equal((await ask("Who is Sample Person?")).intent, "faculty_clarify");
  const requestId = randomUUID();
  for (let i = 0; i < 2; i++) assert.equal((await ask("Who is Sample Person?", { facultyId: b, requestId })).selected, b);
  assert.match((await ask("Which department does he belong to?")).answer, /Physics/);
  assert.equal((await history("a")).history.length, 4);
  assert.equal((await client.query("SELECT 1 FROM activity_logs WHERE user_id=$1 AND activity_type='assistant'", [a])).rowCount, 4);
  assert.equal((await history("b")).history.length, 0);
  assert.equal((await ask("Show my documents")).sources.length, 0);
  await client.query(`INSERT INTO documents (user_id,id,title,document_type,file_type,tags,content,created_at,is_link,external_link)
    VALUES ($1,1,'Sample Resume','project','application/pdf','placement','indexed keyword',NOW(),false,null),
           ($1,2,'Code','reference',null,'git',null,NOW(),true,'https://github.com/'),
           ($2,3,'Private Sample','note','image/png',null,null,NOW(),false,null)`,[a,b]);
  for (const q of ["Find my Sample Resume", "List my PDFs", "Show my project documents",
    "Find my placement", "Find my indexed keyword", "Show my Github link", "Show my reference materials"]) {
    assert.equal((await ask(q)).sources.length, 1);
  }
  assert.equal((await ask("Recent uploads")).sources.length, 2);
  assert.equal((await ask("Show my documents uploaded today")).sources.length, 2);
  assert.equal((await ask("Show my documents from yesterday")).sources.length, 0);
  assert.equal((await ask("Show my images")).sources.length, 0);
  assert.equal((await ask("Show my images", {}, "b")).sources.length, 1);
  assert.equal((await request("documents/search?q=Sample", "a")).documents.length, 1);
  assert.equal((await request("documents/search?q=Private", "a")).documents.length, 0);
  assert.equal((await request("documents/search?q=Private", "expired")).status, 401);
  await client.query("DELETE FROM pg_temp.documents WHERE user_id=$1", [a]);
  assert.equal((await ask("Show my documents")).sources.length, 0);
  assert.ok((await history("a")).history.every(turn => !turn.sources.some(s => s.kind === "document")));
  assert.equal((await request("assistant/history", "a", "DELETE")).status, 200);
  assert.equal((await history("a")).history.length, 0);
  assert.equal((await history("b")).history.length, 1);
  await ask("Find a faculty member", {}, "b");
  assert.equal((await ask("Sample Person", {}, "b")).intent, "faculty_clarify");
  let status;
  for (let i = 0; i < 31; i++) {
    status = (await history("b")).status;
    if (status === 429) break;
  }
  assert.equal(status, 429);
});
