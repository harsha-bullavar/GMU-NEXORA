import express from "express";

const uuid=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function requireValue(ok,message="Invalid request.",status=400) {
  if(!ok) throw Object.assign(new Error(message),{publicStatus:status});
}
function id(value) {
  requireValue(typeof value==="string" && uuid.test(value));
  return value;
}
function clean(value,max) {
  requireValue(typeof value==="string" && value.length<=max && !value.includes("\0"));
  return value.trim();
}
function fields(body,allowed) {
  requireValue(body && Object.keys(body).every(k=>allowed.includes(k)));
}
export function verifier(supabase) {
  return async user=>{
    const {data,error}=await supabase.auth.admin.getUserById(user);
    if(error?.status===404) return false;
    if(error) throw Error("Verification unavailable");
    return data?.user?.id===user && !!data.user.email_confirmed_at && !data.user.deleted_at &&
      !(Date.parse(data.user.banned_until)>Date.now());
  };
}
export async function transaction(pool,fn) {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const result=await fn(client.query.bind(client));
    await client.query("COMMIT");
    return result;
  } catch(e) {await client.query("ROLLBACK");throw e;}
  finally {client.release();}
}
async function audit(q,actor,action,department=null,target=null,destination=null) {
  await q(`INSERT INTO institutional_audit(actor,action,department_id,target,destination)
    VALUES(coalesce($1,'local:'||session_user),$2,$3,$4,$5)`,[actor,action,department,target,destination]);
}
// Local operator only. No administrator grant endpoint.
export async function provision(q,verify,user,action) {
  id(user);
  requireValue(["grant","revoke"].includes(action));
  if(action==="grant") requireValue((await q("SELECT 1 FROM profiles WHERE id=$1",[user])).rowCount && await verify(user),"Verified profile required.");
  await q("LOCK TABLE university_admins IN SHARE ROW EXCLUSIVE MODE");
  if(action==="revoke") requireValue((await q("SELECT 1 FROM university_admins WHERE user_id<>$1 LIMIT 1",[user])).rowCount,"Cannot revoke the last administrator.",409);
  const result=await q(action==="grant"?"INSERT INTO university_admins(user_id) VALUES($1) ON CONFLICT DO NOTHING":
    "DELETE FROM university_admins WHERE user_id=$1",[user]);
  requireValue(result.rowCount,"Permission unchanged.",409);
  await audit(q,null,"administrator_"+action,null,user);
}

async function changeDepartment(q,actor,department,body) {
  fields(body,["name","code","description","active"]);
  const name=clean(body.name,100),code=clean(body.code,20).toUpperCase();
  requireValue(name && /^[A-Z0-9][A-Z0-9_-]*$/.test(code) && typeof body.active==="boolean","Enter a department name and valid code.");
  const values=[name,code,clean(body.description??"",1000),body.active];
  if(!department) {
    const created=await q("INSERT INTO departments(name,code,description,active) VALUES($1,$2,$3,$4) RETURNING id",values);
    department=created.rows[0].id;
    await audit(q,actor,"department_created",department);
  } else {
    const previous=(await q("SELECT active FROM departments WHERE id=$1 FOR UPDATE",[id(department)])).rows[0];
    requireValue(previous,"Department unavailable.",404);
    await q("UPDATE departments SET name=$1,code=$2,description=$3,active=$4,updated_at=now() WHERE id=$5",[...values,department]);
    await audit(q,actor,"department_updated",department);
    if(previous.active!==body.active) await audit(q,actor,body.active?"department_activated":"department_deactivated",department);
  }
  return {id:department};
}

export async function membership(q,actor,body,verify) {
  const {department,user,action,destination}=body;
  fields(body,action==="transfer"?["department","user","action","destination","confirm"]:["department","user","action"]);
  id(user);id(department);
  requireValue(["assign","restore","revoke","primary","appoint","dismiss","transfer"].includes(action));
  if(action==="transfer") requireValue(id(destination)!==department && body.confirm===true,"Confirm transfer.");
  if(!["revoke","dismiss"].includes(action)) requireValue(await verify(user),"Verified account required.");
  requireValue((await q("SELECT 1 FROM profiles WHERE id=$1 FOR UPDATE",[user])).rowCount,"Profile unavailable.",404);
  const current=(await q(`SELECT m.*,d.active AS enabled FROM departments d LEFT JOIN department_memberships m
    ON m.department_id=d.id AND m.user_id=$2 WHERE d.id=$1 FOR SHARE OF d`,[department,user])).rows[0];
  requireValue(current && (current.enabled || ["revoke","dismiss","transfer"].includes(action)),"Department inactive or unavailable.",409);
  const pair=[department,user];
  const update=sql=>q("UPDATE department_memberships SET updated_at=now(),"+sql+" WHERE department_id=$1 AND user_id=$2",pair);
  if(action==="assign") {
    requireValue(!current.user_id,"Membership already exists. Restore it if inactive.",409);
    await q("INSERT INTO department_memberships(department_id,user_id) VALUES($1,$2)",pair);
  } else if(action==="restore") {
    requireValue(current.active===false,"No inactive membership.",409);
    await update("active=true,reviewer=false");
  } else {
    requireValue(current.active,"Active membership required.",409);
    if(action==="primary") {
      await q("UPDATE department_memberships SET is_primary=false,updated_at=now() WHERE user_id=$1 AND is_primary",[user]);
      await update("is_primary=true");
    } else if(["appoint","dismiss"].includes(action)) {
      requireValue(current.reviewer!==(action==="appoint"),"Reviewer permission unchanged.",409);
      await update("reviewer="+(action==="appoint"?"true":"false"));
    } else {
      await update("active=false,is_primary=false,reviewer=false");
      if(current.reviewer) await audit(q,actor,"membership_dismiss",department,user);
      if(action==="transfer") {
        requireValue((await q("SELECT 1 FROM departments WHERE id=$1 AND active FOR SHARE",[destination])).rowCount,"Target department inactive.",409);
        await q(`INSERT INTO department_memberships(department_id,user_id,is_primary) VALUES($1,$2,$3)
          ON CONFLICT(department_id,user_id) DO UPDATE SET active=true,updated_at=now(),
          is_primary=department_memberships.is_primary OR excluded.is_primary,
          reviewer=department_memberships.active AND department_memberships.reviewer`,[destination,user,current.is_primary]);
      }
    }
  }
  await audit(q,actor,"membership_"+action,department,user,destination);
  return {success:true};
}

export const authorizedDepartments=`SELECT d.id,d.name,d.code,m.reviewer,m.is_primary
 FROM departments d JOIN department_memberships m ON m.department_id=d.id
 WHERE m.user_id=$1 AND m.active AND d.active`;
const summary=`SELECT d.*,coalesce(f.faculty,0) faculty,coalesce(f.reviewers,0) reviewers,
 coalesce(r.approved,0) approved,coalesce(r.pending,0) pending FROM departments d
 LEFT JOIN (SELECT department_id,count(*)::int faculty,count(*) FILTER(WHERE reviewer)::int reviewers
 FROM department_memberships WHERE active GROUP BY department_id) f ON f.department_id=d.id
 LEFT JOIN (SELECT department_id,count(*) FILTER(WHERE status='approved')::int approved,
 count(*) FILTER(WHERE status='pending')::int pending FROM academic_resources GROUP BY department_id) r
 ON r.department_id=d.id ORDER BY d.name`;

export function registerInstitution(app,auth,pool,limit,verify) {
  const wrap=fn=>async(req,res)=>{
    try {res.json(await fn(req));}
    catch(e) {
      if(e.code==="23505") return res.status(409).json({message:"Name, code or membership already exists."});
      res.status(e.publicStatus||503).json({message:e.publicStatus?e.message:"Institutional service unavailable."});
    }
  };
  const protect=[(_req,res,next)=>{res.set("Cache-Control","private, no-store");next();},auth,limit(req=>req.user.id,100)];
  app.get("/api/institution",...protect,wrap(async req=>{
    const args=[req.user.id];
    const departments=(await pool.query(`SELECT scope.*,
      CASE WHEN scope.reviewer THEN (SELECT count(*)::int FROM academic_resources r
        WHERE r.department_id=scope.id AND r.status='pending' AND r.author<>$1) END AS pending
      FROM (${authorizedDepartments}) scope ORDER BY scope.is_primary DESC,scope.name`,args)).rows;
    const admin=!!(await pool.query("SELECT 1 FROM university_admins WHERE user_id=$1",args)).rowCount;
    return {departments,admin};
  }));
  app.get("/api/institution/faculty",...protect,wrap(async req=>{
    const faculty=(await pool.query(`SELECT p.id,p.full_name AS name,p.role designation,d.name department,p.profile_image_url,p.join_date
      FROM (${authorizedDepartments}) d JOIN department_memberships f ON f.department_id=d.id AND f.active
      JOIN profiles p ON p.id=f.user_id WHERE lower(p.role)='faculty' AND d.id=$2 ORDER BY p.full_name`,
      [req.user.id,id(req.query.department)])).rows;
    return {faculty};
  }));
  const router=express.Router();
  app.use("/api/admin",...protect,router);
  const admin=fn=>wrap(req=>transaction(pool,async q=>{
    const actor=req.user.id;
    requireValue((await q("SELECT 1 FROM university_admins WHERE user_id=$1 FOR SHARE",[actor])).rowCount,"Administrator access required.",403);
    return fn(q,req,actor);
  }));
  router.get("/overview",admin(async q=>{
    const departments=(await q(summary)).rows;
    const counts=(await q(`SELECT count(distinct user_id) FILTER(WHERE m.active AND d.active)::int faculty,
      count(distinct user_id) FILTER(WHERE m.active AND d.active AND reviewer)::int reviewers,
      count(*) FILTER(WHERE NOT m.active OR NOT d.active)::int inactive
      FROM department_memberships m JOIN departments d ON d.id=m.department_id`)).rows[0];
    return {departments,counts};
  }));
  router.post("/departments",admin((q,req,actor)=>changeDepartment(q,actor,null,req.body)));
  router.put("/departments/:id",admin((q,req,actor)=>changeDepartment(q,actor,req.params.id,req.body)));
  router.post("/memberships",admin((q,req,actor)=>membership(q,actor,req.body,verify)));
  const page=fn=>admin(async(q,req)=>{
    const {offset="0",department,search=""}=req.query;
    requireValue(typeof offset==="string" && /^\d{1,7}$/.test(offset));
    return fn(q,[department?id(department):null,clean(search,100).toLowerCase(),+offset]);
  });
  router.get("/accounts",limit(req=>req.user.id,15),page(async(q,params)=>{
    requireValue(params[1].length>=2,"Enter at least two characters.");
    const rows=(await q(`SELECT id,full_name, right(id::text,8) ref FROM profiles WHERE $1::uuid IS NULL AND
      (strpos(lower(full_name),$2)>0 OR lower(college_id)=$2 OR id::text=$2) ORDER BY full_name,id LIMIT 10 OFFSET $3`,params)).rows;
    const verified=await Promise.all(rows.map(r=>verify(r.id)));
    return {items:rows.filter((_,i)=>verified[i]),more:rows.length===10};
  }));
  router.get("/memberships",page(async(q,params)=>({items:(await q(`SELECT m.*,p.full_name,d.name,d.active enabled
    FROM department_memberships m JOIN profiles p ON p.id=m.user_id JOIN departments d ON d.id=m.department_id
    WHERE ($1::uuid IS NULL OR d.id=$1) AND strpos(lower(concat_ws(' ',p.full_name,d.name,p.id::text)),$2)>0
    ORDER BY p.full_name,m.user_id,d.name LIMIT 25 OFFSET $3`,params)).rows})));
  router.get("/audit",page(async(q,params)=>({items:(await q(`SELECT a.*,d.name,t.name destination_name FROM institutional_audit a
    LEFT JOIN departments d ON d.id=a.department_id LEFT JOIN departments t ON t.id=a.destination
    WHERE ($1::uuid IS NULL OR $1 IN (a.department_id,a.destination))
    AND strpos(lower(concat_ws(' ',a.actor,a.action,a.target::text,d.name,t.name)),$2)>0 ORDER BY a.id DESC LIMIT 25 OFFSET $3`,params)).rows})));
}
