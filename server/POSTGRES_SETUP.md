# PostgreSQL Setup Guide

This backend now uses PostgreSQL for data storage and Supabase for authentication only.

## Installation

### Windows
1. Download PostgreSQL from https://www.postgresql.org/download/windows/
2. Run the installer and follow the setup wizard
3. Remember the password you set for the `postgres` user
4. PostgreSQL will run on `localhost:5432` by default

### macOS
```bash
brew install postgresql@15
brew services start postgresql@15
```

### Linux (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install postgresql postgresql-contrib
sudo service postgresql start
```

## Configuration

### 1. Create the database

```bash
# Connect to PostgreSQL
psql -U postgres

# Create the database
CREATE DATABASE nexora_db;

# Exit psql
\q
```

### 2. Set up environment variables

Copy `server/.env.example` to `server/.env` and update:

```env
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=nexora_db

SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
PORT=4000
```

### 3. Install dependencies

```bash
cd server
npm install
```

### 4. Start the backend

```bash
npm run dev
```

The database schema will be created automatically on first run!

## Database Schema

### profiles table
Stores user profile information linked to Supabase auth:
- `id` (UUID) - Primary key, matches Supabase user ID
- `email` - User email
- `full_name` - User's full name
- `phone` - Phone number
- `college_id` - College/institution ID
- `role` - User role (Faculty, Student, etc.)
- `department` - Department name
- `join_date` - When user joined
- `created_at` - Record creation time
- `updated_at` - Last update time

### documents table
Stores user documents and data:
- `id` (SERIAL) - Primary key
- `user_id` (UUID) - Foreign key to profiles
- `title` - Document title
- `content` - Document content
- `file_path` - Path to file if stored locally
- `file_type` - File type/extension
- `size_bytes` - File size
- `created_at` - Record creation time
- `updated_at` - Last update time

## Troubleshooting

### "Connection refused" error
- Make sure PostgreSQL is running
- Check if you're using correct host, port, user, and password

### "Database does not exist" error
- Create the database using the SQL command above

### Port 5432 already in use
- Change `DB_PORT` in `.env` to an available port
- Or stop the PostgreSQL process using that port

## Backing up data

```bash
pg_dump -U postgres nexora_db > backup.sql
```

## Restoring data

```bash
psql -U postgres nexora_db < backup.sql
```
