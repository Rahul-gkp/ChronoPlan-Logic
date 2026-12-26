# V8.0 Ultra — Smart Auto Scheduler, Logic Edition (native Supabase, no external Python service)

**Release status:** new `release/v8-ultra` source branch only. The existing live V7 main branches, shared Supabase database, deployed gateway versions and existing Railway service are intentionally untouched. No data has been seeded, no migration or Cron has been run against production, and no live deployment is triggered from this release branch. See [V8 operator/deployment guide](docs/V8_SMART_SCHEDULER.md).

## Completed source changes

- Dashboard and sidebar Generate Next Week workflow: organisation-timezone next Monday–Sunday, verified teacher and batch eligibility, requirement-based staged generation, room and teacher workload review, previous published pattern preference, actionable missing targets and conflict checks. Existing draft data, locked sessions, examinations and published history protected. Explicit manager review and publication only.
- Branch/building classroom management: configurable editable range defaults 1–12, independent Khajanchi or any other branch/building, explicit preview/confirm, duplicate checks, archived unverified capacity, restore with real seats and room-policy readiness. Existing room identities remain intact.
- Optional weekly generation: single engine per organisation, weekday/minute/timezone, shared dedup ledger, isolated Main/Logic leases, stale-input rejection, cancellation and manager notification. Disabled until separately configured. Validated drafts only; never automatic publication.
- Session eligibility: informative missing subject/teacher/branch/batch mappings, manager-only exact batch-subject link confirmation, no silent or guessed eligibility, in-editor authoritative error and refresh handling.
- Shared migrations are identical in both release branches. Main source now includes previously shipped Logic migration 035 for compatible fresh deployments, without replacing the Main Python gateway. Logic keeps its native gateway and no Python service dependency.

## Database files

- `035_logic_shared_jobs.sql` — SHA-256 `1778f3525122258030ada23aa8bb0c23adea2fb876c0a5ef9d04a808186a2bb1`
- `036_v8_building_rooms.sql` — SHA-256 `c365eb6a5c142148f521943e7e135ca7febea9cf520428a22ca608bb33783524`
- `037_v8_weekly_automation.sql` — SHA-256 `6270e570587f5a36f1c68f364ff0084d5727d3aa122a30a305ac9a422a151e47`
- `038_v8_weekly_context.sql` — SHA-256 `ddc9e979227d801ee5fb6862b0bff736c7d217ee427ba69dbfc81329f0e053d8`
- `039_v8_session_eligibility.sql` — SHA-256 `e8efebcbfb357af85dca9aa51fbf3256d21b9e398eef81bebb5d09f63ef66929`

On the existing shared V7 database, 035 has already been applied. Only newly required 036–039 should be reviewed/applied once during a later approved deployment. Never rerun old migration files or overwrite the Main gateway.

## Verified local module checks

- Main CP-SAT existing solver: 34 unit + 6 integration tests. Actual SQL-generated V8 Main job payload accepted by CP-SAT, valid result applied once as an unchanged draft with manager notification; 11 automation fixture groups passed. Logic actual native solver generation and apply tested separately in 11 groups.
- Room SQL 5 groups; Chromium 1440 and 390 px exact preview/confirmation, grouping/capacity/archive/restore. One-click wizard 6 SQL groups + 7 actual app browser scenarios (owner/operator, duplicate protection, rooms and teacher review, locked exams, stale edit and explicit publication).
- Session eligibility DB, 4 unit checks, owner 390px/operator 360px actual browser; prior auth 4 workflows, manual edit, touch resize, undo/redo and V6 review regression passed.
- All fixtures use invented records and reserved .invalid mock origins only.

## Combined frozen release verification

- The production TypeScript/Vite build and full frontend unit suite passed on both editions: Main 180 passed / 1 optional PDF skip; Logic 197 passed / 1 optional PDF skip.
- The combined shared-schema regression suite includes normal and simulated hosted-ACL migration checks, native staging fixtures, and V8 classroom, automation, weekly context and session eligibility security tests. All tests are isolated; no hosted database changes.
- Main gateway 24 assertions; native standalone/shared gateway checks, native solver 16 tests and staging guard regression retained. Actual Main CP-SAT and native Logic weekly job generation validated locally.
- New feature and prior role/approval/interaction browser flows passed; GitHub Actions reruns the full suite on the release branch. Hosted cron, real account acceptance and deployment are not represented as tested.

## Remaining deployment acceptance

- Verify the exact GitHub release-branch workflow. Never deploy from non-main branch; Pages job checks now explicitly enforce main-only even for workflow_dispatch.
- Stage 036–039 in an isolated Supabase project/schema, compare existing policies and version snapshots, deploy updated separately named Main and Logic gateways, then run actual authenticated generation and publication on fictional data.
- Only after owner approval may the reviewed source be merged and frontend deployment triggered. Enable optional Cron only after confirming installed engines and project quotas. Actual Momentum teacher, branch and room records/capacities require administrator verification; no room count or teacher assignment was invented.

Historical V7 record follows.

# Live shared-database preview checkpoint — 26 December 2026

- Separate repository: https://github.com/Rahul-gkp/ChronoPlan-Logic
- Live preview: https://rahul-gkp.github.io/ChronoPlan-Logic/
- Deployed frontend commit: `208990ef6bcbf635ea442cff99d0e9937abc39f0`; [GitHub CI](https://github.com/Rahul-gkp/ChronoPlan-Logic/actions/runs/51979914556) and [Pages build/deploy](https://github.com/Rahul-gkp/ChronoPlan-Logic/actions/runs/51979989418) both completed successfully.
- The optional additive `035_logic_shared_jobs.sql` was applied on the compatible existing project as migration `20261226165802`; separate `logic-scheduler-proxy` v1 is active. Existing Main RPCs, rows, table ACLs and Edge functions remained unchanged. Hosted rollback-only fixture passed; unauthenticated requests were rejected; exact Auth redirect was added without replacing Main's Site URL.
- The new frontend uses the native Logic scheduling function and the same academic records/accounts. Manual generation requires no Railway/Python; optional shared automation remains Main-managed. Edits and publications affect both editions. Existing Main site and scheduler remain independent of this deployment.
- Live root, JS, manifest and scoped service worker returned HTTP 200; deployed JS uses `logic-scheduler-proxy` and has no Railway URL. Actual live desktop email/teacher-ID sign-in screens rendered. Mobile Chromium rendered the exact live public assets at 390px without horizontal overflow or uncaught page errors. Full CI verified fictional workflows, including shared-mode job routing and auth storage isolation.
- Not verified yet: authenticated hosted native generation against actual Momentum data; real teacher sign-in on this new URL; physical device push and production operational acceptance. Test on a fictional draft before staff use. No actual timetable was published during deployment verification.

Updates are pushed to the separate repository; Pages deployment is currently manual in Actions → Deploy ChronoPlan frontend to GitHub Pages → Run workflow. Verify CI and the shared endpoint before deploying updates; never deploy the standalone gateway over Main.

---

# Shared-database coexistence checkpoint — Logic Edition

Source candidate adds optional `035_logic_shared_jobs.sql` and a separately named `logic-scheduler-proxy` Edge gateway. Default standalone deployment remains unchanged. Shared mode intentionally uses the existing academic records and authentication credentials, but Main and Logic durable generation jobs have separate tables, routes and leases. Same server revision and conflict checks protect both frontends; no existing scheduler RPC, table ACL, policy, or Main worker callback is changed. Logic shared-mode cron is disabled; the optional shared automation queue remains Main-managed. New Logic sign-in uses an independent scoped browser session; existing Main global sign-out semantics are unchanged.

Local verification: 9 shared-database regression groups (including exact hosted rollback-only SQL tested locally), 183 frontend tests passed with one optional PDF fixture skipped, production build/typecheck passed; both standalone and cohost native Edge fixtures passed 19 assertions including real solver and validator; 16 scheduling tests passed. Shared-mode Chromium 4/4 passed: independent login and local sign-out; generation/status retry/apply/review/approve/publication/public link; linked teacher access; signup/reset. Main preflight and deployment status must be separately checked. No real timetable should be modified for a deployment test.

Deployment: see [shared database deployment](docs/SHARED_DATABASE_DEPLOYMENT.md). Apply only additive 035 when cohosting on a verified existing compatible project; never repeat original migrations or deploy standalone scheduler-proxy over Main. Verify `logic-scheduler-proxy` and Main unchanged before publishing the separate site.

---

Previous ZIP checkpoints (historical):
# V7.0 Ultra progress — Logic Edition (Supabase-native TypeScript)

Baseline: original V6 shared source and the separate V6 Logic Edition. All work for V7 is confined to fresh downloadable directories. No commits, GitHub pushes, live migrations, data edits, hosting changes, new sign-ins or messages to real teachers/students.

Shared workstreams implemented: reviewed multi-stage scheduling, atomic next-week draft prep, operating rule builder, exam and invigilation planner, teacher availability / change request and branch desk, free resource finder and daily reports, saved-version comparison and academic recovery, optional recurring logical backup, export designer and locally generated timetable QR codes, bilingual navigation/selected portal and scheduling controls. Existing functionality and login-free students retained.

New migrations: 026_v7_rules.sql, 028_v7_staff.sql, 029_v7_backup.sql, 030_v7_staged_correlation.sql, 031_v7_backup_automation.sql. Exam/finder/export use existing SQL workflows. The original V7 release carried the exact same 22 migrations in both editions. The customization update below adds 032–034 (25 total).

Engine: Runs directly in the bundled Supabase Edge Function. No external scheduler, Python integration or always-on PC required.

Verification: [V7_TEST_RESULTS](docs/V7_TEST_RESULTS.md). Remaining work: exact hosted deployment with isolated fictional fixtures, real-device acceptance for optional notifications and QR sharing, performance/load review and independent recovery drill. Extend Hindi translations across remaining administrative screens and complete broader advanced exam seating, branch write permissions and disaster recovery only after the present workflows are reliable.

Next step: stage one edition in a **new** Supabase project with a separate frontend URL; confirm no conflicts and authorized roles; preserve V6; deploy only after owner approval.

## V7 Ultra Logic Edition customization update

- Baseline: verified prior Logic Edition archive, SHA-256 `34f32c3d3f9e4edd705922ddd9e2159a43c621745672fbc3c8efe75d133e1e16`. Shared customization source from reviewed Main PR #10 (head `4700757f9e1d96381da2c841fe86e29a36be8061`), without its external compute components.
- Added tenant app name, validated logo/accent settings, overview clock and time-of-day campus artwork, distinct navigation icons, safe Master Data archive/restore, owner-managed teacher login IDs/passwords, and guided two-step Review & Publish. Existing login-free student links and the separate Logic architecture remain.
- Added migrations `032_v7_branding.sql`, `033_v7_teacher_login.sql`, `034_v7_easy_publish.sql` and `teacher-access` Supabase Edge Function. The original native TypeScript scheduler gateway, solver, validation and Logic-specific generation/polling remain intact.
- No GitHub push, live database or Auth changes, real timetable publication, billing or deployment. Use a separate repository and Supabase project; never mix the Main and Logic gateways.
- See [customization deployment](docs/V7_CUSTOMIZATION_DEPLOYMENT.md), [operator guide](docs/V7_CUSTOMIZATION_USER_GUIDE.md), [teacher login](docs/V7_TEACHER_LOGIN.md), [quick publish](docs/V7_EASY_PUBLISH.md). Exact local verification results are recorded below.

### Exact customization verification (local fictional data only)

- Strict TypeScript/Vite and portable blank production build passed; original Logic Edition branding and native gateway retained. Packaged main JS `index-C7doyfAT.js` includes the teacher ID and guided publish features, and no real project/worker URL or fixture API URL.
- 31 frontend test files: 183 passed, one existing optional PDF fixture skipped. Native TypeScript engine/validator 16 passed; mocked native Edge gateway including an actual native solve 19 assertions passed; staging guard tests 12 passed. Existing native scheduler-proxy/index.ts, logic-engine.ts, logic-validation.ts remain byte-identical to the old Logic archive.
- All 25 SQL migrations and 17 database suites passed locally (79 standard and 84 hosted-style migration assertions); draft editing 20, durable jobs 19, push/board 24, master sharing/invite 8, automation 6, V7 rules 10, exams 9, staff 10, backup/history 13, staged correlation 3, managed login 3 groups, master archive 3 groups, branding 7, guided publication 10, push-policy 4, native durable generation fixture 10.
- Actual Chromium: blank production setup 3/3; fictional authenticated workspace and generation/apply/review/publish 4/4; existing responsive planner/master/dashboard/reports/scheduler 1440/390/360px passed. New master add/edit/archive/restore, managed teacher ID sign-in/role, scoped branding and ticking clock, and mobile guided publish/approval handoff passed. Nested Pages fallback, public routes, scoped assets and auth redirects passed. Additional existing browser regressions all passed: push 4/4, reception board/teacher public links 2/2, priority Studio selection/atomic edits/undo-redo, examinations, and V6 mobile adjustment/source evidence review.
- All tests use fictional data. Real hosted Logic Auth/Edge CPU limits, role acceptance, real device push and recovery drills remain to be verified in a new separate project. No live Logic Edition deployment or actual timetable generation was performed.

**Next step:** create an independent Supabase staging project, apply migrations 001–034 in included order, deploy the native scheduler-proxy and new teacher-access Edge functions, and use a separate HTTPS frontend/repository. Verify a fictional combined two-branch week and managed teacher credential lifecycle before real data. Follow [deployment checklist](docs/V7_CUSTOMIZATION_DEPLOYMENT.md).
