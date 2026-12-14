import test from "node:test";
import assert from "node:assert/strict";
import { login, withCollegeId } from "../src/auth.js";

const password = "  " + crypto.randomUUID() + "  ";
const account = (id, verified = true) => ({
  id, email: id + "@" + "example.invalid", email_confirmed_at: verified ? new Date() : null,
});
const active = account("active");
const pending = account("pending", false);

function attempt(identifier, users, options = {}) {
  const query = async (_, [key]) => {
    assert.ok(key.toLowerCase() === "abc");
    return { rows: users.map(u => ({ id: u.id, email: " " + u.email.toUpperCase() + " " })) };
  };
  const admin = { getUserById: async id => ({ data: { user: users.find(u => u.id === id) } }) };
  const auth = { signInWithPassword: async credentials => {
    assert.ok(!options.noAttempt);
    assert.ok(credentials.password === password);
    const user = users.find(u => u.email === credentials.email);
    assert.ok(user);
    if (options.invalid) return { error: { code: "invalid_credentials" } };
    if (!user.email_confirmed_at) return { error: { code: "email_not_confirmed" } };
    return { data: { session: {}, user: options.other || user } };
  }};
  return login({ email: identifier, password }, query, admin, auth);
}

test("email trims and normalizes without changing password", async () => {
  assert.ok((await attempt(" " + active.email.toUpperCase() + " ", [active])).user === active);
});
for (const key of ["abc", "ABC", "  AbC\t"]) {
  test("college identifier variation " + key.trim(), async () => {
    assert.ok((await attempt(key, [active])).user === active);
  });
}
test("invalid password", () => assert.rejects(attempt("abc", [active], { invalid: true }), { status: 401 }));
test("unconfirmed account", () => assert.rejects(attempt("abc", [pending]), /Verify your email/));
test("UUID mismatch", () => assert.rejects(attempt("abc", [active], { other: account("other") }), { status: 401 }));
test("one verified legacy match regardless of order", async () => {
  for (const rows of [[pending, active], [active, pending]]) {
    assert.ok((await attempt("abc", rows)).user === active);
  }
});
test("unknown and ambiguous identifiers never try passwords", async () => {
  for (const users of [[], [active, account("second")], [pending, account("other", false)]]) {
    await assert.rejects(attempt("abc", users, { noAttempt: true }), { status: 401 });
  }
});
for (const owner of [null, "other", "active"]) {
  test("college ID claim: " + (owner ?? "registration"), async () => {
    const calls = [];
    const client = {
      async query(sql) {
        calls.push(sql.split(" ")[0]);
        return { rows: [{ id: active.id }, { id: pending.id }] };
      },
      release() { calls.push("release"); },
    };
    const result = withCollegeId(async () => client, "ABC", owner, () => calls.push("write"));
    if (owner === active.id) await result;
    else await assert.rejects(result, { status: 409 });
    assert.deepEqual(calls, ["BEGIN", "SELECT", "SELECT",
      ...(owner === active.id ? ["write", "COMMIT"] : ["ROLLBACK"]), "release"]);
  });
}
