export const institutionSchema = `
ALTER TABLE departments
 ADD COLUMN IF NOT EXISTS code text CHECK(code ~ '^[A-Z0-9][A-Z0-9_-]{0,19}$'),
 ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '' CHECK(length(description)<=1000),
 ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
 ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS department_codes ON departments(upper(code));
ALTER TABLE department_memberships
 ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS assigned_at timestamptz DEFAULT now(),
 ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS primary_membership ON department_memberships(user_id) WHERE is_primary;
CREATE TABLE IF NOT EXISTS university_admins (
 user_id uuid PRIMARY KEY REFERENCES profiles(id),
 granted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS institutional_audit (
 id bigserial PRIMARY KEY,
 actor text NOT NULL,
 action text NOT NULL,
 department_id uuid REFERENCES departments(id),
 target uuid REFERENCES profiles(id),
 destination uuid REFERENCES departments(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS institutional_events ON institutional_audit(department_id,id DESC);
`;
