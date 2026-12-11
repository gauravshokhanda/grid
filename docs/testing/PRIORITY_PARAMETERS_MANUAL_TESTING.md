# PRIORITY PARAMETERS — Manual Testing Guide

All unexecuted steps begin as **Pending**. Set a result only after executing the case and record evidence in the workbook.

## Local URLs

- Web: http://localhost:3000
- API base: http://127.0.0.1:5000/api/v1
- Admin Users: http://localhost:3000/admin/users
- Priority Parameters: http://localhost:3000/admin/priority-parameters
- Masters: http://localhost:3000/admin/masters
- Offices / Reporting Timings: http://localhost:3000/admin/offices
- System Activity: http://localhost:3000/admin/system-activity
- Settings: http://localhost:3000/admin/settings
- Trash: http://localhost:3000/trash

## Test roles and data

Use the local synthetic Admin configured in private backend/.env and synthetic Manager/Member accounts from ignored .tmp/dashboard-test-accounts.json. Do not copy credentials into this guide or a tracked file. Run only against the local grid_v2 database. The fixture seed is node docs/testing/seed-dashboard-test-data.cjs; inspect its effects before running because it refreshes named synthetic fixture rows. Never reset the DB or permanently delete existing data. For permanent-delete cases, create unique disposable @example.test records and verify IDs before deletion.

## Permission rules

Admin configuration APIs must deny Manager and Member. Undefined custom-role permissions deny access. Contract six-level labels are not defined in supplied references; keep role-level tests Blocked until written definitions are available. Retail margin is Admin-only.

## Current case inventory

- **ADM-FN-07 — Current and historical price basis** (Pending): List history; query current; compare date-boundary records and a lead calculation. Expected: Effective price is selected consistently with the approved date rule; decimals remain exact.
- **ADM-FN-08 — Scoring rubric configuration** (Pending): Create/edit rubric; recalculate affected leads; compare saved calculations. Expected: Only approved formula is applied and all affected leads reflect the documented behavior.
- **ADM-FN-09 — Follow-up cadence configuration** (Pending): Edit cadence; create/stage-change a synthetic lead; inspect follow-up/task schedule. Expected: Configured cadence is consumed without duplicate tasks; existing pending follow-ups follow confirmed policy.
- **ADM-FN-10 — Retail pricing and margin confidentiality** (Pending): Read/write price config and request lead, Dashboard, Today, audit and export surfaces by role. Expected: Margin is returned only to Admin across all responses and files.
- **ADM-FN-11 — TEaaS scoring parameters** (Pending): Update an approved parameter; calculate a synthetic TEaaS lead; compare details/grid/Dashboard. Expected: The same confirmed scoring engine is used throughout.
- **ADM-API-08 — Price-basis read/write authorization** (Pass): Read history/current as each role; attempt a price-basis write as Manager and Member. Expected: Admin reads succeed; Manager and Member reads and writes return 403.
- **ADM-CALC-01 — Boundary and Decimal precision** (Pending): Run calculation for just below/at/above thresholds. Expected: Priority and decimal amounts match approved expected values.
- **ADM-CALC-02 — Effective-dated price selection** (Pending): Calculate a lead at each boundary instant. Expected: Exactly one applicable price row is selected; no overlap ambiguity.
- **ADM-CALC-03 — Cadence and duplicate prevention** (Pending): Change stage; repeat operation; inspect pending and completed follow-ups. Expected: One pending next action exists; history remains; no duplicate tasks/reminders.
- **ADM-CALC-04 — Admin-only margin accuracy** (Pending): Compare Retail calculation API and stored LeadCalculation. Expected: Exact approved formula; margin hidden for other roles.
- **ADM-CALC-05 — TEaaS rubric validation** (Pending): Calculate rows and compare grid/detail/Dashboard. Expected: All surfaces share the same saved calculation.
- **ADM-INT-05 — Lead recalculation and Dashboard consistency** (Pending): Save parameter; read lead calculations and Dashboard totals. Expected: Updated values match the authoritative calculation engine and scope.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.