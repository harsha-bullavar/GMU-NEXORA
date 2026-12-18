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
  const result = role==="revoke" ? await pool.query(
    "DELETE FROM department_memberships WHERE user_id=$1 AND department_id IN (SELECT id FROM departments WHERE lower(name)=lower($2))",
    [id,name.trim()]) : await pool.query(`
    WITH dept AS (INSERT INTO departments(name) VALUES($2)
      ON CONFLICT (lower(name)) DO UPDATE SET name=departments.name RETURNING id)
    INSERT INTO department_memberships(user_id,department_id,reviewer)
    SELECT $1,id,$3 FROM dept ON CONFLICT(user_id,department_id)
    DO UPDATE SET reviewer=excluded.reviewer`,[id,name.trim(),role==="reviewer"]);
  console.log("Memberships changed:",result.rowCount);
} catch {
  console.error("Provisioning failed. Check local database and profile UUID.");
  process.exitCode=1;
} finally { await pool.end(); }
