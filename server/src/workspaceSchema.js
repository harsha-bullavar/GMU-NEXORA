// A single multi-statement pg query runs this additive migration atomically.
export const workspaceSchema = `
  CREATE TABLE IF NOT EXISTS bookmarks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    document_id integer REFERENCES documents(id) ON DELETE CASCADE,
    faculty_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
    pinned_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(document_id, faculty_id) = 1),
    UNIQUE (user_id, document_id), UNIQUE (user_id, faculty_id)
  );
  CREATE INDEX IF NOT EXISTS bookmarks_owner_time ON bookmarks(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS bookmarks_document ON bookmarks(document_id);
  CREATE INDEX IF NOT EXISTS bookmarks_faculty ON bookmarks(faculty_id);

  CREATE TABLE IF NOT EXISTS quick_notes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    request_id uuid,
    title varchar(120) NOT NULL CHECK (title ~ '[^[:space:]]'),
    content text NOT NULL CHECK (length(content) <= 10000 AND content ~ '[^[:space:]]'),
    category text NOT NULL DEFAULT 'General' CHECK (category IN ('General','Academic','Research','Meeting','Project','Personal')),
    color_label text CHECK (color_label IN ('Gold','Rose','Sage','Sky')),
    pinned_at timestamptz,
    is_archived boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, request_id)
  );
  CREATE INDEX IF NOT EXISTS notes_owner_updated ON quick_notes(user_id, is_archived, updated_at DESC);

  CREATE TABLE IF NOT EXISTS reminders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    request_id uuid,
    title varchar(150) NOT NULL CHECK (title ~ '[^[:space:]]'),
    description varchar(2000) NOT NULL DEFAULT '',
    due_date date NOT NULL,
    due_at timestamptz,
    timezone text NOT NULL,
    priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
    category text NOT NULL DEFAULT 'Other' CHECK (category IN ('Assignment','Examination','Project','Meeting','Personal','Other')),
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (due_at IS NULL OR (due_at AT TIME ZONE timezone)::date = due_date),
    UNIQUE (user_id, request_id)
  );
  CREATE INDEX IF NOT EXISTS reminders_owner_due ON reminders(user_id, due_date, due_at) WHERE completed_at IS NULL;
  CREATE INDEX IF NOT EXISTS reminders_owner_created ON reminders(user_id, created_at DESC);

  DO $migration$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='activity_logs'::regclass
      AND conname='activity_logs_resource_types') THEN
      ALTER TABLE activity_logs ADD CONSTRAINT activity_logs_resource_types CHECK (activity_type IN (
        'resource_create','resource_edit','resource_delete','resource_submit','resource_approve','resource_reject',
        'upload','link','delete','profile','assistant','login',
        'bookmark_document','bookmark_faculty','bookmark_removed',
        'note_created','note_updated','note_archived','note_restored','note_deleted',
        'reminder_created','reminder_updated','reminder_completed','reminder_reopened','reminder_deleted'
      ));
      ALTER TABLE activity_logs DROP CONSTRAINT IF EXISTS activity_logs_workspace_types;
      ALTER TABLE activity_logs DROP CONSTRAINT IF EXISTS activity_logs_activity_type_check;
    END IF;
  END $migration$;
`;
