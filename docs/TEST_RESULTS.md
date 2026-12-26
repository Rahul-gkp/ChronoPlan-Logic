> **V6 reference:** for V7 use V7_DEPLOYMENT.md, V7_FEATURES.md and V7_TEST_RESULTS.md. This material describes the prior release; do not reuse live credentials or treat historical verification as V7 evidence.

# Logic Edition verification and release checklist

This report concerns the independent Supabase-only Logic Edition. No production repository, database, Railway service, Edge deployment or hosting configuration was changed. No actual staff records or credentials were used.

## Verified local tests

Executed on Node 24.24.0, using repository-locked test dependencies. CI also targets Node 22. Results from fictional records:

| Test suite | Result |
|---|---:|
| Independent TypeScript validator | 15 passed |
| Native scheduler gateway | 19 passed (18 mocked Auth/lease/API checks + actual native engine/validator through the gateway with mocked RPC transport) |
| PostgreSQL/PGlite schema, RLS and hosted-style ACL simulation | 76 passed |
| Draft editing and templates | 20 passed |
| Durable job lease, cancellation and stale revision protection | 19 passed |
| Push and reception board database fixtures | 24 passed |
| Master link and teacher invitations | 8 passed |
| Review-only scheduling automation | 6 passed |
| Push policy | 4 passed |
| Staging guards and transport fixtures | 12 passed |
| Native scheduling + actual local PostgreSQL job/store/apply/publication fixture | 10 passed |

The last test uses a real native scheduling solution claimed through local service-role-only job RPCs, stores its terminal result, rejects stale revision, applies a fresh combined session, creates exactly four resource reservations, verifies no hard conflicts, publishes only its fictional fixture, checks teacher/public projections, and revokes its public link. No network or hosted PostgREST/Auth was involved. Existing migrations match the original 17 files byte for byte.

## Synthetic performance benchmark

`node --experimental-strip-types tests/logic-benchmark.mjs`

This local Node fixture approximates a small institute: two branches, 23 fictional teachers, 41 batches, 24 rooms, six subjects, 226 lecture targets and 12 recurring slots across six days. On one final local run:

| Trial | Scheduled | Unmet | Independent conflicts | Wall clock |
|---|---:|---:|---:|---:|
| 1 | 226/226 | 0 | 0 | 528 ms |
| 2 | 226/226 | 0 | 0 | 185 ms |
| 3 | 226/226 | 0 | 0 | 255 ms |

A deliberately shortened 180 ms first pass allocated 172 lectures; a follow-up fill using its exact sessions at the new revision reached **226/226**, with all IDs preserved, unique sessions, zero overfill and zero independent conflicts. Other runs under concurrent compute had partial coverage, so this is not a guaranteed speed or result on Supabase or on actual Momentum master data. Review real constraints and repeat a partial fill or narrow scope. No optimal result claim.

Supabase [documents](https://supabase.com/docs/guides/functions/limits) a 2 CPU-second budget per worker (along with memory/wall-clock limits). The native engine targets a conservative 700 ms solve window and operation ceilings; validation is bounded and fails closed. A worker can still be shut down under resource pressure. Durable leases, cancellation and revision checks prevent an unsafe or stale result from changing a draft. Retry an interrupted job after its lease expires or cancel and start a smaller run.

## Reproduce locally (Node 22+)

```powershell
npm --prefix apps/web ci
npm --prefix apps/web run test
npm --prefix apps/web run build
node --experimental-strip-types --test tests/logic/*.test.ts
node --experimental-strip-types tests/logic-benchmark.mjs
node tests/staging/scheduler-proxy.test.mjs
node --test tests/staging/guard.test.mjs
npm --prefix tests/db ci
npm --prefix tests/db test
npm --prefix tests/db run draft-editing
npm --prefix tests/db run staging-fixture
node tests/db/scheduler-jobs.test.mjs
node tests/db/push-board.test.mjs
node tests/db/master-teacher-invite.test.mjs
node tests/db/automation.test.mjs
node --test tests/db/push-policy.test.mjs
```

To repeat hosted-style grants simulation in PowerShell, set `$env:CP_SIMULATE_HOSTED_ACL="1"` before running the migration test. No production data is needed. The included GitHub CI workflow installs Chromium and executes the isolated browser features as a separate verification stage. See [browser instructions](../tests/e2e/README.md).

## Release acceptance (pending separate hosted deployment)

1. Deploy all migrations and native function to a new dedicated Supabase project, then frontend to an isolated HTTPS site. Confirm native scheduler health after real signup and login.
2. Run the guarded live staging fixture: two distinct users and tenants, real Auth/PostgREST/RLS, generation and validation, rejected stale revision, correct combined reservation, review/approve/publish, cross-tenant denial, teacher-scoped and anonymous projections, link revocation.
3. On desktop and Android, verify editing, touch controls, draft undo/redo, weekly views, teacher dashboard, master and batch links, import review, PDF layout and actual XLSX, PWA and offline behavior.
4. Verify real larger-week performance under CPU/memory/quota limits. If a valid proposal is partial, rerun remaining lectures or narrow branch scope. Confirm actual class assignments with academic managers.
5. Test a backup and restore in an isolated DB; test Edge/website rollback; confirm privacy, audit and least privilege. Enable optional cron, push and consent only after operator review and staging.
6. Do not use the original live project for experimental setup. No live deployment, external message delivery or real-device certification was done while creating this archive.

## Browser/frontend final verification

- Frontend: **111 Vitest tests passed**, 1 optional PDF fixture skipped, 19 files. Includes 12 native engine tests and explicit branch scope tests.
- TypeScript and Vite production build succeeded. Nested Pages build and blank-config portable build also succeeded. The existing large-chunk warning is nonblocking.
- Rendered Chromium (local Chromium 158, synthetic transport only): unconfigured root/mobile/deep route 3/3, full mocked Auth/Studio/branch-scoped asynchronous generation with transient polling failure and recovery/apply/review/publish/guest read 4/4, nested Pages public schedule/board and route restoration 1/1, web push consent/configuration 4/4, board 2/2. Actual 360px touch move/resize and 390px bulk edit/undo/redo checks passed.
- Responsive 1440px and 390px fixtures completed all screen checks. The 360px fixture reached session editor but timed out waiting for matrix in the initial concurrent run; separate 360px touch editor test passed.
- V6 visual source review fixture passed mobile change preview, co-teacher substitution and CSV source checks before timing out waiting for the PDF source comparison button. A baseline rerun did not reach sign-in in the test environment, so this is unresolved rather than evidence of a Logic Edition regression. Run this and the complete responsive test again in normal Chromium/GitHub CI before production.
- The actual deployed Supabase Edge environment was not invoked. The gateway's network boundary is emulated, with the real native logic exercised separately and in the integrated fictional test. No real push, PDF extraction of actual institutes, or production publish occurred.
