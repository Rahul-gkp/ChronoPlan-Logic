# Customization deployment checklist (Logic Edition)

This independent downloadable update is based on the original V7 Logic Edition with shared customization features from reviewed Main source. It preserves Logic Edition’s bundled Supabase-native TypeScript scheduler, student links without login, publishing snapshots and existing data. Do not overwrite another edition or reset its database. The upgrade requires no new paid service.

1. Back up the current academic data and source before release; do not publish or test against real teacher records.
2. Apply only the new additive migration files in `supabase/migrations/` (032 onward) to a staging copy first, in order. Never re-run, truncate, or replace the existing migration history. Review exact migration names and the SQL test results in PROJECT_PROGRESS.md.
3. Deploy the new `teacher-access` Edge Function to your separate Logic Edition project. Supabase provides service credentials to the Edge runtime; never place a service-role or secret key in `VITE_` environment variables or a public repo. The function authenticates the signed-in caller and requires tenant ownership before provisioning credentials. Do not put actual credentials in the code or archive.
4. Keep the Logic Edition `scheduler-proxy` native TypeScript gateway in your separate Supabase project. A fresh Logic project must deploy that bundled gateway; never overwrite the Main gateway on its production project. No Python, Railway, or external worker is required. Existing push settings and cron are unchanged.
5. Build the React frontend with the project's existing Vite publishable/anon key and URL. Run unit, database and isolated browser suites; verify owner/manager/teacher and guest access, including failed and stale publish attempts. Use a distinct fictional staging organisation and never publish real data for testing.
6. After owner approval, deploy the tested frontend to a separate eligible static host/repository for Logic Edition. Verify deployed commit, static assets and live app against the intended project. Test teacher provisioning only with a fictional teacher and owner-approved test account. Keep the prior frontend deployment available as a fallback; do not reverse additive schema migrations blindly.

Students continue using public published schedule links. No student account is introduced.
