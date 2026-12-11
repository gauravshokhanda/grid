# Dashboard manual testing guide

Updated 2026-12-11 (Asia/Kolkata). This guide matches the Phase 1 Dashboard and preserves the distinction between checks already executed and browser/manual checks still pending.

## Local access

- Sign in: http://localhost:3000/login
- Web: http://localhost:3000/dashboard
- API base: http://localhost:5000/api/v1
- API docs: http://localhost:5000/api/docs
- Synthetic account directory: `.tmp/dashboard-test-accounts.json` (created by the local fixture script; contains only .test development users).
- Fixture command from repository root: `node docs/testing/seed-dashboard-test-data.cjs`. It uses the configured local Admin seed account, creates deterministic synthetic users through the Admin API, creates leads/tasks through supported APIs, and writes only marked fixture attendance/calculation/session rows through Prisma. It does not reset or delete data.

## Controlled data expectations

Eight synthetic leads are provisioned: four Industrial, two Retail and two TEaaS. Target stages: Industrial New=1, Proposal Sent=1, Won=1, Lost=1; Retail New=1, Won=1; TEaaS New=1, Negotiation=1. Open pipeline therefore has 2 Industrial, 1 Retail and 2 TEaaS leads. Expected current values from fixture calculations: Industrial fuel 150.3333 kg/month; Industrial saving 1800.1357/year; TEaaS load 3.7500 Gcal/month; TEaaS saving 30.3750/month; combined annualized saving 2164.6357/year. Admin-only current open Retail margin is 321.4567/month; Won Retail margin 888.0000 is excluded.

Four synthetic tasks are provisioned: two Open (one shared by Member A and B), one In Progress and one Completed. The entity total is four; status counts are OPEN=2, IN_PROGRESS=1, COMPLETED=1. Two active tasks are overdue. Three Members have a Present attendance record and one fixture visit each. Follow-up counts are derived live from the seeded cadence and listed in the generated fixture JSON.

## Role test matrix

1. Sign in as Admin, Manager A, Manager B, Member A, Member B and Member C using the local-only credentials file. Do not copy these credentials into tracked docs or use them outside localhost.
2. Request `GET /dashboard/summary?range=today` and `GET /dashboard/operations` for each account. Expect scope ORGANIZATION for Admin, TEAM for Managers and OWN for Members.
3. Compare Manager A data with Members A/B; Manager B with Member C. Attempt foreign ownerId and assigneeId filters in lead/task/follow-up drilldowns, then request direct foreign lead/task IDs. Verify the server preserves scope, returns no records, or responds 404.
4. Search all JSON responses and CSV exports for `retailMarginAmount`, `marginPerMonth` and `pipelineMarginPerMonth`. Those fields must be absent for Manager and Member; Admin sees only current open Retail margin.
5. Compare counts and exact decimals above with fixture JSON and local MySQL rows. Check selected date windows against createdAt, changedAt, dueAt, completedAt, workDate and checkInAt with IST calendar boundaries.

## Browser manual cases

Use the workbook/CSV rows D-UI-001 through D-UI-010. Cover page render and sidebar, KPI/pipeline values, all presets and custom date validation, team table by role, lead/task drilldowns, CSV, desktop/tablet/mobile widths, loading/empty/error states, and browser console/network requests. The available browser automation host reported unavailable during this verification, so these remain Pending.

## Results recorded so far

- PASS: unauthenticated Dashboard summary request returned HTTP 401.
- PASS: 73 authenticated API assertions passed across Admin, Manager A/B and Member A/C. These include summary/operations, exact scoped totals, direct lead/task detail and metadata IDs, lead/task/follow-up filter tampering, Retail margin privacy, and custom-date validation. An additional 11 read-only database cross-checks passed.
- PASS: Authenticated Admin, Manager and Member task-list requests returned HTTP 200 after correcting the invalid Lead.type selection. The regression case records the fix.
- PENDING: 15 of the 41 workbook cases remain unexecuted. Browser rendering/interactions, responsive layouts, CSV download, console and Network inspection were not run because the browser automation host was unavailable. Member B was included in Manager A team scope but not separately authenticated in this pass.

## Status discipline

Keep unexecuted cases Pending. Use Blocked only where an observed external condition prevents execution; use Fail only after an executed result contradicts expected behavior. Do not call the Dashboard fully complete until applicable authenticated and browser checks pass.
