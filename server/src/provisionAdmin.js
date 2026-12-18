import pool from "./postgresClient.js";
import { supabaseAdmin } from "./supabaseClient.js";
import { provision, transaction, verifier } from "./institution.js";
import { resourceSchema } from "./resourceSchema.js";

const [action,user]=process.argv.slice(2);
try {
  if(!["localhost","127.0.0.1","::1"].includes(pool.options.host) || !["grant","revoke"].includes(action) || !user)
    throw Error();
  await pool.query(resourceSchema);
  await transaction(pool,q=>provision(q,verifier(supabaseAdmin),user,action));
  console.log("Administrator permission updated and audited.");
} catch(e) {
  console.error(e.publicStatus?e.message:"Local provisioning failed. Check database, verified UUID and Supabase configuration.");
  process.exitCode=1;
} finally {await pool.end();}
