# GitHub V9 release branch

This branch contains the reviewed V9 source, not the bundled portable build. Live V8 remains unchanged. Run `npm --prefix apps/web ci` and `npm --prefix apps/web run build` before launching the standalone test lab from this checkout. V9 test evidence below reflects the local release package; production migration/deployment was not performed.

---

# V9.0 Academic Autopilot

This source checkpoint extends the verified V8 edition. Start with [V9 guide](docs/V9_ACADEMIC_AUTOPILOT.md), the isolated test lab, and [V9 verification](V9-VERIFICATION.md). No V9 production deployment is included.

---

# ChronoPlan V8.0 Ultra — Logic Edition (Supabase-native TypeScript)

**Smart Auto Scheduler V8 is live:** [Open Logic Edition](https://rahul-gkp.github.io/ChronoPlan-Logic/). Verified deployment uses reviewed migrations 036–039 and the existing shared database. [V8 operator guide](docs/V8_SMART_SCHEDULER.md) and [deployment checkpoint](PROJECT_PROGRESS.md) explain the next-week generator, branch/building rooms and optional review-only automation. No live Cron was enabled.

Independent timetable and academic scheduling for Indian coaching institutes and schools. Runs directly in the bundled Supabase Edge Function. No external scheduler, Python integration or always-on PC required.

**Logic Edition.** Keeps shared customization features without a Python dependency. An independent project or the separate isolated gateway in a shared project can be used; V8 weekly automation requires the isolated gateway.

**[Open the live Logic Edition preview](https://rahul-gkp.github.io/ChronoPlan-Logic/).** It shares the existing compatible academic database with Main, using separate scheduler jobs. Edits and publications made in either edition affect the same records. See the live checkpoint in [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md).

**Begin with [START-HERE.md](START-HERE.md).** Both editions use the same Supabase schema, academic UI and public batch timetable workflow. Student access needs no student login.

- [Shared database option (Main and Logic coexistence)](docs/SHARED_DATABASE_DEPLOYMENT.md)
- [V8 Smart Auto Scheduler guide](docs/V8_SMART_SCHEDULER.md)
- [Optional weekly automation and deployment](docs/V8_WEEKLY_AUTOMATION.md)
- [V7 features and operator workflow](docs/V7_FEATURES.md)
- [Deployment and safe upgrade instructions](docs/V7_DEPLOYMENT.md)
- [Current tests / remaining checks](docs/V7_TEST_RESULTS.md)
- [Customization user guide](docs/V7_CUSTOMIZATION_USER_GUIDE.md), [safe upgrade checklist](docs/V7_CUSTOMIZATION_DEPLOYMENT.md), [teacher ID login](docs/V7_TEACHER_LOGIN.md), [guided publication](docs/V7_EASY_PUBLISH.md)
- [Development progress](PROJECT_PROGRESS.md)
- [Administrator guide](docs/ADMIN_GUIDE.md) and [teacher guide](docs/TEACHER_GUIDE.md)
- Focused docs for rules, examinations, staff requests, reports, backup/history and export designer.

No integrations with TeachPlan, GenWork or external AI models. The V8 deployment is live; the existing academic records and permissions were preserved. Review the current deployment checkpoint and test results before operating real schedules.
