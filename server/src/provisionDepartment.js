import { membership, transaction, verifier } from "./institution.js";
import { supabaseAdmin } from "./supabaseClient.js";
import pool from "./postgresClient.js";
import { resourceSchema } from "./resourceSchema.js";

const [id,name,role] = process.argv.slice(2);
if (!["localhost","127.0.0.1","::1"].includes(pool.options.host) ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
    !name?.trim() || name.length>100 || !["faculty","reviewer","revoke"].includes(role)) {
  console.error("Local only. Usage: node server/src/provisionDepartment.js <profile-uuid> <department> faculty|reviewer|revoke");
  process.exit(1);
}
try {
  await pool.query(resourceSchema);
  await transaction(pool,async q=>{
    const verify=verifier(supabaseAdmin);
    let department=(await q("SELECT id FROM departments WHERE lower(name)=lower($1)",[name.trim()])).rows[0]?.id;
    if(!department && role!=="revoke") {
      department=(await q("INSERT INTO departments(name) VALUES($1) RETURNING id",[name.trim()])).rows[0].id;
      await q("INSERT INTO institutional_audit(actor,action,department_id) VALUES('local:'||session_user,'department_created',$1)",[department]);
    }
    const user=id.toLowerCase();
    const current=(await q("SELECT active,reviewer FROM department_memberships WHERE user_id=$1 AND department_id=$2",[user,department])).rows[0];
    const change=action=>membership(q,null,{action,user,department},verify);
    if(role==="revoke") return change("revoke");
    if(!current?.active) await change(current?"restore":"assign");
    if(role==="reviewer" && !current?.reviewer) await change("appoint");
    if(role==="faculty" && current?.reviewer) await change("dismiss");
  });
  console.log("Membership checked.");
} catch {
  console.error("Provisioning failed. Check local database, department and verified profile UUID.");
  process.exitCode=1;
} finally {await pool.end();}
