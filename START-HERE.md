# Start here — ChronoPlan V7.0 Ultra: Logic Edition (Supabase-native TypeScript)

Runs directly in the bundled Supabase Edge Function. No external scheduler, Python integration or always-on PC required.

This is the independent Logic Edition customization update, not the live Main Edition website. This ZIP was not pushed, published, or connected to your production database. Use a separate repository and Supabase project. Do not overwrite another edition.

## Quick setup

1. Extract into a new folder. Read [V7 deployment guide](docs/V7_DEPLOYMENT.md) and [new feature and user guide](docs/V7_FEATURES.md).
2. Create a new dedicated Supabase test project. Apply all 25 included migrations in ascending order, once, using the SQL editor or a reviewed CLI workflow. For an existing V6 schema, apply only the eight new numbered V7 migrations (026–034, where files exist) after verifying recorded prior migrations; test on a copy first. For existing V7 Logic with 031 already applied, add only 032, 033 and 034.
3. Deploy this edition’s native TypeScript scheduler-proxy and the new teacher-access Edge Function to your separate Supabase project. Do not mix the Logic and Main gateways in one live project. Configure optional push and cron only if you choose.
4. Copy `apps/web/.env.example` to `apps/web/.env.local` and supply your own public project URL/anon or publishable key. Never place server secrets in Vite.
5. Install Node 22+ and run:
   ```
   npm --prefix apps/web ci
   npm --prefix apps/web run dev
   ```
6. Sign in, create an independent fictional organisation and verify multi-stage generation, exams, staff, master archive/restore, branding, teacher ID login, guided review/publish, backups and public sharing before migrating real records.

The portable build deliberately has no project keys. Rebuild with your own public variables for actual hosting. Included source, migrations, tests and verification logs support rehosting. No real teacher/student records, tokens or private credentials are included.

See [customization deployment checklist](docs/V7_CUSTOMIZATION_DEPLOYMENT.md), [customization user guide](docs/V7_CUSTOMIZATION_USER_GUIDE.md), [test results](docs/V7_TEST_RESULTS.md), [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md), [V7 features](docs/V7_FEATURES.md) and the module guides before deploying.
