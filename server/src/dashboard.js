// Document names are joined at read time. No copies of titles, queries or credentials.
export const activitySchema = `
  CREATE TABLE IF NOT EXISTS activity_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    activity_type TEXT NOT NULL CHECK (activity_type IN
      ('upload','link','delete','profile','assistant','login')),
    document_id INTEGER REFERENCES documents(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
  );
  CREATE INDEX IF NOT EXISTS activity_owner_time ON activity_logs(user_id, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS activity_document ON activity_logs(document_id) WHERE document_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS documents_owner_time ON documents(user_id, created_at DESC, id DESC);
`;

export async function recordActivity(query, userId, type, documentId = null) {
  try {
    await query(`INSERT INTO activity_logs (user_id, activity_type, document_id)
      SELECT id, $2, $3 FROM profiles WHERE id = $1
      AND ($3::integer IS NULL OR EXISTS (SELECT 1 FROM documents WHERE id = $3 AND user_id = $1))`,
      [userId, type, documentId]);
  } catch {
    // A failed audit write must not cause a client to repeat a committed action.
    console.warn("Dashboard activity could not be recorded.");
  }
}

export const recentWindow = "created_at BETWEEN localtimestamp - interval '168 hours' AND localtimestamp";
const fields = "id, title, document_type, file_type, is_link, created_at";
const newest = "ORDER BY created_at DESC NULLS LAST, id DESC LIMIT 5";

export async function overview(query, user) {
  const own = sql => query(sql, [user.id]).then(result => result.rows);
  const results = await Promise.allSettled([
    own(`SELECT full_name AS name, department, role, profile_image_url AS "profileImage"
      FROM profiles WHERE id = $1`),
    own(`SELECT count(*)::int AS total, count(*) FILTER (WHERE ${recentWindow})::int AS recent
      FROM documents WHERE user_id = $1`),
    query("SELECT count(*)::int AS count FROM profiles WHERE lower(role) = 'faculty'").then(r => r.rows),
    own("SELECT jsonb_array_length(turns) AS count FROM assistant_history WHERE user_id = $1"),
    own(`SELECT ${fields} FROM documents WHERE user_id = $1 ${newest}`),
    own(`SELECT a.id, a.activity_type, a.created_at, d.title, d.id AS document_id
      FROM activity_logs a LEFT JOIN documents d ON d.id = a.document_id AND d.user_id = a.user_id
      WHERE a.user_id = $1 ORDER BY a.created_at DESC, a.id DESC LIMIT 5`),
    own("SELECT created_at FROM activity_logs WHERE user_id = $1 AND activity_type = 'login' ORDER BY created_at DESC LIMIT 1"),
  ]);
  if (results.every(r => r.status === "rejected")) throw new Error("Dashboard unavailable");
  const [profile, counts, faculty, saved, recentDocuments, recentActivities, login] =
    results.map(r => r.status === "fulfilled" ? r.value : null);
  return {
    profile: profile === null ? null : profile[0] ?? { name: user.user_metadata?.full_name || "" },
    statistics: {
      totalDocuments: counts?.[0]?.total ?? null,
      recentUploads: counts?.[0]?.recent ?? null,
      facultyCount: faculty?.[0]?.count ?? null,
      savedQueries: saved === null ? null : saved[0]?.count ?? 0,
    },
    lastLogin: login?.[0]?.created_at ?? null,
    recentDocuments, recentActivities,
  };
}

export function keywords(input) {
  if (typeof input !== "string" || input.length > 100) return [];
  return input.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

export async function searchDashboard(query, owner, terms) {
  // strpos treats user text literally, including partial words.
  const [documents, faculty] = await Promise.all([
    query(`SELECT ${fields} FROM documents WHERE user_id = $1
      AND NOT EXISTS (SELECT FROM unnest($2::text[]) words(term)
        WHERE strpos(lower(concat_ws(' ', title, description, document_type, tags, file_type)), term) = 0)
      ${newest}`, [owner, terms]),
    query(`SELECT id, full_name AS name, role, department FROM profiles WHERE lower(role) = 'faculty'
      AND NOT EXISTS (SELECT FROM unnest($1::text[]) words(term)
        WHERE strpos(lower(concat_ws(' ', full_name, department)), term) = 0)
      ORDER BY lower(full_name), id LIMIT 5`, [terms]),
  ]);
  return { documents: documents.rows, faculty: faculty.rows };
}

export function registerDashboard(app, auth, query, limit) {
  const privateResponse = (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  };
  app.get("/api/dashboard/overview", privateResponse, auth, async (req, res) => {
    try {
      res.json(await overview(query, req.user));
    } catch {
      res.status(503).json({ message: "Dashboard unavailable. Try again shortly." });
    }
  });
  app.get("/api/dashboard/search", privateResponse, limit(req => req.ip, 180), auth,
    limit(req => req.user.id, 60), async (req, res) => {
      const terms = keywords(req.query.q);
      if (!terms.length) return res.status(400).json({ message: "Enter up to 100 characters including letters or numbers." });
      try {
        res.json(await searchDashboard(query, req.user.id, terms));
      } catch {
        res.status(503).json({ message: "Search unavailable. Try again shortly." });
      }
    });
}
