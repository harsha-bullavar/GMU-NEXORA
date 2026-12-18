// All exposed projections have a mandatory owner predicate. Never return
// document paths, raw external URLs, account emails, or a different user's data.
const bookmarks = `
  SELECT b.id, b.document_id, b.faculty_id, b.pinned_at, b.created_at,
    b.pinned_at IS NOT NULL AS is_pinned,
    CASE WHEN f.id IS NOT NULL THEN 'Faculty' WHEN d.is_link THEN 'External link' ELSE 'Document' END AS kind,
    coalesce(nullif(f.full_name,''), d.title, 'Faculty member') AS title,
    coalesce(f.department,d.document_type,'') AS category
  FROM bookmarks b
  LEFT JOIN documents d ON d.id=b.document_id AND d.user_id=b.user_id
  LEFT JOIN profiles f ON f.id=b.faculty_id AND lower(f.role)='faculty'
  WHERE b.user_id=$1 AND (d.id IS NOT NULL OR f.id IS NOT NULL)`;

const notes = `SELECT id,title,content,category,color_label,pinned_at,pinned_at IS NOT NULL AS is_pinned,
  is_archived,created_at,updated_at FROM quick_notes WHERE user_id=$1`;

// Midnight is calculated in the saved IANA zone. A date-only deadline
// expires at the next local midnight, even across 23/25-hour days.
const reminders = `SELECT id,title,description,category,priority,timezone,
  to_char(due_date,'YYYY-MM-DD') AS due_date, due_at,
  to_char(due_at AT TIME ZONE timezone,'HH24:MI') AS due_time,
  completed_at,completed_at IS NOT NULL AS is_completed,created_at,updated_at,
  due_date::timestamp AT TIME ZONE timezone AS starts,
  coalesce(due_at, (due_date+1)::timestamp AT TIME ZONE timezone) AS deadline,
  CASE WHEN completed_at IS NOT NULL THEN 'Completed'
    WHEN now() >= coalesce(due_at, (due_date+1)::timestamp AT TIME ZONE timezone) THEN 'Overdue'
    WHEN due_date = (now() AT TIME ZONE timezone)::date THEN 'Due Today'
    ELSE 'Upcoming' END AS status
  FROM reminders WHERE user_id=$1`;

const pinned = `SELECT id,title,kind,document_id,faculty_id,pinned_at FROM (${bookmarks}) b WHERE is_pinned
  UNION ALL SELECT id,title,'Quick note',NULL,NULL,pinned_at FROM quick_notes
    WHERE user_id=$1 AND pinned_at IS NOT NULL AND NOT is_archived`;

const projections = { bookmarks, notes, reminders, pinned };
const orders = {
  bookmarks: "is_pinned DESC, created_at DESC",
  notes: "is_pinned DESC, updated_at DESC",
  reminders: "is_completed,deadline",
  pinned: "pinned_at DESC",
};

export async function listWorkspace(query, owner, kind, { id, offset = 0, filter = "", terms = [], limit = 100 } = {}) {
  if (!Object.hasOwn(projections, kind)) throw new Error("Invalid resource");
  const filters = {
    bookmarks: { faculty: "kind='Faculty'", pinned: "is_pinned" },
    notes: { pinned: "is_pinned AND NOT is_archived", active: "NOT is_archived", archived: "is_archived" },
    reminders: { pending: "NOT is_completed", completed: "is_completed", overdue: "status='Overdue'",
      today: "status='Due Today'", upcoming: "status='Upcoming'" },
    pinned: {},
  };
  const fields = { bookmarks: "title,category", notes: "title,category,content",
    reminders: "title,description,category", pinned: "title" };
  const condition = Object.hasOwn(filters[kind], filter) ? filters[kind][filter] : "TRUE";
  const { rows } = await query(`SELECT *,count(*) OVER()::int AS total FROM (${projections[kind]}) resources
    WHERE ($2::uuid IS NULL OR id=$2) AND ${condition}
      AND NOT EXISTS (SELECT FROM unnest($3::text[]) words(term)
        WHERE strpos(lower(concat_ws(' ',${fields[kind]})),term)=0)
    ORDER BY ${orders[kind]},id LIMIT $4 OFFSET $5`, [owner,id ?? null,terms,limit,offset]);
  return rows;
}

export async function workspaceOverview(query, owner) {
  const { rows: [row] } = await query(`
    WITH saved AS (${bookmarks}), tasks AS (${reminders}), highlights AS (${pinned})
    SELECT (SELECT count(*)::int FROM saved) AS bookmarks,
      (SELECT count(*)::int FROM quick_notes WHERE user_id=$1) AS notes,
      count(*)::int AS pending,
      count(*) FILTER (WHERE status='Overdue')::int AS overdue,
      count(*) FILTER (WHERE status IN ('Due Today','Overdue'))::int AS attention,
      min(CASE WHEN starts>now() THEN starts WHEN deadline>now() THEN deadline END) AS next_change,
      (SELECT coalesce(json_agg(h),'[]') FROM
        (SELECT * FROM highlights ORDER BY pinned_at DESC,id LIMIT 3) h) AS pinned,
      (SELECT coalesce(json_agg(r),'[]') FROM
        (SELECT id,title,category,priority,due_date,due_at,due_time,timezone,status,deadline,starts
        FROM tasks WHERE NOT is_completed ORDER BY CASE status WHEN 'Overdue' THEN 0
          WHEN 'Due Today' THEN 1 ELSE 2 END,deadline,id LIMIT 3) r) AS reminders
    FROM tasks WHERE NOT is_completed`, [owner]);
  return row;
}
