import { resourceSchema } from "./resourceSchema.js";
import { workspaceSchema } from "./workspaceSchema.js";
import { activitySchema } from "./dashboard.js";
import { historySchema } from "./assistantRoutes.js";
import { query } from './postgresClient.js';

export async function initializeDatabase() {
  try {
    console.log('Initializing database schema...');

    // Create profiles table
    await query(`
      CREATE TABLE IF NOT EXISTS profiles (
        id UUID PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        full_name VARCHAR(255),
        phone VARCHAR(20),
        college_id VARCHAR(100),
        role VARCHAR(50) DEFAULT 'Faculty',
        department VARCHAR(255),
        profile_image_url VARCHAR(500),
        join_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      ALTER TABLE profiles
      ADD COLUMN IF NOT EXISTS profile_image_url VARCHAR(500);
    `);

    console.log('✓ Profiles table created/verified');

    await query(historySchema);

    // Create documents table with support for PDFs, images, links, etc
    await query(`
      CREATE TABLE IF NOT EXISTS documents (
        id SERIAL PRIMARY KEY,
        user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content TEXT,
        description TEXT,
        document_type VARCHAR(50),
        file_path VARCHAR(500),
        external_link VARCHAR(500),
        file_type VARCHAR(50),
        size_bytes BIGINT,
        is_link BOOLEAN DEFAULT FALSE,
        tags VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('✓ Documents table created/verified');

    // Create index for faster queries
    await query(`
      CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
      CREATE INDEX IF NOT EXISTS idx_documents_created_at ON documents(created_at);
    `);

    console.log('✓ Indexes created/verified');
    await query(activitySchema);
    await query(workspaceSchema);
    await query(resourceSchema);

    // Create Gmail integration tables
    await query(`
      CREATE TABLE IF NOT EXISTS gmail_accounts (
        user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        access_token TEXT,
        refresh_token TEXT,
        scope TEXT,
        token_type VARCHAR(50),
        expiry_date BIGINT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS gmail_threads (
        thread_id VARCHAR(255) PRIMARY KEY,
        snippet TEXT,
        subject TEXT,
        participants TEXT[],
        thread_count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS gmail_emails (
        id VARCHAR(255) PRIMARY KEY,
        thread_id VARCHAR(255) REFERENCES gmail_threads(thread_id) ON DELETE CASCADE,
        user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
        gmail_payload JSONB,
        from_address VARCHAR(512),
        to_addresses TEXT[],
        cc_addresses TEXT[],
        bcc_addresses TEXT[],
        subject TEXT,
        snippet TEXT,
        body TEXT,
        internal_date BIGINT,
        raw_size INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS gmail_attachments (
        id SERIAL PRIMARY KEY,
        gmail_message_id VARCHAR(255) REFERENCES gmail_emails(id) ON DELETE CASCADE,
        filename VARCHAR(500),
        mime_type VARCHAR(255),
        size_bytes BIGINT,
        file_path VARCHAR(1000),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS extracted_texts (
        id SERIAL PRIMARY KEY,
        gmail_attachment_id INTEGER REFERENCES gmail_attachments(id) ON DELETE CASCADE,
        gmail_message_id VARCHAR(255) REFERENCES gmail_emails(id) ON DELETE CASCADE,
        text_content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS charts (
        id SERIAL PRIMARY KEY,
        gmail_message_id VARCHAR(255) REFERENCES gmail_emails(id) ON DELETE CASCADE,
        title VARCHAR(255),
        chart_type VARCHAR(100),
        data JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('✓ Gmail tables created/verified');

    console.log('Database initialization complete!');
  } catch (error) {
    console.error('Database initialization failed:', error);
    throw error;
  }
}

export default initializeDatabase;
