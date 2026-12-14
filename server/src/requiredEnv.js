import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

export function requiredEnv(name) {
  const value = process.env[name];
  if (!value?.trim()) {
    throw new Error(`Set ${name} in server/.env or the process environment.`);
  }
  return value;
}
