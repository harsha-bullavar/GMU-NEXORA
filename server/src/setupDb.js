import pg from 'pg';
import { requiredEnv } from './requiredEnv.js';

const { Client } = pg;

// First connect to default postgres database to create nexora_db
const client = new Client({
  user: process.env.DB_USER || 'postgres',
  password: requiredEnv('DB_PASSWORD'),
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: 'postgres',
});

async function createDatabase() {
  try {
    await client.connect();
    console.log('Connected to PostgreSQL...');

    // Check if database exists
    const result = await client.query(
      `SELECT 1 FROM pg_database WHERE datname = 'nexora_db'`
    );

    if (result.rows.length > 0) {
      console.log('✓ Database nexora_db already exists');
    } else {
      await client.query('CREATE DATABASE nexora_db');
      console.log('✓ Database nexora_db created');
    }

    await client.end();
    console.log('Setup complete!');
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

createDatabase();
