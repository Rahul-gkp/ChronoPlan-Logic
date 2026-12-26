# Logic Edition implementation contract

`packages/shared-types/index.ts` defines the UI/solver interchange. Internal database tables use normalized snake_case columns. API boundary maps to camelCase, IDs UUIDs, date times explicitly zoned, default Asia/Kolkata. Dates/weekdays use ISO conventions. No inference of teacher eligibility. Required rooms and other constraints depend on explicit configuration.

The Supabase scheduler-proxy Edge Function verifies the caller's Auth JWT and editor permission, uses the existing organization-scoped durable job store with a service-only lease, and runs the bundled TypeScript engine. The engine returns an honestly labeled bounded preview, not a proof of mathematical optimality. A user never receives a privileged database key or lease token. Final application is independently validated in PostgreSQL using current master data and expected draft revision. Published snapshots stay immutable; preview results do not publish.
