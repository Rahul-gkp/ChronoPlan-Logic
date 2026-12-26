> **V6 reference:** for V7 use V7_DEPLOYMENT.md, V7_FEATURES.md and V7_TEST_RESULTS.md. This material describes the prior release; do not reuse live credentials or treat historical verification as V7 evidence.

# Logic Edition deployment: GitHub Pages + Supabase only

This is a separate source archive. No GitHub code push, live migration or hosted deployment was performed while creating it. Use a new project to avoid changing an existing timetable installation. A Supabase Edge Function runs the timetable search inside Supabase; no other compute account, local machine or scheduling service is needed.

## 1. Prerequisites

Install Node.js 22 or newer, Git, and the Supabase CLI if deploying via command line. Check the [CLI installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started). Confirm the current [Supabase quotas](https://supabase.com/docs/guides/platform/going-into-prod), [Edge Function limits](https://supabase.com/docs/guides/functions/limits) and [GitHub Pages terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features). Free allowances can change; GitHub Pages is for eligible noncommercial use/testing and must not be used to host a commercial SaaS. For commercial use, choose a permitted static hosting provider instead; the backend stays Supabase only.

## 2. Set up the database

In the Supabase dashboard create a new dedicated ChronoPlan Logic project. In SQL Editor open and execute the following actual files **in this order, once each**. Verify success between files. Stop if a migration fails.

```
001_core.sql
002_scheduling.sql
003_generation.sql
004_harden_workflow.sql
005_public_snapshots.sql
006_requirements_import.sql
010_notifications.sql
011_teacher_access.sql
012_academic_calendar.sql
013_calendar_validation.sql
014_guardrails.sql
015_hosted_acl.sql
020_draft_editing_templates.sql
021_scheduler_jobs.sql
022_push_board_teacher_directory.sql
023_master_share_teacher_invites.sql
025_scheduling_automation.sql
```

All are in `supabase/migrations/`. These are the original V6 schema migrations, with no new destructive schema changes. The native engine reuses existing job/lease/result RPCs. If a V6 database is already populated, do not rerun migrations or repoint the existing site's functions. A parallel test project is safest. Export authorized data and test migration/restore separately before any switch. No real Momentum data is included.

In Authentication, enable email/password and keep email confirmation enabled. Set the Site URL and permitted redirect URLs for your new frontend and development localhost. For real staff invitations use properly configured SMTP as appropriate. Never expose a service-role key.

## 3. Deploy functions

From the extracted project root, sign in to the CLI and target only the new project:

```powershell
supabase login
supabase init
supabase link --project-ref YOUR_NEW_PROJECT_REF
supabase functions deploy scheduler-proxy --project-ref YOUR_NEW_PROJECT_REF --no-verify-jwt
supabase functions deploy push-config --project-ref YOUR_NEW_PROJECT_REF --no-verify-jwt
supabase functions deploy push-dispatch --project-ref YOUR_NEW_PROJECT_REF --no-verify-jwt
```

If already initialized, skip `supabase init`. If command options change, check `supabase functions deploy --help`. Do not run `db reset` against a remote database. The JWT setting here permits each function to authenticate via its explicit application checks (real caller JWT and scoped editor/member permission, or independent cron token), not unauthenticated use. The built-in server-only Supabase URL, anon and service-role environment variables are supplied by the Edge runtime. No worker URL, internal scheduler token, or external host secret is needed. The function directory contains the native engine and validator and must be deployed together.

Optional:`push-config` and `push-dispatch` are for browser notification configuration/dispatch, not the timetable solver. Follow [push guide](PUSH_BOARD_TEACHER_LINKS.md) to enable with VAPID and consent; leave disabled until ready. For review-only approved-leave and scheduled-week proposals configure [Supabase Cron automation](SCHEDULING_AUTOMATION.md) and its own independent secret. Manual generation works without cron.

## 4. Run on Windows or any development PC

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
notepad apps/web/.env.local
npm --prefix apps/web ci
npm --prefix apps/web run dev
```

Use the new project's URL and public publishable key (legacy anon key also works). Set both variables:

```dotenv
VITE_SUPABASE_URL=https://YOUR_NEW_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Open the printed local URL. Sign up, confirm email, sign in and create an empty test organisation. Add a teacher, branch, eligible subject and batch, a classroom if required, matching slot and lecture requirement. Settings → Scheduler connection → Check connection must say the native engine is ready. Generate, review result, validate and apply to an editable draft. Never add private environment variables to Vite or the repository.

## 5. Host the frontend on GitHub Pages

For an eligible personal/test installation, create a **separate** GitHub repository, for example `ChronoPlan-Logic`. Extracted files should be at its root (not the enclosing ZIP folder). The existing source repository is not modified.

1. Upload the source through GitHub or locally initialize Git and push to the new repository yourself. Exclude `.env.local`, private keys, `node_modules`, build cache and any real timetable records.
2. Settings → Secrets and variables → Actions → Variables: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with your new project's public values.
3. Settings → Pages → Source: GitHub Actions. In Actions run **Deploy ChronoPlan frontend to GitHub Pages**.
4. The supplied Pages workflow detects the project base path, builds React and deploys the static output. The website URL normally looks like `https://YOUR_USERNAME.github.io/ChronoPlan-Logic/`.
5. Update Supabase Auth Site URL/redirect allowlist with this exact HTTPS site, and confirm signup/login and deep links in a fresh browser. Avoid allowing arbitrary domains.
6. Open **Scheduler connection** → **Check connection** in the signed-in workspace; check native readiness, generate a test week, apply, approve, publish a fictional batch link, and open it in a private browser. Verify private drafts and teacher contacts are not exposed.

GitHub hosts the frontend only; the Edge Function executes the scheduling work in Supabase and PostgreSQL holds the durable job result. If a Pages deployment fails, review Actions logs, verify the two public variables and the correct base path; see [GitHub Pages guide](GITHUB_PAGES.md). For a commercial public app use a hosting service permitted for SaaS (e.g. an appropriate static deployment); no separate solver host is needed.

## 6. Verify before relying on the system

Run local tests in [TEST_RESULTS.md](TEST_RESULTS.md) and the guarded live staging smoke in [STAGING_SMOKE.md](STAGING_SMOKE.md). Test at least one fictional two-branch, combined-batch week and confirm eligibility, workload, leave, room capacity, branch travel, time-slot and exam constraints, stale revisions, draft/publication separation, tenant isolation, and teacher/student routes. Ensure the selected result has appropriate coverage and no hard conflicts. Test actual devices for PWA/notifications.

The native engine uses a bounded search under Edge Function CPU limits. On larger weeks it can return a valid partial result (with unmet targets) or a timeout; it does not promise global optimum or exhaustive infeasibility. Narrow the selected scope, review master data and generate remaining requirements again. Do not publish incomplete timetables without manager review. The database remains authoritative and validates changes transactionally.

## 7. Maintenance and costs

- Backup Supabase regularly; test restore to an isolated project. Do not use destructive migrations or reset on real users.
- Monitor Edge errors, CPU termination, function calls, database usage and auth email limits. Plan limits can change and free tiers are not guaranteed production capacity.
- Build/test each change; deploy Edge code to staging and then frontend only after verification. Record commit, migrations, function versions and results.
- To roll back, restore the tested previous Logic function and frontend build together. Do not roll back schema destructively. Switching between the original external-worker edition and this edition requires an intentional, separately tested migration/release process; keep original installation intact.
- No extra scheduling service bill is required; Supabase quotas and any static-host/domain/email costs still apply.
