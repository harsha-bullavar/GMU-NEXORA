export const clean = value => typeof value === "string" ? value.trim() : "";
export const normalizeEmail = value => clean(value).toLowerCase();

const collegeKey = "lower(regexp_replace(college_id, '^[[:space:]]+|[[:space:]]+$', '', 'g'))";

export class AuthError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function denied() {
  return new AuthError(401, "Unable to sign in. Check your credentials or use your registered email.");
}

export async function login(body, query, admin, auth) {
  const identifier = clean(body.email);
  const password = body.password;
  if (!identifier || typeof password !== "string" || !password) {
    throw new AuthError(400, "Email or college ID and password are required.");
  }

  let email = normalizeEmail(identifier);
  let expectedId;
  if (!identifier.includes("@")) {
    const { rows } = await query(
      `SELECT id, email FROM profiles WHERE ${collegeKey} = lower($1)`, [identifier]
    );
    if (!rows.length) throw denied();

    // Never try a password against multiple accounts. Only a single verified
    // UUID with a matching email can disambiguate legacy duplicate IDs.
    let profile = rows[0];
    if (rows.length > 1) {
      const verified = [];
      for (const row of rows) {
        const { data, error } = await admin.getUserById(row.id);
        const user = data?.user;
        if (error || !user || user.id !== row.id ||
            normalizeEmail(user.email) !== normalizeEmail(row.email)) throw denied();
        if (user.email_confirmed_at) verified.push(row);
      }
      if (verified.length !== 1) throw denied();
      profile = verified[0];
    }
    expectedId = profile.id;
    email = normalizeEmail(profile.email);
    if (!email || !expectedId) throw denied();
  }

  const { data, error } = await auth.signInWithPassword({ email, password });
  if (error?.status === 429) throw new AuthError(429, "Too many attempts. Try again later.");
  if (error?.code === "email_not_confirmed") {
    throw new AuthError(401, "Verify your email before signing in.");
  }
  if (error || !data?.session || !data.user?.email_confirmed_at ||
      (expectedId && (data.user.id !== expectedId || normalizeEmail(data.user.email) !== email))) {
    throw denied();
  }
  return { session: data.session, user: data.user };
}

// Serialize writers for the same normalized ID, including concurrent signups
// before Supabase sends a confirmation. Use one connection for the entire lock.
export async function withCollegeId(getClient, collegeId, ownerId, write) {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    if (collegeId) {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended(lower($1), 0))", [collegeId]);
      const { rows } = await client.query(
        `SELECT id FROM profiles WHERE ${collegeKey} = lower($1)`, [collegeId]
      );
      // An existing owner can edit unrelated fields without creating a
      // new claim, even if a legacy duplicate is still awaiting review.
      if (rows.length && !rows.some(row => row.id === ownerId)) {
        throw new AuthError(409, "College ID unavailable. Check the ID or contact support.");
      }
    }
    const result = await write(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") throw new AuthError(409, "Profile details unavailable. Contact support.");
    throw error;
  } finally {
    client.release();
  }
}
