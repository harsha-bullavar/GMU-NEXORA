-- Supabase schema for the Query Assistant data model
-- Create these tables in your Supabase project under the public schema.

create table if not exists documents (
  id uuid primary key default uuid_generate_v4(),
  title text,
  content text,
  source_url text,
  created_at timestamp with time zone default timezone('utc', now())
);

create table if not exists faculty (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  department text,
  designation text,
  status text default 'Current',
  image text,
  subjects text[],
  email text,
  phone text,
  bio text,
  created_at timestamp with time zone default timezone('utc', now())
);

create table if not exists profiles (
  id uuid primary key default uuid_generate_v4(),
  full_name text,
  email text unique,
  phone text,
  college_id text,
  role text,
  department text,
  join_date date,
  created_at timestamp with time zone default timezone('utc', now())
);
