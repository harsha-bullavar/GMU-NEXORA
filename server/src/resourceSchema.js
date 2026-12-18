import { institutionSchema } from "./institutionSchema.js";
export const categories = ["Lecture Notes","Syllabus","Question Bank","Lab Materials","Course Materials","Project Resources","Reference Materials"];

export const resourceSchema = `
CREATE TABLE IF NOT EXISTS departments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS departments_name ON departments(lower(name));
CREATE TABLE IF NOT EXISTS department_memberships (
 department_id uuid REFERENCES departments(id),
 user_id uuid REFERENCES profiles(id),
 reviewer boolean NOT NULL DEFAULT false,
 PRIMARY KEY(department_id,user_id)
);
CREATE INDEX IF NOT EXISTS department_users ON department_memberships(user_id);
CREATE TABLE IF NOT EXISTS academic_resources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 author uuid NOT NULL REFERENCES profiles(id),
 department_id uuid NOT NULL REFERENCES departments(id),
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160),
 description text NOT NULL CHECK(length(description)<=3000),
 subject text NOT NULL CHECK(length(trim(subject)) BETWEEN 1 AND 100),
 semester integer NOT NULL CHECK(semester BETWEEN 1 AND 12),
 academic_year text NOT NULL CHECK(academic_year ~ '^[0-9]{4}-[0-9]{2}$'),
 category text NOT NULL CHECK(category IN ('${categories.join("','")}')),
 tags text NOT NULL CHECK(length(tags)<=250),
 pdf bytea CHECK(octet_length(pdf) BETWEEN 1 AND 10485760),
 url text CHECK(url LIKE 'https://%' AND length(url)<=2048),
 CHECK(num_nonnulls(pdf,url)=1),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','approved','rejected')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 CHECK((status='approved')=(published_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS resources_directory ON academic_resources(department_id,status,published_at DESC);
CREATE INDEX IF NOT EXISTS resources_author ON academic_resources(author,updated_at DESC);
CREATE TABLE IF NOT EXISTS resource_reviews (
 id bigserial PRIMARY KEY, resource_id uuid NOT NULL REFERENCES academic_resources(id),
 reviewer uuid NOT NULL REFERENCES profiles(id),
 decision text NOT NULL CHECK(decision IN ('approved','rejected')),
 comment text NOT NULL CHECK(length(comment)<=1500),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_resource ON resource_reviews(resource_id,id DESC);
CREATE TABLE IF NOT EXISTS resource_audit (
 id bigserial PRIMARY KEY, actor uuid NOT NULL REFERENCES profiles(id),
 resource_id uuid REFERENCES academic_resources(id) ON DELETE SET NULL,
 action text NOT NULL CHECK(action IN ('create','edit','submit','approve','reject','delete')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS resource_actions ON resource_audit(actor,created_at DESC);
${institutionSchema}
`;
