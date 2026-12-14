import pg from 'pg';
import { requiredEnv } from './requiredEnv.js';

const { Client } = pg;

const client = new Client({
  user: process.env.DB_USER || 'postgres',
  password: requiredEnv('DB_PASSWORD'),
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'nexora_db',
});

async function migrateDatabase() {
  try {
    await client.connect();
    console.log('Connected to PostgreSQL...');

    // Add missing columns to documents table
    console.log('Adding missing columns to documents table...');
    
    await client.query(`
      ALTER TABLE documents
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS document_type VARCHAR(50) DEFAULT 'note',
      ADD COLUMN IF NOT EXISTS external_link VARCHAR(500),
      ADD COLUMN IF NOT EXISTS is_link BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS tags VARCHAR(255);
    `);

    console.log('✓ Migration complete - all columns added');
    await client.end();
  } catch (error) {
    console.error('Migration error:', error.message);
    process.exit(1);
  }
}

migrateDatabase();
