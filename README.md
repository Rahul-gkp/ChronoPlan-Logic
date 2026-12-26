# ChronoPlan V7.0 Ultra — Logic Edition (Supabase-native TypeScript)

Independent timetable and academic scheduling for Indian coaching institutes and schools. Runs directly in the bundled Supabase Edge Function. No external scheduler, Python integration or always-on PC required.

**Customization Update — Logic Edition.** Shared customization features from reviewed Main PR #10 have been ported without its Python scheduler dependency. Default deployment uses an independent project; a separate native-job endpoint also supports optional coexistence with Main using the existing database (see below).

**[Open the live Logic Edition preview](https://rahul-gkp.github.io/ChronoPlan-Logic/).** It shares the existing compatible academic database with Main, using separate scheduler jobs. Edits and publications made in either edition affect the same records. See the live checkpoint in [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md).

**Begin with [START-HERE.md](START-HERE.md).** Both editions use the same Supabase schema, academic UI and public batch timetable workflow. Student access needs no student login.

- [Shared database option (Main and Logic coexistence)](docs/SHARED_DATABASE_DEPLOYMENT.md)
- [V7 features and operator workflow](docs/V7_FEATURES.md)
- [Deployment and safe upgrade instructions](docs/V7_DEPLOYMENT.md)
- [Current tests / remaining checks](docs/V7_TEST_RESULTS.md)
- [Customization user guide](docs/V7_CUSTOMIZATION_USER_GUIDE.md), [safe upgrade checklist](docs/V7_CUSTOMIZATION_DEPLOYMENT.md), [teacher ID login](docs/V7_TEACHER_LOGIN.md), [guided publication](docs/V7_EASY_PUBLISH.md)
- [Development progress](PROJECT_PROGRESS.md)
- [Administrator guide](docs/ADMIN_GUIDE.md) and [teacher guide](docs/TEACHER_GUIDE.md)
- Focused docs for rules, examinations, staff requests, reports, backup/history and export designer.

No integrations with TeachPlan, GenWork or external AI models. Existing V6 live deployments are untouched. Review the current deployment checkpoint and test results before operating real schedules.
