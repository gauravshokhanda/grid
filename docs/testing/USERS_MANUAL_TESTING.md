# USERS — Manual Testing Guide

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

- **ADM-UI-01 — Users listing and status filter** (Pending): Open /admin/users; filter by name and status; clear filters. Expected: Rows and count reflect the selected filters.
- **ADM-FN-01 — Create Member and hash password** (Pass): Create a Member; inspect returned JSON and sign in with the supplied synthetic password. Expected: Password is bcrypt-hashed; response has no passwordHash; audit event exists.
- **ADM-FN-02 — Edit profile and assignments** (Pending): Edit display name, phone, office, manager and role; reload. Expected: Saved values persist and are reflected in listing.
- **ADM-FN-03 — Duplicate email or phone rejected** (Pending): Create or update with a duplicate value. Expected: Conflict response; no duplicate record is written.
- **ADM-FN-04 — Deactivate and reactivate account** (Pending): Deactivate; attempt fresh protected login; reactivate and log in. Expected: Inactive account cannot establish a protected session; status changes are audited.
- **ADM-FN-05 — Protect last active Admin** (Pass): Attempt to deactivate or demote the only active Admin. Expected: Request is rejected and an active Admin remains.
- **ADM-FN-06 — Reject reporting hierarchy cycle** (Pending): Save the cyclic reporting assignment. Expected: Validation rejects the cycle; existing reporting line remains unchanged.
- **ADM-API-01 — Admin user listing** (Pass): Call the endpoint; inspect response fields. Expected: 200 response; password hashes and secrets are absent.
- **ADM-API-02 — Non-Admin user administration denial** (Pass): Call endpoints and try an unrelated target ID. Expected: 403; no state change.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.