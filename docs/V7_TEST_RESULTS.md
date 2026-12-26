# ChronoPlan V7 verification report

Both archives are independent local release candidates, not a hosted V7 deployment. All tests use fictional records and isolated transport. Nothing was pushed to GitHub; no live Supabase, Railway or other hosting service was modified.

## Shared local server and workflow tests

| Suite | Result |
|---|---:|
| All shipped SQL migrations, hosted-style ACL/range overlap/workflow fixture | 81 assertions passed |
| Existing durable scheduler job / lease / stale-revision / cancellation | 19 passed |
| Existing review-only weekly/leave automation | 6 passed |
| V7 actual operating-rule rollback preview, impact approval, stale guards, persisted constraints, tenant access and audit | 10 passed |
| V7 exam preview/edit, six simultaneous reservations, capacity and conflicts, lock, revision, role and cancellation | 9 passed |
| V7 branch access, teacher requests and actual availability applied to hard server validator, safe published projection, notifications, revocation | 10 passed |
| V7 version comparison, owner private archive, recovery/preview rollback, recurring snapshots ACL/retention/failure rollback | 13 passed |
| V7 staged request correlation and idempotent next-week creation | 3 passed |

The local database uses PostgreSQL/PGlite with emulated Auth and hosted default grant simulation. It is not evidence of actual hosted Auth/Edge tests. Tests exercise server RPCs rather than merely rendering forms. New exam, finder and export features deliberately reuse the existing authoritative schema/permissions rather than introducing duplicate timetable data.

## Shared two-engine acceptance fixture

The common fictional input `tests/fixtures/v7-two-branch.json` is tested with both the actual Python solver and the native TypeScript engine. One teacher has a combined two-batch lecture plus a different-branch class and a mandatory 30-minute journey; a separately invigilated locked exam reserves the second combined batch. Both engines in a staged branch fill place the combined lecture at 09:00–10:00 and the cross-branch lecture at 11:30–12:30 while retaining the original locked exam. Removing the later slot produces a valid partial solution with the missing target explicitly reported. Independent validation detects no hard conflicts in the retained sessions. This is a local test, not a benchmark of real Momentum data or Supabase free-tier CPU.

## Additional validation included

- Frontend new tests: rules (6), exam domain (9), finder/report (10 pure + 3 SSR), actual XLSX write/read plus local QR generation (8), backup version comparison/file parsing (8), staged branch plan/merge/coverage/locale (6). QR test fixtures use fake public URLs; an independently decoded pair of batch/master QR images matched the exact nested paths. No third-party QR generator.
- No student login flow or student authentication tables were added. Existing safe anonymous publication APIs are preserved; actual staff-only and anonymous access are covered by the PGlite assertions.
- Actual manager approval for availability modifies persisted scheduling master data, but session change requests remain review-only.
- Both portable builds have blank project variables. A chunk-size warning from the existing XLSX/main bundle is nonblocking.

## Host / production acceptance to complete

1. Deploy one edition to a separate HTTPS frontend and dedicated staging Supabase project using V7_DEPLOYMENT.md. Confirm the correct edition's health; apply new migrations only after backups.
2. Verify real Auth, tenant/branch permissions, login-free signed-out batch QR, published revision and revocation, teacher requests, staff portal and exam planner.
3. Run representative two-branch and combined schedules against real hosted limits. Logic engine is bounded by Supabase Edge CPU; resume a valid partial stage/fill or choose fewer branches. Main uses CP-SAT with its configured time limit. Neither edition automatically relaxes constraints or publishes.
4. Exercise actual desktop and mobile devices; check PDF output physically and XLSX in Excel; configure optional cron and test one consenting push notification. Inspect real outage behavior.
5. Enable recurring backup only after administrator configures the trusted SQL cron tick; download and test recovery into a new draft. Separately test complete independent project backup/restore, including auth/storage.
6. Remaining limitations are documented in V7_FEATURES.md: not every interface string has Hindi translation, branch role is scoped read/request, full master/Auth/disaster recovery remains administrator-level, and examination planner does not promise automatic comprehensive optimisation.

No actual external services were activated, no data imported from Momentum, no publication made. Preserve the original V6 and repository until a separately authorized release.

## Prior V7 Logic Edition exact build (historical baseline)

- 27 Vitest files, **161 passed**, one optional PDF fixture skipped.
- Strict TypeScript check passed. Vite production build passed (55 portable files; no credentials).
- Native independent validator and shared two-branch fixture: 16 Node tests passed.
- Native Edge gateway 19 assertions passed including real solver/validator through mocked authenticated RPC transport.
- No external scheduling host/Python worker code shipped in this edition.
- Actual Chromium unconfigured production build checks: 3/3 (desktop, mobile, nested public route refresh). No real Auth or API connection.
- Local PGlite + native engine durable fixture: 10/10, including real job claim/store, stale result denied, exact combined reservations, immutable publication safe projection, linked teacher and anonymous batch, revoked batch link inaccessible.
- Real Chromium 390px new examination planner smoke passed: explicit preview then one normalized commit with two batches, rooms and invigilators, IST→UTC conversion, edit identity/revision, duties rendered, no page errors or external requests.

### Re-run locally

Install Node and lockfile dependencies, then `npm --prefix apps/web test`, `npm --prefix apps/web run build`, `npm --prefix tests/db ci`. Run each `node tests/db/v7-*.test.mjs` individually or the supplied CI workflow. For the Logic Edition use `node --experimental-strip-types --test tests/logic/*.test.ts`; for Main run the Python scheduler and integration pytest suites with the supplied requirements and explicit test memory mode (as configured by CI). Browser checks require installed Playwright Chromium; use `node tests/e2e/v7-exams-mocked.cjs` with optional `CHROMIUM_PATH`. These commands use fictional fixtures, not your actual classroom records. See builds/verification for the captured results.

## Customization update — Logic Edition exact local build

This independently packaged Logic release uses the unmodified native TypeScript scheduler and shared approved customization source. No Python worker or external compute service is bundled.

| Suite | Result |
|---|---|
| TypeScript strict and Vite production | PASS; blank portable configuration |
| Frontend Vitest | 183 passed / 1 optional PDF skip, 31 files |
| Native Logic engine and validator | 16/16 |
| Native Edge gateway | 19 assertions, including actual in-process native solve |
| Staging guards | 12/12 |
| PGlite migrations | All 25; 79 checks standard, 84 hosted-style |
| Combined DB regressions | 17 suites passed; native durable generation fixture 10/10; new managed login 3 groups, archive 3 groups, branding 7 and publish 10 |
| Actual blank Chromium production entry | 3/3 desktop/mobile/deep route |
| Existing authenticated workspace/solver workflow | 4/4 fictional browser tests |
| Responsive UI | 1440/390/360px passed |
| New master lifecycle, branding, teacher login, guided publish | All four mocked browser workflow suites passed |
| Nested GitHub Pages-style fixture | PASS public deep links, PWA/static scope and auth redirects |
| Additional prior browser regressions | PASS push 4/4, board/teacher public link 2/2, Studio bulk/edit/undo, exam preview/commit, V6 review |

Captured output: `builds/verification/customization-update/`. The previous top-level verification logs are the historical baseline. This evidence does not certify hosted Logic CPU headroom, actual Supabase Auth login with reserved synthetic IDs, real teacher devices or real Momentum data. These require a separate staged Logic installation, not the existing Main database.
