> **V6 reference:** for V7 use V7_DEPLOYMENT.md, V7_FEATURES.md and V7_TEST_RESULTS.md. This material describes the prior release; do not reuse live credentials or treat historical verification as V7 evidence.

# Logic Edition feature status

The separate V6 Logic Edition preserves the versioned React/Supabase application and replaces its external scheduling service. It is not a fresh implementation of every feature in the original 46-point commercial specification. See actual test evidence in TEST_RESULTS.md and the source checkpoint.

| Area | Retained / implemented | Boundaries |
|---|---|---|
| Architecture | Independent multi-tenant Supabase Auth/PostgreSQL/RLS; React Vite; native TypeScript scheduler in Supabase Edge; optional cron. | No external scheduling host or AI service. Commercial release and actual free-tier quotas not certified. |
| Roles | Owner, academic manager/operator edit access, linked teacher portal, scoped public projections, one-time teacher invites. | Advanced branch-specific authorization, SaaS billing and super-admin remaining. |
| Master data | Branches, teachers, aliases and verified eligibility, batches, subjects, courses, classrooms, hours, variable slots, workload, leave, requirements, travel, session types. | Some advanced fields/rules and recurring availability persistence limited. |
| Studio | Weekly matrix / daily / resource views, filters, combined batches, manual editing, touch controls, bulk editing, reviewed undo/redo, locks, draft recovery where previously implemented, conflict centre. | Very large virtualized grids, universal layout fidelity and more advanced shortcuts remain. |
| Generation | Native deterministic bounded search, fill, alternatives, reviewed repair, constraints, score, unmet requirement count, durable async jobs, cancel, revision guards. | No global optimisation guarantee, no exhaustive feasibility proof, no unbounded solve. Not automatic exam generation or arbitrary room splitting. |
| Approval and versioning | Review/approve/publish, immutable published snapshots, revocable batch/master links, clone/template functions, history. | Advanced partial/future publication and generalized version diff remain limited. |
| Operations | Leave, exact-slot review-only repair, substitutions, exam/session blocks, calendar, next-week opt-in automation. | Separate full examination/invigilation management, persistent substitution history and full workflow refinements remain. |
| Teacher/student | Teacher dashboard, weekly timetable, actual status, leave; student batch and master links; branch live academic board. | Optional push requires configuration and consent; no broad private offline cache guarantee. |
| Imports/exports | CSV/XLSX and PDF candidates with manual mapping/review, source evidence, editable XLSX, printable/PDF views. | Scanned OCR, binary XLS, arbitrary PDF perfect extraction and full rollback/history not guaranteed. |
| Reports/PWA | Current revision workload/requirements/room use, export, installable app shell and cached public snapshots. | Advanced longitudinal reports, full offline-private sync/review remain limited. |
| Security | Tenant roles, independent Postgres transaction validation, source revision/leases, safe public projection, service credentials stay server-side. | Dedicated hosted Logic Edition E2E, penetration/load tests, backups and recovery still required before production. |

Never treat a successful heuristic result as proof of optimum, and never apply a failed search. Review missing requirements; re-run remaining work in smaller scopes if the Edge time budget is reached.
