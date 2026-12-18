# GMU NEXORA administration

Start the backend once with `npm run backend:dev` to apply the additive PostgreSQL migrations. Start the frontend in another terminal with `npm run dev`. Use the existing server environment. Keep the database credentials and Supabase service key on the server.

## Local operator

Use an existing, verified demonstration account with a matching local profile. Confirm the UUID in Supabase Authentication. From the repository root, replace the placeholder with the account UUID in lowercase.

```powershell
node server/src/provisionAdmin.js grant "<profile-uuid>"
node server/src/provisionAdmin.js revoke "<profile-uuid>"
```

The CLI accepts a loopback database host only. Grants check Supabase confirmation and the local profile. Revocation works even if the target has lost access to Supabase. Grant a second verified operator access and verify that they can sign in before revoking the first. The last administrator cannot be removed by the command. Local actions identify the database operator by session user. Limit local database and server environment access to trusted operators.

## Demonstration

1. Sign in as the dedicated administrator and open `/dashboard/admin`. No departments or administrators are seeded.
2. Under Departments, create two departments with distinct codes. Existing departments may need a code on first edit. Creation timestamps for pre-existing rows reflect migration time.
3. Under Faculty Management choose Find verified account. Search by name, exact College ID or UUID. Confirm the account by UUID suffix. Assign two different faculty members to the first department. Assign one to the second department as well. Make one membership primary.
4. Under Reviewer Management appoint the second member as reviewer in the first department. A reviewer is a faculty member with an additional departmental permission. Administration alone does not provide access to material.
5. Sign in using separate browser profiles. Submit a resource, check the review queue, then transfer the contributor. The original submission stays in its department. An independent active reviewer there can finish it. Assign a replacement reviewer if necessary.
6. Check the dashboard and assistant in both departments. Revoke access and retry a previous resource link. Check the audit tab. Verify that the contributor's personal documents and workspace remain available only to that account.

Department deactivation suspends all its memberships, including reviewer permissions, until reactivation. Individual revocation clears primary and reviewer rights. Restoring the membership restores faculty access only. Transfers do not copy reviewer permissions. An existing destination membership keeps its own rights. The primary flag moves if the source was primary. With no active primary, the first active department by name is selected.

Institutional resource totals include retained approved and pending records in inactive departments. Faculty and reviewer totals count distinct users with effective access. Department rows show assigned active memberships. Directory counts respect the existing faculty visibility rule. Requests check database permissions on the server. Screens refresh access on navigation or window focus. Previously downloaded files cannot be recalled.

## Local integration checks

Run only against the local development database. These tests simulate authenticated identities and use temporary tables.

```powershell
Set-Location server
$env:NEXORA_TEST_DB = "local"
node --test test/*.test.js
```
