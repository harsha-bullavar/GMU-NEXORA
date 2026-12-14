import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isValidValue = (value: string | undefined): value is string =>
  Boolean(value) && value !== "undefined" && value !== "null";

if (!isValidValue(supabaseUrl) || !isValidValue(supabaseAnonKey)) {
  console.warn(
    "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file."
  );
}

let supabase = null;
if (isValidValue(supabaseUrl) && isValidValue(supabaseAnonKey)) {
  supabase = createClient(supabaseUrl, supabaseAnonKey);
}

export { supabase };
