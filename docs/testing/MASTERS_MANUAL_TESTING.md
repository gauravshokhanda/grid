# MASTERS — Manual Testing Guide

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

- **ADM-UI-02 — Plant, equipment, fuels and mapping tabs** (Pending): Open /admin/masters; visit each tab; search; open create/edit forms. Expected: Each category loads records and presents only supported actions.
- **ADM-FN-12 — Inactive masters remain readable historically** (Pending): Deactivate the master; open historical lead and new-lead form. Expected: Historical label remains visible while inactive value is omitted from new selections.
- **ADM-FN-13 — TEaaS industry-equipment mapping** (Pending): Create, list, deactivate/remove mapping; inspect TEaaS form choices. Expected: Mapping is unique, auditable and feeds the correct form choices.
- **ADM-API-10 — Admin-only Master list authorization** (Pass): Request the Master list as Admin, Manager and Member. Expected: Admin receives the list; Manager and Member receive 403.
- **ADM-INT-01 — Industrial lead form dropdowns** (Pending): Edit master; reload Industrial new/edit lead forms. Expected: New selections use active mappings; existing labels remain intact.
- **ADM-INT-02 — TEaaS industry equipment dropdown** (Pending): Change mapping and reload TEaaS lead form. Expected: Only mapped active equipment is selectable.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.