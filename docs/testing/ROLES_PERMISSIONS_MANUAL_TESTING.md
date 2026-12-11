# ROLES PERMISSIONS — Manual Testing Guide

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

- **ADM-API-03 — Unknown permission defaults deny** (Pending): Request page API without an explicit permission. Expected: 403/denied; no privilege from a manipulated query or ID.
- **ADM-PERM-01 — Admin-only configuration endpoints** (Pending): Call each route as all three roles and open direct web URLs. Expected: Admin allowed where implemented; Manager/Member denied.
- **ADM-PERM-02 — Six access level meanings** (Blocked): Review the six definitions before creating a custom role. Expected: Matrix matches client definitions and each level is enforced at API and record query.
- **ADM-PERM-03 — Custom role cannot reveal margin** (Pending): Give custom role broad Retail page access; call APIs/export/drilldowns. Expected: Margin remains Admin-only at query and serialization boundaries.
- **ADM-PERM-05 — Admin setup stays web-only** (Pending): Inspect app navigation and try Admin setup route/API from mobile. Expected: No Admin setup screen is available in mobile; API still enforces Admin.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.