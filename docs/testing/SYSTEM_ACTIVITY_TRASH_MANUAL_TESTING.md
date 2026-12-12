# SYSTEM ACTIVITY TRASH — Manual Testing Guide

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

- **ADM-UI-04 — Activity feed loading, filters and pagination** (Pending): Open /admin/system-activity; filter by text, action, type, IST date; page next/previous. Expected: Filtered events and pagination are correct; empty/loading/error states are understandable.
- **ADM-UI-06 — Trash destination** (Pending): Open /trash directly and through navigation. Expected: Deleted records can be inspected and only Admin sees permanent-delete action.
- **ADM-FN-16 — Filter and safe audit details** (Pass): Search and filter; inspect event details. Expected: Events are read-only, paginated and credential fields display [REDACTED].
- **ADM-FN-17 — Restore owned task and preserve active listing** (Pass): Soft-delete; inspect scoped Trash; restore as owner; confirm it returns to the active task list. Expected: Only its owner can restore it; task data remains available after restoration.
- **ADM-FN-18 — Admin permanent deletion** (Pass for synthetic Task): Permanently delete; verify dependency summary and retained audit evidence. Expected: Only Admin can permanently remove the synthetic row; counts are recorded. Lead dependency/media checks remain Pending.
- **ADM-API-04 — Admin-only audit listing** (Pass): Request feed by all three roles and attempt page/date tampering. Expected: Admin receives bounded result; Manager and Member receive 403.
- **ADM-API-05 — Reject invalid/reversed IST dates** (Pass): Call endpoint with from=2026-02-30 and from later than to. Expected: 400 validation response; database query is not executed.
- **ADM-API-07 — Owner-only restore and foreign restore denial** (Pass): Try a foreign restore; then restore the task as its owner. Expected: Foreign restore returns 404; the owner restore succeeds and the task returns to the active list.
- **ADM-API-09 — Admin permanent deletion of synthetic Task** (Pass): Permanently delete the test task through Admin Trash; query MySQL for the exact task ID and audit event. Expected: The selected synthetic task is removed and an Admin deletion audit event with matching dependency counts remains.
- **ADM-DB-03 — Pagination and IST filtering query** (Pending): Query filtered feed and compare to SELECT count/date boundaries. Expected: Rows match half-open IST window and stable ordering.
- **ADM-DB-04 — Soft delete and restore integrity** (Pending): Compare rows and foreign keys before/after each operation. Expected: No hard deletion on restore; dependent history remains intact.
- **ADM-PERM-04 — Record scope and delete authority** (Pending): Try list, restore and permanent delete with manipulated IDs. Expected: Restore follows confirmed record scope; only Admin may permanently delete.
- **ADM-INT-06 — Mutations appear in System Activity** (Pending): Perform each operation; filter feed by actor/action/record. Expected: Each successful mutation has one safe audit event.

- **Custom role Trash API** (Pass): Grant TRASH View/Restore independently; list/restore own synthetic entry, deny restore without Restore, and return 404 for another user's entry. Executed in the 62/62 dynamic-role API checks.
- **Task mutation audit and Trash filters** (Pass): Task create/edit/status/assignment/comment/reminder and Trash deletion filters/dependency summary were verified with synthetic API records in the 72/72 Admin suite. Attachment and Lead dependency scenarios remain Pending.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.
