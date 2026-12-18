import { authorizedDepartments } from "./institution.js";
import { resourceAnswer } from "./resources.js";
import { workspaceAnswer } from "./workspaceAssistant.js";
import { interpret, normalize } from "./assistantLanguage.js";

const missing = "Not specified";
const value = s => s?.trim() || missing;
const reply = (intent, answer, sources = [], extra = {}) => ({ intent, answer, sources, ...extra });
const tips = ["Show my documents", "List current faculty", "Show my profile"];

// Only project directory fields that are suitable for sharing. Account email
// and phone are not designated as professional contact fields.
export async function getDirectory(query) {
  return (await query(`SELECT id, full_name, department, role FROM profiles
    WHERE lower(role) = 'faculty' ORDER BY lower(full_name), id`)).rows;
}

export async function getProfile(query, id) {
  return (await query(`SELECT full_name, department, role, college_id, email, phone
    FROM profiles WHERE id = $1`, [id])).rows[0];
}

function profileAnswer(profile, field) {
  const fields = {
    name: ["Name", profile.full_name], department: ["Department", profile.department],
    role: ["Role", profile.role], collegeid: ["College ID", profile.college_id],
    email: ["Registered email", profile.email], phone: ["Phone", profile.phone],
  };
  const key = field === "designation" ? "role" : field?.replace(" ", "");
  const entries = fields[key] ? [fields[key]] : Object.values(fields);
  return reply("profile", entries.map(([label, data]) => label + ": " + value(data)).join("\n"));
}

function facultyAnswer(plan, directory, selection) {
  const { intent, field, terms } = plan;
  if (plan.previous) return reply(intent, "The directory does not record former faculty status. I can show the available faculty directory.");
  if (plan.askName) return reply(intent, "Ask “Who is …?” with a name, or “List faculty in …” with a department.");
  if (plan.follow && !selection) return reply(intent, "Which faculty member do you mean? Select a match or ask “Who is …?” with their name.");
  const compact = text => normalize(text).replaceAll(" ", "");
  const key = terms.join("");
  const matches = directory.filter(row => {
    if (selection) return row.id === selection;
    if (!key) return true;
    const name = compact(row.full_name);
    const dept = compact(row.department);
    return name.includes(key) || dept.includes(key) ||
      terms.every(word => name.includes(word) || dept.includes(word));
  });
  if (!matches.length) return reply(intent, "I couldn't find a matching faculty member. Check the name or try searching by department.");
  const caveat = plan.current ? " Employment status is not recorded, so I cannot confirm current appointments." : "";
  if (intent === "faculty_count") return reply(intent, "Matching faculty directory entries: " + matches.length + "." + caveat);
  const one = matches.length === 1;
  const byDepartment = !!key && matches.every(row => compact(row.department).includes(key));
  const ambiguous = !one && !!key && !byDepartment;
  const detail = one && !byDepartment && intent === "faculty_detail";
  const sources = matches.slice(0, 30).map(row => ({
    kind: "faculty", id: row.id, title: value(row.full_name),
    detail: value(row.role) + " · " + value(row.department),
  }));
  let answer = ambiguous ? "Several entries match. Select a faculty member to continue." :
    "Faculty directory · " + matches.length + (matches.length > 30 ? " matches. Showing the first 30. Narrow by name or department." : "");
  if (detail) {
    const row = matches[0];
    const parts = {
      department: "Department: " + value(row.department),
      designation: "Designation: " + value(row.role),
      subjects: "Subjects: " + missing, status: "Employment status: " + missing,
      contact: "Published professional contact: " + missing,
      resume: "Published résumé: " + missing,
    };
    const alias = { cv: "resume", subject: "subjects", teach: "subjects", teaches: "subjects", phone: "contact", email: "contact" };
    answer = value(row.full_name) + "\n" + (parts[alias[field] || field] || Object.values(parts).join("\n"));
  } else if (!ambiguous && ["contact", "phone", "email", "resume", "cv", "subjects"].includes(field)) {
    answer += "\nRequested information: " + missing;
  }
  return reply(ambiguous ? "faculty_clarify" : detail ? "faculty_detail" : "faculty_list",
    answer + caveat, sources, one ? { selected: matches[0].id } : {});
}

// All search terms are literal parameters. The owner predicate applies even
// to empty keyword lists, counts, and broad filters such as "recent uploads".
export async function findDocuments(query, owner, plan) {
  const result = await query(`
    SELECT id, title, document_type, file_type, is_link, created_at,
           (file_path IS NOT NULL OR (is_link AND external_link ~* '^https?://')) AS actionable,
           count(*) OVER () AS total
    FROM documents d
    WHERE user_id = $1
      AND (NOT $3 OR lower(file_type) = 'application/pdf' OR lower(file_path) LIKE '%.pdf')
      AND (NOT $4 OR lower(file_type) LIKE 'image/%' OR file_path ~* '[.](jpg|jpeg|png|gif)$')
      AND (NOT $5 OR is_link)
      AND CASE $7::text
        WHEN 'today' THEN created_at::date = current_date
        WHEN 'yesterday' THEN created_at::date = current_date - 1
        WHEN 'this week' THEN created_at >= date_trunc('week', current_date)
        WHEN 'this month' THEN created_at >= date_trunc('month', current_date)
        WHEN 'this year' THEN created_at >= date_trunc('year', current_date)
        ELSE true END
      AND NOT EXISTS (
        SELECT 1 FROM unnest($2::text[]) AS words(term)
        WHERE strpos(lower(concat_ws(' ', title, description, document_type, file_type,
          tags, content, external_link, to_char(created_at, 'YYYY MM DD Month Mon'))), term) = 0
      )
    ORDER BY created_at DESC, id DESC LIMIT $6`,
    [owner, plan.terms, !!plan.pdf, !!plan.image, !!plan.link, plan.recent ? 5 : 20, plan.period ?? null]);
  return result.rows;
}

async function documentAnswer(query, owner, plan) {
  const rows = await findDocuments(query, owner, plan);
  const total = Number(rows[0]?.total || 0);
  if (plan.intent === "document_count") return reply(plan.intent, "Matching documents in your account: " + total + ".");
  if (!total) return reply(plan.intent, "I couldn't find a matching document in your account. Try a shorter title or keyword.");
  return reply(plan.intent, rows.length < total ? "Showing the newest " + rows.length + " of " + total + " matches." :
    "Documents in your account · " + total, rows.map(row => ({
    kind: "document", id: row.id, title: value(row.title), actionable: !!row.actionable,
    detail: [value(row.document_type), row.is_link ? "Link" : value(row.file_type),
      row.created_at ? new Date(row.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" }) : missing].join(" · "),
  })));
}

export async function answerQuestion({ query, profile, owner, directory, department }, question, selection) {
  const plan = interpret(question);
  if(plan.intent==="institution_departments") {
    const rows=(await query(authorizedDepartments+" ORDER BY m.is_primary DESC,d.name",[owner])).rows;
    return reply(plan.intent,rows.map(d=>d.name+(d.is_primary?" (primary)":"")).join(", ") || "Ask your university administrator for department access.");
  }
  if(plan.intent==="institution_faculty") {
    const rows=(await query(`SELECT p.id,p.full_name,d.name FROM (${authorizedDepartments}) d
      JOIN department_memberships f ON f.department_id=d.id AND f.active JOIN profiles p ON p.id=f.user_id
      WHERE lower(p.role)='faculty' AND ($2::uuid IS NULL OR d.id=$2) ORDER BY p.full_name LIMIT 12`,[owner,department??null])).rows;
    return reply(plan.intent,rows.length?"Department faculty":"No available department faculty.",rows.map(r=>({kind:"faculty",id:r.id,title:r.full_name,detail:r.name})));
  }
  if (plan.intent==="academic_resources") return resourceAnswer(query,owner,{...plan,department});
  if (plan.intent.startsWith("workspace_") || plan.intent === "notes_clarify") return workspaceAnswer(query, owner, plan);
  switch (plan.intent) {
    case "greeting":
    case "help":
    case "thanks": {
      const name = profile.full_name?.trim().split(/\s+/)[0];
      const greeting = plan.intent === "thanks" ? "You're welcome" : "Hello";
      return reply(plan.intent, greeting + (name ? ", " + name : "") +
        "! I'm NEXORA, your academic assistant. I can look up faculty, find your documents and show your profile.", [], { suggestions: tips });
    }
    case "notices": return reply(plan.intent, "Notices and academic schedules are not available in NEXORA yet. Please check the university’s official channels.");
    case "profile": return profileAnswer(profile, plan.field);
    case "document_search":
    case "document_count": return documentAnswer(query, owner, plan);
    case "faculty_detail":
    case "faculty_count":
    case "faculty_list": return facultyAnswer(plan, await directory(), selection);
    default: return reply("unknown", "I can help with the NEXORA faculty directory, your profile and your documents. Try one of these questions.", [], { suggestions: tips });
  }
}
