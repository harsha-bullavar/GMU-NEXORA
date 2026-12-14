import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(serverDir, "..");
const rootEnvPath = path.resolve(rootDir, ".env");
const serverEnvPath = path.resolve(serverDir, ".env");

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (
  !supabaseUrl ||
  !supabaseServiceRoleKey ||
  supabaseServiceRoleKey.includes("YOUR_SUPABASE_SERVICE_ROLE_KEY")
) {
  throw new Error(
    "Please set SUPABASE_URL and a valid SUPABASE_SERVICE_ROLE_KEY in server/.env. The backend must use the service role key to write profiles with row-level security enabled."
  );
}

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { persistSession: false },
});

// Keep user sessions off the shared admin client.
export function createAuthClient() {
  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
