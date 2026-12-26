# Deploy or rehost ChronoPlan V7 safely

This is an independent build. No hosted V7 is created automatically. Use a new dedicated Supabase test project first. Keep the existing V6 app, database, previous build artifacts and configuration untouched.

## 1. Database

Install base schema by executing each file in `supabase/migrations/` in sorted numeric order. There are 25 files:
```
001, 002, 003, 004, 005, 006,
010, 011, 012, 013, 014, 015,
020, 021, 022, 023, 025,
026, 028, 029, 030, 031, 032, 033, 034
```
The eight final files are V7 changes. They add actual rule preview/application, scoped staff/branch requests, owner backup and version snapshots, staged generation correlation and atomic week preparation, optional automatic snapshots, organisation branding, managed teacher login and atomic review/publish. No destructive migration of existing records is intended. Do not rerun prior SQL against existing production tables. Make a verified independent backup and restore to a separate project before applying the eight new migrations on a V6 database; for the original V7 Logic Edition already at 031, apply only 032–034. Understand that fresh project migration history and existing manually applied migration timestamps may differ; reconcile before any CLI db push. Never `db reset` a remote database.

Enable email/password auth with appropriate email confirmation and exact site URLs/redirects. Use a new fictional owner and teacher account for tests. Students **do not need accounts**.

## 2. Scheduler gateway

### Logic Edition: Supabase only

Install the Supabase CLI, run `supabase login`, `supabase init` if uninitialized, then from the extracted project:
```powershell
supabase link --project-ref YOUR_NEW_PROJECT_REF
supabase functions deploy scheduler-proxy --project-ref YOUR_NEW_PROJECT_REF --no-verify-jwt
supabase functions deploy teacher-access --project-ref YOUR_NEW_PROJECT_REF
supabase functions deploy push-config --project-ref YOUR_NEW_PROJECT_REF --no-verify-jwt
supabase functions deploy push-dispatch --project-ref YOUR_NEW_PROJECT_REF --no-verify-jwt
```
The bundled native TypeScript engine has bounded search under hosted CPU limits and uses same-project durable leases. No Railway, Python, external AI or scheduler URL/token. Functions explicitly authenticate user JWT, org scope or configured automation token; the deployment flag does not grant anonymous browser access to internal functions. Optional push is disabled until configured. For deployment details see the underlying [Logic deployment guide](DEPLOYMENT.md).

## 3. Frontend and GitHub hosting

Use a new folder, and new separate repository if you choose GitHub Pages for eligible noncommercial/test use. GitHub Pages is static and its terms restrict commercial SaaS hosting; choose a permitted static host for a commercial rollout. Review [GitHub Pages terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features).

Copy the frontend example to `apps/web/.env.local`. Enter only your own public values:
```
VITE_SUPABASE_URL=https://YOUR_NEW_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```
```
npm --prefix apps/web ci
npm --prefix apps/web run dev
npm --prefix apps/web run build
```
For GitHub Pages, set these two public values as repository Actions Variables. Enable Pages → GitHub Actions and run the included Pages workflow, which handles nested project paths and SPA public route refresh. Update exact Supabase Auth allowed URLs. The supplied portable build is not preconnected and cannot be made live by uploading it unchanged. Rebuild with actual public values.

## 4. Optional automation

- Existing weekly generation and leave queue: [Scheduling automation](SCHEDULING_AUTOMATION.md). This requires configured scheduler-proxy cron secret and Supabase Cron; no enabled weekly rule by default.
- V7 recurring academic backup: [Backup and history](V7_BACKUP_HISTORY.md). Project administrator configures a trusted Supabase Cron SQL tick (`select public.cp_v7_backup_tick();`), and owner opts in to daily/weekly snapshots. Retains three same-project logical copies; download private files and use appropriate disaster recovery backup outside the project.
- Device reminders and reception: [Push and board](PUSH_BOARD_TEACHER_LINKS.md). Only enable push after VAPID configuration and opted-in test device. Existing in-app notifications do not require external push providers.

## 5. Verify V7 before switching

Follow [V7 acceptance tests](V7_TEST_RESULTS.md) and the module guides. Verify a combined lecture, immutable exam lock, travel restriction, leave availability, multi-stage preview and single commit with stale revision denied. Use two organisations and a branch manager with only one branch; reject cross-tenant and cross-branch access. Publish a fictional timetable and verify a signed-out student batch QR and revision/revocation. Test actual PDF and Excel, scheduled backup, recovery as a new draft and device notifications on a separate test setup.

Keep the previous live V6 source/build, database backup, secrets and rollback instructions. Do not publish real data or apply changes to the live project until separately authorized. No new GitHub repository, live migration, billing change or hosted deployment was made during ZIP creation.
