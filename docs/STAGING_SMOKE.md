# Dedicated ChronoPlan staging smoke verification

This runbook prepares a real two-user, two-tenant smoke test of ChronoPlan using Supabase Auth, PostgREST, SQL RPCs, and the deployed scheduler Edge proxy. It does **not** create a Supabase project, deploy a service, create Auth users, apply migrations, or run live tests automatically. The normal application and CI remain unchanged.

## Safety boundary

- Use a **new, isolated and disposable ChronoPlan Supabase project**. Do not use real academic data or another application/customer database. The smoke creates two fictional organizations and associated fixtures; it must not run in production.
- The executable refuses missing/mismatched project ref and HTTPS target, missing explicit staging confirmation, explicitly blocked project refs, privileged keys, non-smoke accounts or accounts with accessible non-smoke organizations. It also requires a separate server-side marker explicitly allowlisting both fictional account UUIDs and the exact project reference. Ordinary production deployments do not have this marker; missing/invalid marker stops all fixture creation. There is no public API for reliably proving the business purpose of an arbitrary Supabase project, so the operator must independently confirm the SQL Editor and credentials belong to staging before installing the marker.
- The script requires a normal Supabase public publishable key or legacy anon JWT and ordinary email/password login. No service-role key, admin API token, scheduler secret, or frontend privileged key is required. The two credentials stay in your local environment, never in the ZIP, Git, chat transcript, or printed test results.
- Every run uses newly generated resource UUIDs and organization slugs `cp-smoke-<random-run>-a` and `cp-smoke-<random-run>-b`. The script prints only test outcomes and the run namespace, not account emails, passwords, key/token or public URLs. Prior fictional runs are never overwritten or deleted. Failed requests are not automatically retried.
- Test link revocation is part of the smoke assertions. On failure, `CP_STAGING_REVOKE_LINKS_ON_EXIT=yes` explicitly permits only revoking this exact current-run fixture batch link once ownership and namespace are re-verified. No organization, auth account, snapshot, or other row deletion is attempted. Organization deletion is intentionally not implemented as an app RPC because immutable snapshots must not be silently removed.

## One-time staging setup (operator-controlled)

1. Create/select the new isolated Supabase project and obtain its hosted project reference (20 lowercase alphanumeric characters) and public key. In that project's SQL Editor apply **all** application migrations in `supabase/migrations` in ascending order. Refer to [DATABASE.md](DATABASE.md). Do not run early migrations alone.
2. Under the staging project's Authentication → Users, create two **confirmed test-only Auth users** with email/password. Use distinct user-controlled test addresses/aliases with local parts `chronoplan-smoke-a` and `chronoplan-smoke-b` (optional suffix/plus alias allowed), not a live staff account. E.g. `chronoplan-smoke-a+staging@your-test-domain`, `chronoplan-smoke-b+staging@your-test-domain`. The example.invalid addresses in the env template are placeholders; choose addresses you control. Do not send real invitations or messages. Record their Auth user UUIDs and choose passwords locally. Neither user should belong to a real organization. The script signs in only; it does not create/confirm/invite users.
3. **Explicitly enable the stage-only server marker:** open `tests/staging/enable-staging-smoke.sql.example` in a text editor, replace the exact project ref and two test UUID placeholders, re-check the active SQL Editor project, and execute the complete SQL once in that dedicated staging project. The marker verifies the test account local-part names and stores only their UUIDs and allowed project ref in a private schema. The public function returns just a boolean for the signed-in user's identity. It is separate from the application migrations, use it only for a dedicated test project. Without it no fixture writes occur.
4. For full live acceptance deploy the bundled native TypeScript scheduler-proxy Edge Function to that same new Supabase project. See [DEPLOYMENT.md](DEPLOYMENT.md). The smoke checks the native engine health before generation and calls Edge using actual authenticated JWTs. No separate solver credentials are needed.
5. Copy `tests/staging/.env.example` into repository root as `.env.staging.local` (already ignored by Git), then fill the ref, HTTPS URL, explicit confirmation, public key, two fictional email logins and passwords. Set `CP_STAGING_BLOCKED_REFS` to any known production/forbidden refs as a second independent guard. Keep full mode for end-to-end scheduler checks. If the scheduler is not yet deployed, set `CP_STAGING_MODE=db-only` deliberately; that tests actual database/Auth with a deterministic synthetic generated fixture, does **not** verify real Edge/solver integration, and must not be reported as a full pass. Set `CP_STAGING_REVOKE_LINKS_ON_EXIT=yes` if you want the narrowly scoped failure cleanup described above.

## Run

Node.js 22+ suffices for this dependency-free smoke. From the repository root:

```sh
# Guard-only, no network calls:
node --env-file=.env.staging.local tests/staging/smoke.mjs --check-config

# Explicit real staging run (writes fictional test records ONLY after the stage marker check):
node --env-file=.env.staging.local tests/staging/smoke.mjs --run
```

The first command checks local interlocks, **does not** verify server marker, credentials or connectivity. The second performs actual Auth sign-in, verifies both user IDs against Auth, checks the stage marker, then checks their existing organization memberships before any ChronoPlan fixture write.

Expected stages (each prints PASS or stops with a nonzero result):

- Two distinct authenticated users and new independent organizations; normal owner PostgREST reads/writes and failed cross-tenant reads/inserts/updates/RPCs.
- Two concurrent real HTTP edits sharing revision 0; exactly one succeeds and revision/entry count is one. Independent alternative draft reserves the same resources correctly.
- Full mode only: authenticated Edge starts real native TypeScript job, another tenant cannot read it, solver fulfills an eligible combined-batch target, independent service validation succeeds, stale solver result cannot overwrite later real edit, then fresh returned generation applies. DB-only uses a known-valid synthetic fixture and reports explicit scheduler SKIP.
- Combined class contains one teacher, two batch associations, one room reservation; duplicate overlapping insert rejected by authoritative Postgres. Academic draft includes a separate teacher's visible class and hidden internal class.
- Account B becomes explicitly linked teacher only in A while remaining owner in B; this teacher cannot read raw staff/draft data or approve; anonymous and teacher views cannot see unpublished draft.
- Manager review/approve/publish, immutable published entry update rejected; anonymous token shows only allowed published rows for selected batch, with private notes/contact values/hidden class/other combined batch/default room details excluded. Cross-tenant token misuse fails. Teacher sees only own assigned published class, not the other teacher's.
- Changing a fictional teacher master name does not rewrite a published snapshot. Revoke, re-enable, rotate, and revoke again. Both public tokens are revoked on success.

On failure, the process prints the failed check or route name and HTTP status, without raw response/credentials. A 401/403 during initial login/marker indicates credentials or explicit staging provisioning need checking; a 503 on the scheduler indicates configured service secrets or URL may be missing; a job that disappears after service restart must be regenerated. A timed-out/uncertain write is **not automatically retried**. Inspect the printed run namespace in the isolated staging project first; start a fresh run only after resolving the issue. The retained fictional tenants allow manual UI verification. A disposable staging project can be reset or removed by its administrator after all tests, separately and intentionally; this script never resets or deletes it.

Keep the expected 2–3 test classes visible only in the isolated staging app, review the actual browser login/Timetable Studio/public and teacher views separately, and verify backup/restore, auth expiration, deployment security, load and sustained concurrency before real use. This is a focused API smoke, not complete commercial production certification.

## Offline verification (does not require Supabase credentials)

```sh
npm --prefix tests/staging test
npm --prefix tests/db ci
npm --prefix tests/db test
# Exact native engine staging fixture cross-check (Node 22+):
npm --prefix tests/db run staging-fixture
```

The guard and HTTP tests use no real credentials. The local cross-check runs the same fixture with the native engine and PGlite, including stale revision rejection, combined session persistence, safe published projection, teacher scope and link revocation. These are local emulated Auth and database tests, not hosted certification. See TEST_RESULTS.md for this edition’s actual outcomes.
