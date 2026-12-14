import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { activitySchema, keywords, overview, recordActivity, registerDashboard } from "../src/dashboard.js";
import { rateLimit } from "../src/assistantRoutes.js";

test("dashboard search validates length, punctuation and case", () => {
  assert.deepEqual(keywords(" CSE-IY  Notes! "), ["cse", "iy", "notes"]);
  for (const value of [null, "   ", "%_", "x".repeat(101), ["injected"]]) assert.deepEqual(keywords(value), []);
});

test("dashboard reports partial and complete failures without invented counts", async () => {
  const result = await overview(async sql => {
    if (sql.includes("assistant_history")) throw Error();
    return { rows: [] };
  }, {});
  assert.equal(result.statistics.savedQueries, null);
  assert.deepEqual(result.recentActivities, []);
  await assert.rejects(overview(async () => { throw Error(); }, {}));
});

test("dashboard PostgreSQL and HTTP lifecycle, session-local tables only", {
  skip: process.env.NEXORA_TEST_DB !== "local",
}, async t => {
  const { default: pool } = await import("../src/postgresClient.js");
  assert.ok(["localhost", "127.0.0.1"].includes(pool.options.host));
  const client = await pool.connect();
  t.after(async () => { client.release(true); await pool.end(); });
  // Keep all fixture requests on a single connection to the temporary schema.
  let queue = Promise.resolve();
  const query = (...args) => {
    const result = queue.then(() => client.query(...args));
    queue = result.then(() => {}, () => {});
    return result;
  };
  const { rows } = await query("SELECT id FROM profiles LIMIT 2");
  const [a, b] = rows.map(row => row.id);
  assert.ok(a && b, "This integration test needs two local profiles");
  await query(`CREATE TEMP TABLE profiles AS SELECT id,full_name,role,department,profile_image_url FROM public.profiles WHERE false;
    ALTER TABLE pg_temp.profiles ADD PRIMARY KEY (id);
    CREATE TEMP TABLE documents (LIKE public.documents);
    ALTER TABLE pg_temp.documents ADD PRIMARY KEY (id);
    CREATE TEMP TABLE assistant_history (user_id uuid PRIMARY KEY, turns jsonb);
    SET search_path TO pg_temp`);
  await query(activitySchema.replace("CREATE TABLE", "CREATE TEMP TABLE"));
  await query("INSERT INTO pg_temp.profiles(id,full_name,role,department) VALUES ($1,'Example','Faculty','Test-Dept'), ($2,'Second','Admin','Other')", [a,b]);

  const app = express();
  registerDashboard(app, (req,res,next) => {
    const id = { first: a, second: b }[req.get("X-Test")];
    if (!id) return res.sendStatus(401);
    req.user = { id };
    next();
  }, query, rateLimit);
  const server = app.listen(0,"127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  const get = async (path="overview", user="first") => {
    const r = await fetch("http://127.0.0.1:" + server.address().port + "/api/dashboard/" + path, { headers: { "X-Test": user } });
    return { status: r.status, ...await r.json().catch(() => ({})) };
  };
  assert.equal((await get("overview","expired")).status,401);
  assert.equal((await get("search?q=x","expired")).status,401);
  assert.equal((await get("search?q=")).status,400);
  const empty = await get();
  assert.deepEqual(empty.statistics, { totalDocuments:0, facultyCount:1, savedQueries:0, recentUploads:0 });
  assert.deepEqual(empty.recentActivities, []);
  await recordActivity(query,a,"login");
  await query(`INSERT INTO pg_temp.documents (id,user_id,title,description,document_type,tags,is_link,created_at)
    SELECT n,$1,'Sample '||n,'class material','lecture','revision',n=7,localtimestamp - n * interval '1 day' FROM generate_series(1,7) n`,[a]);
  await query("INSERT INTO pg_temp.documents (id,user_id,title,created_at,is_link) VALUES (8,$2,'Private',now(),false),(9,$1,'Latest',now(),false)",[a,b]);
  await recordActivity(query,a,"upload",9);
  await recordActivity(query,a,"link",7);
  await recordActivity(query,a,"upload",8);
  await query("UPDATE pg_temp.profiles SET department='New dept' WHERE id=$1",[a]);
  await recordActivity(query,a,"profile");
  await query("INSERT INTO pg_temp.assistant_history VALUES ($1,$2)",[a,JSON.stringify(Array(20).fill({}))]);
  await recordActivity(query,a,"assistant");
  const data = await get("overview?user_id=" + b);
  assert.equal(data.profile.department,"New dept");
  assert.deepEqual(data.statistics, { totalDocuments:8, facultyCount:1, savedQueries:20, recentUploads:7 });
  assert.equal(data.recentDocuments.length,5);
  assert.equal(data.recentDocuments[0].title,"Latest");
  assert.deepEqual(data.recentActivities.map(e=>e.activity_type),["assistant","profile","link","upload","login"]);
  assert.equal((await get("overview","second")).recentActivities.length,0);
  assert.equal((await get("search?q=private")).documents.length,0);
  assert.equal((await get("search?q=PRIVATE","second")).documents.length,1);
  assert.equal((await get("search?q=example+dep")).faculty.length,1);
  assert.equal((await get("search?q=Class+rev+lect")).documents.length,5);
  assert.equal((await get("search?q=latest")).documents.length,1);
  await query("DELETE FROM pg_temp.documents WHERE id=9");
  await recordActivity(query,a,"delete");
  await query("DELETE FROM pg_temp.assistant_history WHERE user_id=$1",[a]);
  const updated = await get();
  assert.equal(updated.statistics.totalDocuments,7);
  assert.equal(updated.statistics.savedQueries,0);
  assert.equal(updated.recentActivities.length,5);
  assert.equal(updated.recentActivities[0].activity_type,"delete");
  assert.equal(JSON.stringify(updated).includes("Latest"),false);
  assert.equal((await get("search?q=latest")).documents.length,0);
});
