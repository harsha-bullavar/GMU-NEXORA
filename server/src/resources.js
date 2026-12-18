import express from "express";
import multer from "multer";
import { categories } from "./resourceSchema.js";

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const upload = multer({limits:{fileSize:10485760,files:1,fields:10,fieldSize:15000}}).single("file");
const join = `FROM academic_resources r JOIN department_memberships m
 ON m.department_id=r.department_id AND m.user_id=$1 AND m.active
 JOIN departments d ON d.id=r.department_id AND d.active JOIN profiles p ON p.id=r.author`;
const visibility = {
 directory:"r.status='approved'",
 mine:"r.author=$1",
 pending:"m.reviewer AND r.author<>$1 AND r.status='pending'"
};
const readable = Object.values(visibility).join(" OR ");
// Preserve PostgreSQL microseconds across the browser round trip.
const revision = "extract(epoch from r.updated_at)::text AS revision";
const columns = `r.id,r.title,r.category,r.subject,r.semester,r.academic_year,r.tags,r.description,
 r.department_id,d.name department,p.full_name contributor,r.status,r.published_at,r.updated_at,${revision},
 r.url IS NOT NULL AS external,
 CASE WHEN r.author=$1 THEN (SELECT comment FROM resource_reviews WHERE resource_id=r.id ORDER BY id DESC LIMIT 1) END feedback`;

function check(ok,message="Invalid resource details.",status=400) {
  if (!ok) throw Object.assign(new Error(message),{publicStatus:status});
}
function field(value,max,required=true) {
  check(typeof value==="string" && !value.includes("\0") && value.length<=max && (!required || value.trim()));
  return value.trim();
}
function metadata(body,file,previous) {
  const {department_id,title,subject,category,academic_year,semester,description="",tags="",url="",...extra}=body;
  check(!Object.keys(extra).length && typeof department_id==="string" && uuid.test(department_id));
  check(categories.includes(category) && ["number","string"].includes(typeof semester) && /^([1-9]|1[012])$/.test(semester));
  check(typeof academic_year==="string" && /^\d{4}-\d{2}$/.test(academic_year) &&
    (+academic_year.slice(0,4)+1)%100===+academic_year.slice(-2),"Use consecutive years, e.g. 2025-26.");
  const link=field(url,2048,false);
  if (link) {
    const u=URL.parse(link);
    check(!file && u?.protocol==="https:" && !u.username && !u.password && /^https:\/\//.test(link),"Choose a PDF or a valid HTTPS link.");
  } else if (file) {
    check(file.mimetype==="application/pdf" && /\.pdf$/i.test(file.originalname) &&
      /^%PDF-[12]\.\d/.test(file.buffer.subarray(0,8).toString("latin1")) &&
      /%%EOF\s*$/.test(file.buffer.subarray(-1024).toString("latin1")),"Choose a valid PDF.");
  } else check(previous,"Add a PDF or HTTPS link.");
  return [department_id,field(title,160),field(subject,100),category,academic_year,semester,
    field(description,3000,false),field(tags,250,false),link||null,file?.buffer||null];
}

async function mutate(q,user,id,action,body,file) {
  let old;
  if (id) {
    check(uuid.test(id));
    old=(await q(`SELECT r.status,r.author,m.reviewer,${revision} ${join} WHERE r.id=$2 AND (${readable})
      FOR UPDATE OF r FOR SHARE OF m,d`,[user,id])).rows[0];
    check(old,"Resource unavailable.",404);
  }
  const author=old?.author===user;
  if (action==="create" || action==="edit") {
    check(!id || (author && ["draft","rejected"].includes(old.status)),"Cannot edit this resource.",403);
    const values=metadata(body,file,old);
    check((await q("SELECT 1 FROM department_memberships m JOIN departments d ON d.id=m.department_id WHERE user_id=$1 AND department_id=$2 AND m.active AND d.active FOR SHARE",
      [user,values[0]])).rowCount,"Department membership required.",403);
    if (!id) {
      id=(await q(`INSERT INTO academic_resources(department_id,title,subject,category,academic_year,
        semester,description,tags,url,pdf,author) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [...values,user])).rows[0].id;
    } else {
      await q(`UPDATE academic_resources SET department_id=$1,title=$2,subject=$3,category=$4,academic_year=$5,
        semester=$6,description=$7,tags=$8,url=CASE WHEN $10::bytea IS NULL THEN coalesce($9,url) END,
        pdf=CASE WHEN $9::text IS NULL THEN coalesce($10,pdf) END,updated_at=now() WHERE id=$11`,[...values,id]);
    }
  } else if (action==="submit" || action==="delete") {
    check(!file && !Object.keys(body).length);
    check(author && (old.status==="draft" || (action==="submit" && old.status==="rejected")),"Action unavailable.",403);
    if (action==="submit") await q("UPDATE academic_resources SET status='pending',updated_at=now() WHERE id=$1",[id]);
  } else {
    check(!file && Object.keys(body).every(k=>k==="comment" || k==="revision"));
    check(!author && old.reviewer && old.status==="pending","Independent review required.",403);
    check(body.revision===old.revision,"Submission changed. Refresh and review the latest material before deciding.",409);
    const decision=action==="approve"?"approved":"rejected";
    const comment=field(body.comment??"",1500,decision==="rejected");
    await q("INSERT INTO resource_reviews(resource_id,reviewer,decision,comment) VALUES($1,$2,$3,$4)",[id,user,decision,comment]);
    await q(`UPDATE academic_resources SET status=$2,updated_at=now(),
      published_at=CASE WHEN $2='approved' THEN now() END WHERE id=$1`,[id,decision]);
  }
  await q("INSERT INTO resource_audit(actor,resource_id,action) VALUES($1,$2,$3)",[user,id,action]);
  await q("INSERT INTO activity_logs(user_id,activity_type) VALUES($1,$2)",[user,"resource_"+action]);
  if (action==="delete") await q("DELETE FROM academic_resources WHERE id=$1",[id]);
  return {id};
}

export async function resourceAnswer(query,user,plan) {
  const {intent,terms,mine,department=null}=plan;
  const scope=plan.review?visibility.pending:plan.submitted?"r.author=$1 AND r.status='pending'":mine?visibility.mine:visibility.directory;
  const rows=(await query(`SELECT r.id,r.title,r.subject,r.category,r.status,d.name ${join}
    WHERE ${scope} AND ($3::uuid IS NULL OR d.id=$3) AND NOT EXISTS (
      SELECT FROM unnest($2::text[]) term WHERE strpos(lower(concat_ws(' ',r.title,r.subject,r.category,d.name,r.tags)),term)=0)
    ORDER BY r.updated_at DESC LIMIT 8`,[user,terms,department])).rows;
  return {intent,answer:rows.length?"Matching academic resources":"No matching academic resources available.",
    sources:rows.map(r=>({kind:"resource",id:r.id,title:r.title,tab:plan.review?"pending":mine?"mine":"directory",
      detail:[r.name,r.subject,r.category,r.status].join(" · ")}))};
}

export function registerResources(app,auth,pool,limit) {
  const router=express.Router();
  app.use("/api/resources",(_req,res,next)=>{res.set("Cache-Control","private, no-store");next();},auth,limit(req=>req.user.id,90),router);
  const run=handler=>async(req,res)=>{
    try { await handler(req,res,req.user.id); }
    catch(e) {res.status(e.publicStatus||500).json({message:e.publicStatus?e.message:"Resource service unavailable."});}
  };
  router.get("/",run(async(req,res,user)=>{
    const department=req.query.department??null;
    check(department===null || (typeof department==="string" && uuid.test(department)));
    const {tab="directory",offset="0",summary}=req.query;
    check(typeof tab==="string" && Object.hasOwn(visibility,tab) && /^\d{1,7}$/.test(offset));
    const departments=(await pool.query(`SELECT d.id,d.name,m.reviewer,
      (SELECT count(*)::int FROM department_memberships f JOIN profiles p ON p.id=f.user_id
       WHERE f.active AND f.department_id=d.id AND lower(p.role)='faculty') faculty FROM departments d JOIN department_memberships m
      ON m.department_id=d.id WHERE m.user_id=$1 AND m.active AND d.active AND ($2::uuid IS NULL OR d.id=$2) ORDER BY d.name`,[user,department])).rows;
    check(!department || departments.length,"Department access unavailable.",403);
    if(tab==="pending") check(departments.some(d=>d.reviewer),"Reviewer access required.",403);
    const counts=(await pool.query(`SELECT count(*) FILTER(WHERE ${visibility.directory})::int directory,
      count(*) FILTER(WHERE ${visibility.mine})::int mine,count(*) FILTER(WHERE ${visibility.pending})::int pending ${join} WHERE ($2::uuid IS NULL OR d.id=$2)`,[user,department])).rows[0];
    const items=(await pool.query(`SELECT ${columns} ${join} WHERE ${visibility[tab]} AND ($4::uuid IS NULL OR d.id=$4)
      ORDER BY r.published_at DESC NULLS LAST,r.updated_at DESC,r.id LIMIT $2 OFFSET $3`,[user,summary?3:100,+offset,department])).rows;
    res.json({items,counts,departments,categories});
  }));
  router.get("/:id/download",run(async(req,res,user)=>{
    check(uuid.test(req.params.id));
    const row=(await pool.query(`SELECT r.pdf,r.url ${join} WHERE r.id=$2 AND (${readable})`,[user,req.params.id])).rows[0];
    check(row,"Resource unavailable.",404);
    if(row.url) return res.json({url:row.url});
    res.set({"X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox","Content-Type":"application/pdf",
      "Content-Disposition":"attachment; filename=academic-resource.pdf"}).send(row.pdf);
  }));
  const receive=(req,res,next)=>upload(req,res,error=>error?
    res.status(400).json({message:"Use a single PDF up to 10 MiB."}):next());
  const write=action=>run(async(req,res,user)=>{
    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      const data=await mutate(client.query.bind(client),user,req.params.id,action,req.body??{},req.file);
      await client.query("COMMIT");
      res.status(action==="create"?201:200).json(data);
    } catch(error) {await client.query("ROLLBACK");throw error;}
    finally {client.release();}
  });
  router.post("/",receive,write("create"));
  router.put("/:id",receive,write("edit"));
  router.delete("/:id",write("delete"));
  for(const action of ["submit","approve","reject"]) router.post("/:id/"+action,write(action));
}
