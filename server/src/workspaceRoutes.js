import express from "express";
import { listWorkspace, workspaceOverview } from "./workspaceData.js";

class Invalid extends Error {}
const uuid = /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const validId = id => typeof id === "string" && uuid.test(id);
const tables = { bookmarks: "bookmarks", notes: "quick_notes", reminders: "reminders" };
const noteFields = ["title","content","category","color_label","is_pinned","is_archived"];
const reminderFields = ["title","description","category","priority","due_date","due_time","timezone","is_completed"];

function checkFields(body, allowed) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length ||
      Object.keys(body).some(key => !allowed.includes(key))) throw new Invalid("Check the submitted fields.");
  for (const key of ["is_pinned","is_archived","is_completed"]) {
    if (key in body && typeof body[key] !== "boolean") throw new Invalid("Invalid status.");
  }
  if ("request_id" in body && !validId(body.request_id)) throw new Invalid("Invalid request identifier.");
}

function text(value, max, field, optional = false) {
  if (typeof value !== "string" || (!optional && !value.trim()) || value.length > max || value.includes("\0")) {
    throw new Invalid("Check " + field + " (maximum " + max + " characters).");
  }
  return value;
}

function choose(value, options) {
  if (!options.includes(value)) throw new Invalid("Choose a valid category, label or priority.");
  return value;
}

export function validateItem(kind, data) {
  if (kind === "notes") return {
    title: text(data.title,120,"title").trim(),
    content: text(data.content,10000,"content"),
    category: choose(data.category === undefined ? "General" : data.category, ["General","Academic","Research","Meeting","Project","Personal"]),
    color_label: choose(data.color_label ?? null, [null,"Gold","Rose","Sage","Sky"]),
    is_archived: data.is_archived ?? false,
  };
  const date = data.due_date;
  const time = data.due_time ?? "";
  const zone = data.timezone;
  if (typeof date !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) {
    throw new Invalid("Choose a valid due date.");
  }
  if (typeof time !== "string" || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) throw new Invalid("Choose a valid time.");
  if (typeof zone !== "string" || !/^[a-zA-Z0-9_+/-]{1,80}$/.test(zone)) throw new Invalid("Invalid time zone.");
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); }
  catch { throw new Invalid("Invalid time zone."); }
  return {
    title: text(data.title,150,"title").trim(),
    description: text(data.description === undefined ? "" : data.description,2000,"description",true),
    category: choose(data.category === undefined ? "Other" : data.category, ["Assignment","Examination","Project","Meeting","Personal","Other"]),
    priority: choose(data.priority === undefined ? "Medium" : data.priority, ["High","Medium","Low"]),
    due_date: date, timezone: zone, due_time: time,
  };
}

async function saveItem(query, owner, kind, body, old) {
  const data = { ...old, ...body };
  const fields = kind === "bookmarks" ? {} : validateItem(kind, data);
  let event;
  if (kind === "reminders") {
    const { due_date, due_time, timezone } = fields;
    delete fields.due_time;
    fields.due_at = null;
    if (due_time) {
      const wall = due_date + " " + due_time;
      const { rows: [converted] } = await query(`SELECT instant,
        to_char(instant AT TIME ZONE $2,'YYYY-MM-DD HH24:MI') AS local_time
        FROM (SELECT $1::timestamp AT TIME ZONE $2 AS instant) input`, [wall, timezone]);
      if (converted.local_time !== wall) throw new Invalid("That time does not exist on this date in the selected zone.");
      fields.due_at = converted.instant;
    }
    fields.completed_at = data.is_completed ? old?.completed_at ?? new Date() : null;
    event = !old ? "reminder_created" : old.is_completed !== !!data.is_completed ?
      (data.is_completed ? "reminder_completed" : "reminder_reopened") : "reminder_updated";
  } else {
    fields.pinned_at = data.is_pinned ? old?.pinned_at ?? new Date() : null;
    if (kind === "notes") event = !old ? "note_created" : old.is_archived !== fields.is_archived ?
      (fields.is_archived ? "note_archived" : "note_restored") : "note_updated";
  }
  // Field identifiers are exclusively from the server-side projections above.
  const keys = Object.keys(fields);
  const values = Object.values(fields);
  const placeholders = keys.map((_, i) => "$" + (i+1));
  if (old) {
    if (keys.every(key => (old[key] instanceof Date ? old[key].getTime() : old[key]) ===
        (fields[key] instanceof Date ? fields[key].getTime() : fields[key]))) return { id: old.id };
    const set = keys.map((key,i) => key + "=" + placeholders[i]);
    if (kind !== "bookmarks") set.push("updated_at=now()");
    await query(`UPDATE ${tables[kind]} SET ${set.join(",")} WHERE id=$${keys.length+1} AND user_id=$${keys.length+2}`,
      [...values,old.id,owner]);
    return { id: old.id, event };
  }
  const { rows } = await query(`INSERT INTO ${tables[kind]} (${keys.join(",")},user_id,request_id)
    VALUES (${placeholders.join(",")},$${keys.length+1},$${keys.length+2})
    ON CONFLICT (user_id,request_id) DO NOTHING RETURNING id`, [...values,owner,body.request_id ?? null]);
  if (!rows.length) return { duplicate: true };
  return { id: rows[0].id, event };
}

async function addBookmark(query, owner, body) {
  checkFields(body, ["document_id","faculty_id"]);
  const doc = "document_id" in body;
  if (Object.keys(body).length !== 1 || (doc ? !Number.isSafeInteger(body.document_id) ||
      body.document_id < 1 || body.document_id > 2147483647 : !validId(body.faculty_id))) {
    throw new Invalid("Choose one document or faculty profile.");
  }
  const sql = doc ?
    "INSERT INTO bookmarks (user_id,document_id) SELECT $1,id FROM documents WHERE user_id=$1 AND id=$2" :
    "INSERT INTO bookmarks (user_id,faculty_id) SELECT $1,id FROM profiles WHERE id=$2 AND lower(role)='faculty'";
  const { rows } = await query(sql + " ON CONFLICT DO NOTHING RETURNING id", [owner,doc ? body.document_id : body.faculty_id]);
  if (!rows.length) return { duplicate: true };
  return { id: rows[0].id, event: doc ? "bookmark_document" : "bookmark_faculty" };
}

export function registerWorkspace(app, auth, pool, limit) {
  const routes = express.Router();
  const kinds = Object.keys(tables);
  routes.use(["/workspace", ...kinds.map(k => "/" + k)], (_req,res,next) => {
    res.set("Cache-Control","private, no-store");
    next();
  }, limit(req => req.ip,360),auth,limit(req => req.user.id,180));

  async function handle(req,res) {
    const owner = req.user.id;
    const { kind,id } = req.params;
    const query = pool.query.bind(pool);
    if (!kind) return res.json(await workspaceOverview(query,owner));
    if (!kinds.includes(kind)) throw new Invalid("Invalid resource.");
    if (id && !validId(id)) throw new Invalid("Invalid item.");
    if (req.method === "GET") {
      const offset = req.query.offset ?? "0";
      if (typeof offset !== "string" || !/^\d{1,8}$/.test(offset)) throw new Invalid("Invalid offset.");
      const items = await listWorkspace(query, owner, kind, { id, offset: id ? 0 : Number(offset) });
      if (id && !items.length) return res.status(404).json({ message: "Item unavailable." });
      return res.json(id ? { item: items[0] } : { items, total: items[0]?.total ?? 0 });
    }
    const creating = req.method === "POST";
    const client = await pool.connect();
    const run = client.query.bind(client);
    try {
      await run("BEGIN");
      let result;
      if (creating && kind === "bookmarks") {
        result = await addBookmark(run,owner,req.body);
      } else {
        let old;
        if (!creating) {
          await run(`SELECT id FROM ${tables[kind]} WHERE id=$1 AND user_id=$2 FOR UPDATE`,[id,owner]);
          [old] = await listWorkspace(run,owner,kind,{ id });
          if (!old) {
            await run("ROLLBACK");
            return res.status(404).json({ message: "Item unavailable." });
          }
        }
        if (req.method === "DELETE") {
          await run(`DELETE FROM ${tables[kind]} WHERE id=$1 AND user_id=$2`,[id,owner]);
          result = { id, event: { notes:"note_deleted", bookmarks:"bookmark_removed", reminders:"reminder_deleted" }[kind] };
        } else {
          const keys = { bookmarks:["is_pinned"], notes:noteFields, reminders:reminderFields }[kind];
          checkFields(req.body,creating ? [...keys.filter(k=>!["is_completed","is_archived"].includes(k)), "request_id"] : keys);
          result = await saveItem(run,owner,kind,req.body,old);
        }
      }
      if (result.duplicate) {
        await run("ROLLBACK");
        return res.status(409).json({ message: "Already saved or resource unavailable. Refresh your workspace." });
      }
      if (result.event) {
        await run("INSERT INTO activity_logs (user_id,activity_type) VALUES ($1,$2)",[owner,result.event]);
      }
      await run("COMMIT");
      res.status(creating ? 201 : 200).json({ success:true, id:result.id });
    } catch (error) {
      await run("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  const endpoint = (req,res) => handle(req,res).catch(error => {
    if (error instanceof Invalid) return res.status(400).json({ message: error.message });
    if (error.code === "23503") return res.status(409).json({ message: "Profile or resource unavailable." });
    if (["22023","22008","23514"].includes(error.code)) return res.status(400).json({ message: "Check the selected date and fields." });
    res.status(503).json({ message: "Workspace unavailable. Please try again." });
  });
  routes.get("/workspace/overview",endpoint);
  routes.route("/:kind(bookmarks|notes|reminders)").get(endpoint).post(endpoint);
  routes.route("/:kind(bookmarks|notes|reminders)/:id").get(endpoint).patch(endpoint).delete(endpoint);
  app.use("/api",routes);
}
