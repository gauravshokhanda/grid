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

## Masters implementation test cases

`MASTERS_TESTING.xlsx` and `MASTERS_TESTING.csv` contain 19 detailed cases covering Plant Types, Equipment, Fuels, exact factor precision, activation history, both mapping types, duplicate/invalid relationships, Admin-only authorization, System Activity, Industrial and TEaaS dependent options, and browser states. Every not-yet-executed case remains **Pending**.

### Safe local API verification

From the repository root, run `node docs/testing/run-masters-api-checks.cjs`. It logs in with the local Admin and synthetic Manager/Member accounts from private development configuration, creates uniquely named test records, checks role denials and form lookup routes, and deactivates its created rows at the end. It does not delete records, reset the database, or use production credentials. The script can be run against the configured localhost API only; do not point `ADMIN_TEST_API_URL` at a remote host.

## Manual browser steps

1. Sign in with the local synthetic Admin and open `http://localhost:3000/admin/masters`.
2. Visit Plant Types, Equipment and Fuels; search records, edit a synthetic record, and deactivate/reactivate it. Confirm old leads still show their saved values.
3. Create a Plant ↔ Equipment mapping for active values. Search it, deactivate/reactivate it, then inspect System Activity at `http://localhost:3000/admin/system-activity`.
4. Create an Industry ↔ Equipment mapping for an existing Industry Type. Confirm duplicate links are rejected and the mapping can be deactivated/reactivated without removal.
5. Sign in as a synthetic Member, open `http://localhost:3000/leads/industrial/new`, select a plant and confirm only its active mapped equipment and active fuels appear. Repeat in `http://localhost:3000/leads/teaas/new` after choosing an Industry.
6. Repeat at a narrow viewport. Check page load, empty and error feedback, browser console, network requests, and table/form horizontal overflow.
7. Try the Admin page as Manager and Member; server-side access should be denied even if a route is entered directly.

Browser visual checks have not been executed in this environment; keep these steps Pending until a browser session is available.

## Executed API evidence — 2026-12-12

`node docs/testing/run-masters-api-checks.cjs` passed **50/50 assertions** against the local API. Admin access succeeded; Manager and Member list/write attempts were denied. Synthetic master and mapping create/edit/search, duplicate and invalid relationship responses, exact fuel Decimal value, Industrial and TEaaS lead equipment persistence/validation, existing TEaaS Boiler calculation behavior, and active/inactive option filtering passed. Synthetic leads were soft-deleted and synthetic master/mapping rows deactivated. These API results are recorded in the workbook. The browser-only steps above remain Pending.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.
