> **V6 reference:** for V7 use V7_DEPLOYMENT.md, V7_FEATURES.md and V7_TEST_RESULTS.md. This material describes the prior release; do not reuse live credentials or treat historical verification as V7 evidence.

# ChronoPlan V6.0 Ultra — What's new and how to use it

Logic Edition retains the V5.5 academic operations improvements and V6 intelligent scheduling. Existing organisation accounts, master data, timetables, manual editing, student links, teacher portal, reception board and reports stay in the same independent app. It is not integrated with TeachPlan or GenWork.

## Administrator workflows

| Feature | Where to use it |
|---|---|
| Share a complete weekly timetable | Settings → master timetable sharing. Enable only if organisation-wide publication is authorised. Copy the revocable link; guests can filter by branch and batch and print. Only approved, published, student-visible sessions are included. |
| Teacher onboarding | Members & roles → teacher invitations. Select the verified existing teacher and confirmed email, create a one-time invitation and share it privately. The teacher signs in with the invited email, then accepts the invite before opening their dashboard. Invitations expire after 72 hours; the existing manual UUID route remains available. |
| Visual source review | Import Centre → Compare source. Review the highlighted Excel worksheet cell or original PDF area, correct identifiers/date/times, verify and include the selected row. An uncertain extraction is not automatically verified; scanned PDFs may require manual entry. |
| Mobile timetable adjustment | Timetable Studio → day planner → Quick edit on an editable session. Propose a move or duration change, review the server validation, then commit. Existing locked/published protection and undo/redo remain. |
| Quick substitute | Academic operations → Review coverage or Replace teacher → Validate best match. Review and apply the replacement to the draft. The server checks overlap, eligibility, availability, room and travel constraints. |
| Compare solver alternatives | Timetable Studio → alternatives generation. Compare quality components and details side by side; choose a valid result and review before applying. |
| Next-week scheduling | Timetable Studio → Intelligent scheduling automation → enable weekly generation, select day and hour, Save schedule. Background dispatch must be configured by the platform administrator first. Existing weeks are not overwritten. |
| Leave repair | Academic operations → approve a teacher leave. Affected upcoming classes queue a review-only exact-slot repair proposal. In Timetable Studio, use Intelligent scheduling automation → Review proposal. A valid proposal can be applied to a draft; normal approval/publication is still required. |
| Scheduler health | Settings → Scheduler connection → Check connection. The TypeScript engine runs in Supabase; no external worker or PC is needed. |
| Web push | Open Notifications / device settings. After the platform administrator configures web push, each teacher can enable reminders for their own browser/device. Diagnostics show setup readiness; dismissing or denying permission never sends messages. |

## Initial Momentum check

Before generating a real timetable, verify teacher subject eligibility independently from teacher codes, teacher and batch assignments, branch travel, availability, flexible slots, classroom requirements, and weekly lecture targets. Review uncertain PDF extraction rows yourself. Do not invent teachers or merge duplicate names. Generate a test draft, inspect missing requirements and conflicts, and only then use the normal approval and publication workflow.

## Native scheduling

Generate, review, and apply previews using the bundled Supabase Edge Function. Search is bounded; inspect unmet targets and do not assume globally optimal coverage. No local launcher is required.

## Release and configuration checklist

- Review and apply only new non-destructive migrations to the dedicated ChronoPlan environment after a backup and staging checks.
- Deploy the bundled scheduler-proxy Edge Function with its native engine. Test authenticated durable job creation, validation and draft application in a separate fictional tenant.
- Configure automatic scheduling cron only after approval and with scoped credentials. Weekly generation is disabled by default. No proposal automatically modifies an approved publication.
- Configure VAPID/conditional cron only with approval; use an opted-in consenting device for real delivery testing. No actual reminders are sent by source code release alone.
- Build and deploy the reviewed frontend only after the backend compatibility checks pass. Test public master links with isolated published fixtures, revoke them after the test.
- Keep the previous deployed Git commit and database backup. Do not reset the database or roll back a migration destructively. If an application regression occurs, restore the known working frontend/Edge function versions after compatibility review.

Detailed guides: [Master sharing and teacher onboarding](MASTER_SHARE_TEACHER_ONBOARDING.md), [Push reminders and board](PUSH_BOARD_TEACHER_LINKS.md), [Deployment](DEPLOYMENT.md).
