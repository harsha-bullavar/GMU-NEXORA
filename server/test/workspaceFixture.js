// Loopback-only HTTP harness. The connection sees only pg_temp and pg_catalog;
// destroying the connection discards the entire fixture, including sequences.
import { registerInstitution } from "../src/institution.js";
import { registerResources } from "../src/resources.js";
import { resourceSchema } from "../src/resourceSchema.js";
import express from "express";
import { randomUUID } from "node:crypto";
import { workspaceSchema } from "../src/workspaceSchema.js";
import { registerWorkspace } from "../src/workspaceRoutes.js";
import { rateLimit } from "../src/assistantRoutes.js";

export async function fixture() {
  const { default: pool } = await import("../src/postgresClient.js");
  if (!["localhost","127.0.0.1"].includes(pool.options.host)) throw new Error("Local tests only");
  const client = await pool.connect();
  const query = client.query.bind(client);
  const a = randomUUID(), b = randomUUID();
  await query(`CREATE TEMP TABLE profiles (id uuid PRIMARY KEY, role text,college_id text,full_name text,department text);
    SET search_path TO pg_temp,pg_catalog;
    CREATE TEMP TABLE documents (LIKE public.documents); ALTER TABLE pg_temp.documents ADD PRIMARY KEY (id);
    CREATE TEMP TABLE activity_logs (user_id uuid,activity_type text CONSTRAINT activity_logs_activity_type_check
      CHECK (activity_type IN ('login','assistant')));`);
  const migrate = (workspaceSchema+resourceSchema).replaceAll("CREATE TABLE IF NOT EXISTS", "CREATE TEMP TABLE IF NOT EXISTS");
  await query(migrate);
  await query(migrate);
  await query("INSERT INTO profiles(id,role,full_name,department) VALUES ($1,'Faculty','Example Lecturer','Science'),($2,'Admin','Example Colleague','Math')",[a,b]);
  await query(`INSERT INTO documents (id,user_id,title,document_type,is_link) VALUES (1,$1,'Lecture material','Academic',false),
    (2,$1,'Project repository','Project',true),(3,$2,'Private','Other',false)`,[a,b]);

  // Pin one session for all requests so tests can never reach persistent tables.
  let last = Promise.resolve();
  async function connect() {
    let release;
    const previous = last;
    last = new Promise(done => { release = done; });
    await previous;
    return {query,release};
  }
  const db = {connect, async query(...args) {
    const c = await connect();
    try {return await query(...args);} finally {c.release();}
  }};
  const app = express();
  app.use(express.json());
  const auth = (req,res,next) => {
    const id = req.get("x-fixture");
    if (id !== a && id !== b) return res.sendStatus(401);
    req.user = { id };
    next();
  };
  registerWorkspace(app,auth,db,rateLimit);
  registerInstitution(app,auth,db,rateLimit,async user=>[a,b].includes(user));
  registerResources(app,auth,db,rateLimit);
  const server = app.listen(0,"127.0.0.1");
  await new Promise(resolve => server.once("listening",resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  async function request(path,method="GET",body,owner=a) {
    const response = await fetch(url + path, {
      method,headers:{"Content-Type":"application/json","x-fixture":owner},body:body && JSON.stringify(body),
    });
    return { status:response.status, ...await response.json().catch(()=>({})) };
  }
  return {a,b,query,db,request,url,async close() {
    server.close();
    await last;
    client.release(true);
    await pool.end();
  }};
}
