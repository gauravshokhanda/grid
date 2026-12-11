# OFFICES SETTINGS — Manual Testing Guide

All unexecuted steps begin as **Pending**. Set a result only after executing the case and record evidence in the workbook.

## Local URLs

- Web: http://localhost:3000
- API base: http://127.0.0.1:5000/api/v1
- Admin Users: http://localhost:3000/admin/users
- Priority Parameters: http://localhost:3000/admin/priority-parameters
- Masters: http://localhost:3000/admin/masters
- Offices / Reporting Timings: http://localhost:3000/admin/offices
- Reporting Timings route: http://localhost:3000/admin/reporting-timings (opens the timetable section)
- Today: http://localhost:3000/today
- System Activity: http://localhost:3000/admin/system-activity
- Settings: http://localhost:3000/admin/settings
- Trash: http://localhost:3000/trash

## Test roles and data

Use the local synthetic Admin configured in private backend/.env and synthetic Manager/Member accounts from ignored .tmp/dashboard-test-accounts.json. Do not copy credentials into this guide or a tracked file. Run only against the local grid_v2 database. The fixture seed is node docs/testing/seed-dashboard-test-data.cjs; inspect its effects before running because it refreshes named synthetic fixture rows. Never reset the DB or permanently delete existing data. For permanent-delete cases, create unique disposable @example.test records and verify IDs before deletion.

## Permission rules

Admin configuration APIs must deny Manager and Member. Undefined custom-role permissions deny access. Contract six-level labels are not defined in supplied references; keep role-level tests Blocked until written definitions are available. Retail margin is Admin-only.

## Current case inventory

- **ADM-UI-03 — Office management uses contractual radius** (Pending): Open /admin/offices; inspect create/edit radius display; save office fields. Expected: UI displays fixed 200 m and does not offer a radius override.
- **ADM-UI-05 — General Settings destination** (Pending): Open /admin/settings directly and via sidebar. Expected: Only confirmed settings are shown; no fabricated settings or secret values.
- **ADM-FN-14 — Office coordinates and activation** (Pending): Create/edit office; toggle active; inspect user options and attendance eligibility. Expected: Valid coordinates persist; inactive office cannot be newly assigned or used for check-in.
- **ADM-FN-15 — Per-Member timetable and timezone** (Pending): Save timing; verify persisted row and attendance late calculation. Expected: Saved schedule affects only documented attendance calculations; no penalty/overtime is inferred.
- **ADM-API-06 — Reject radius override** (Pending): Submit payload containing checkInRadiusMeters other than 200. Expected: 400 or ignored by whitelist; persisted office remains 200 m.
- **ADM-API-11 — Admin-only Office configuration authorization** (Pass): Request Office settings as Admin, Manager and Member. Expected: Admin receives Office data; Manager and Member receive 403.
- **ADM-DB-01 — Radius migration applied** (Pass): Inspect Prisma migrate status and group Office records by checkInRadiusMeters. Expected: All existing office configuration and new Office default are 200 m.
- **ADM-INT-03 — Attendance geofence integration** (Pending): Check in at just-inside and just-outside coordinates; inspect attendance. Expected: Inside accepted; outside rejected; 200 m is used.
- **ADM-INT-04 — Attendance, Today and Field Activity** (Pending): Change schedule; verify same-day attendance and Today results. Expected: Only confirmed saved schedule behavior changes; no inferred penalty or overtime.

## Office and schedule walkthrough

1. Sign in as the synthetic Admin. Open Settings, then Offices. Create a uniquely named synthetic office with an address and both coordinates. Confirm the displayed check-in radius is 200 m. Search by name and address; edit the address; reload and confirm persistence.
2. Assign a synthetic Member to that office. Confirm the Member's assignment in Admin Users. Deactivate the office and verify it cannot be newly assigned. Restore the Member's previous office and leave the synthetic office inactive. Do not alter real staff assignments.
3. Set a synthetic staff member's office check-in time, report due time, start/end time, grace minutes and working days. Save, reload, reselect the person and confirm every value. Open Today and Working Session as that person and compare the saved schedule. Restore prior schedule values after testing.
4. For an assigned office at known coordinates, check in at a location just inside 200 m and one just outside. Use separate synthetic dates/accounts or inspect the expected conflict for a repeated same-day check-in. At exactly the saved office time plus grace, status must be Present; one minute after, Late on a configured workday. On a non-working day, check-in remains available and is not marked Late. Confirm the API-reported distance and stored attendance. Run this only with a synthetic Member; browser GPS accuracy may require an API harness.
5. Sign in as Manager and Member and request Office and Reporting Schedule Admin routes. Both must return 403. Check that neither role can save Office or schedule changes. Inspect System Activity for Admin office, assignment and schedule changes without credentials or private tokens.
6. Open Settings on desktop and narrow viewport. Navigate to both confirmed setting areas. Compare spacing and interactions to the V101 Web reference. Record browser console and network results. General Settings has no additional confirmed editable keys in the supplied sources; keep those cases Pending until the client defines them.

The API runner `node docs/testing/run-offices-settings-api-checks.cjs` uses only local `grid_v2` and synthetic accounts. It creates a uniquely named office and leaves it inactive; it restores the synthetic Member's prior office assignment and prior timetable when one existed. Its evidence is stored in ignored `.tmp/offices-settings-api-evidence.json`. The CSV and XLSX distinguish executed API assertions from manual cases.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.
