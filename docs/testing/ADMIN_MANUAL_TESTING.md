# Admin — Manual Testing Guide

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
- **ADM-UI-02 — Plant, equipment, fuels and mapping tabs** (Pending): Open /admin/masters; visit each tab; search; open create/edit forms. Expected: Each category loads records and presents only supported actions.
- **ADM-UI-03 — Office management uses contractual radius** (Pending): Open /admin/offices; inspect create/edit radius display; save office fields. Expected: UI displays fixed 200 m and does not offer a radius override.
- **ADM-UI-04 — Activity feed loading, filters and pagination** (Pending): Open /admin/system-activity; filter by text, action, type, IST date; page next/previous. Expected: Filtered events and pagination are correct; empty/loading/error states are understandable.
- **ADM-UI-05 — General Settings destination** (Pending): Open /admin/settings directly and via sidebar. Expected: Only confirmed settings are shown; no fabricated settings or secret values.
- **ADM-UI-06 — Trash destination** (Pending): Open /trash directly and through navigation. Expected: Deleted records can be inspected and only Admin sees permanent-delete action.
- **ADM-UI-07 — Responsive Admin navigation** (Pending): Navigate each Admin route; resize viewport; inspect horizontal overflow and forms. Expected: Admin screens remain usable at both widths; no console errors.
- **ADM-FN-01 — Create Member and hash password** (Pass): Create a Member; inspect returned JSON and sign in with the supplied synthetic password. Expected: Password is bcrypt-hashed; response has no passwordHash; audit event exists.
- **ADM-FN-02 — Edit profile and assignments** (Pending): Edit display name, phone, office, manager and role; reload. Expected: Saved values persist and are reflected in listing.
- **ADM-FN-03 — Duplicate email or phone rejected** (Pending): Create or update with a duplicate value. Expected: Conflict response; no duplicate record is written.
- **ADM-FN-04 — Deactivate and reactivate account** (Pending): Deactivate; attempt fresh protected login; reactivate and log in. Expected: Inactive account cannot establish a protected session; status changes are audited.
- **ADM-FN-05 — Protect last active Admin** (Pass): Attempt to deactivate or demote the only active Admin. Expected: Request is rejected and an active Admin remains.
- **ADM-FN-06 — Reject reporting hierarchy cycle** (Pending): Save the cyclic reporting assignment. Expected: Validation rejects the cycle; existing reporting line remains unchanged.
- **ADM-FN-07 — Current and historical price basis** (Pending): List history; query current; compare date-boundary records and a lead calculation. Expected: Effective price is selected consistently with the approved date rule; decimals remain exact.
- **ADM-FN-08 — Scoring rubric configuration** (Pending): Create/edit rubric; recalculate affected leads; compare saved calculations. Expected: Only approved formula is applied and all affected leads reflect the documented behavior.
- **ADM-FN-09 — Follow-up cadence configuration** (Pending): Edit cadence; create/stage-change a synthetic lead; inspect follow-up/task schedule. Expected: Configured cadence is consumed without duplicate tasks; existing pending follow-ups follow confirmed policy.
- **ADM-FN-10 — Retail pricing and margin confidentiality** (Pending): Read/write price config and request lead, Dashboard, Today, audit and export surfaces by role. Expected: Margin is returned only to Admin across all responses and files.
- **ADM-FN-11 — TEaaS scoring parameters** (Pending): Update an approved parameter; calculate a synthetic TEaaS lead; compare details/grid/Dashboard. Expected: The same confirmed scoring engine is used throughout.
- **ADM-FN-12 — Inactive masters remain readable historically** (Pending): Deactivate the master; open historical lead and new-lead form. Expected: Historical label remains visible while inactive value is omitted from new selections.
- **ADM-FN-13 — TEaaS industry-equipment mapping** (Pending): Create, list, deactivate/remove mapping; inspect TEaaS form choices. Expected: Mapping is unique, auditable and feeds the correct form choices.
- **ADM-FN-14 — Office coordinates and activation** (Pending): Create/edit office; toggle active; inspect user options and attendance eligibility. Expected: Valid coordinates persist; inactive office cannot be newly assigned or used for check-in.
- **ADM-FN-15 — Per-Member timetable and timezone** (Pending): Save timing; verify persisted row and attendance late calculation. Expected: Saved schedule affects only documented attendance calculations; no penalty/overtime is inferred.
- **ADM-FN-16 — Filter and safe audit details** (Pass): Search and filter; inspect event details. Expected: Events are read-only, paginated and credential fields display [REDACTED].
- **ADM-FN-17 — Restore owned task and preserve active listing** (Pass): Soft-delete; inspect scoped Trash; restore as owner; confirm it returns to the active task list. Expected: Only its owner can restore it; task data remains available after restoration.
- **ADM-FN-18 — Admin permanent deletion** (Pending): Permanently delete; verify dependent-row/media handling and audit evidence. Expected: Only Admin can permanently remove the synthetic row; no unrelated data changes.
- **ADM-API-01 — Admin user listing** (Pass): Call the endpoint; inspect response fields. Expected: 200 response; password hashes and secrets are absent.
- **ADM-API-02 — Non-Admin user administration denial** (Pass): Call endpoints and try an unrelated target ID. Expected: 403; no state change.
- **ADM-API-03 — Unknown permission defaults deny** (Pending): Request page API without an explicit permission. Expected: 403/denied; no privilege from a manipulated query or ID.
- **ADM-API-04 — Admin-only audit listing** (Pass): Request feed by all three roles and attempt page/date tampering. Expected: Admin receives bounded result; Manager and Member receive 403.
- **ADM-API-05 — Reject invalid/reversed IST dates** (Pass): Call endpoint with from=2026-02-30 and from later than to. Expected: 400 validation response; database query is not executed.
- **ADM-API-06 — Reject radius override** (Pending): Submit payload containing checkInRadiusMeters other than 200. Expected: 400 or ignored by whitelist; persisted office remains 200 m.
- **ADM-API-07 — Owner-only restore and foreign restore denial** (Pass): Try a foreign restore; then restore the task as its owner. Expected: Foreign restore returns 404; the owner restore succeeds and the task returns to the active list.
- **ADM-API-09 — Admin permanent deletion of synthetic Task** (Pass): Permanently delete the test task through Admin Trash; query MySQL for the exact task ID and audit event. Expected: The selected synthetic task is removed and an Admin deletion audit event remains.
- **ADM-API-08 — Price-basis read/write authorization** (Pass): Read history/current as each role; attempt a price-basis write as Manager and Member. Expected: Admin reads succeed; Manager and Member reads and writes return 403.
- **ADM-API-10 — Admin-only Master list authorization** (Pass): Request the Master list as Admin, Manager and Member. Expected: Admin receives the list; Manager and Member receive 403.
- **ADM-API-11 — Admin-only Office configuration authorization** (Pass): Request Office settings as Admin, Manager and Member. Expected: Admin receives Office data; Manager and Member receive 403.
- **ADM-DB-01 — Radius migration applied** (Pass): Inspect Prisma migrate status and group Office records by checkInRadiusMeters. Expected: All existing office configuration and new Office default are 200 m.
- **ADM-DB-02 — Password hash and audit transaction** (Pending): Create user; query passwordHash and AuditEvent using Prisma. Expected: Hash verifies; raw password absent; audit row recorded.
- **ADM-DB-03 — Pagination and IST filtering query** (Pending): Query filtered feed and compare to SELECT count/date boundaries. Expected: Rows match half-open IST window and stable ordering.
- **ADM-DB-04 — Soft delete and restore integrity** (Pending): Compare rows and foreign keys before/after each operation. Expected: No hard deletion on restore; dependent history remains intact.
- **ADM-CALC-01 — Boundary and Decimal precision** (Pending): Run calculation for just below/at/above thresholds. Expected: Priority and decimal amounts match approved expected values.
- **ADM-CALC-02 — Effective-dated price selection** (Pending): Calculate a lead at each boundary instant. Expected: Exactly one applicable price row is selected; no overlap ambiguity.
- **ADM-CALC-03 — Cadence and duplicate prevention** (Pending): Change stage; repeat operation; inspect pending and completed follow-ups. Expected: One pending next action exists; history remains; no duplicate tasks/reminders.
- **ADM-CALC-04 — Admin-only margin accuracy** (Pending): Compare Retail calculation API and stored LeadCalculation. Expected: Exact approved formula; margin hidden for other roles.
- **ADM-CALC-05 — TEaaS rubric validation** (Pending): Calculate rows and compare grid/detail/Dashboard. Expected: All surfaces share the same saved calculation.
- **ADM-PERM-01 — Admin-only configuration endpoints** (Pending): Call each route as all three roles and open direct web URLs. Expected: Admin allowed where implemented; Manager/Member denied.
- **ADM-PERM-02 — Six access level meanings** (Blocked): Review the six definitions before creating a custom role. Expected: Matrix matches client definitions and each level is enforced at API and record query.
- **ADM-PERM-03 — Custom role cannot reveal margin** (Pending): Give custom role broad Retail page access; call APIs/export/drilldowns. Expected: Margin remains Admin-only at query and serialization boundaries.
- **ADM-PERM-04 — Record scope and delete authority** (Pending): Try list, restore and permanent delete with manipulated IDs. Expected: Restore follows confirmed record scope; only Admin may permanently delete.
- **ADM-PERM-05 — Admin setup stays web-only** (Pending): Inspect app navigation and try Admin setup route/API from mobile. Expected: No Admin setup screen is available in mobile; API still enforces Admin.
- **ADM-INT-01 — Industrial lead form dropdowns** (Pending): Edit master; reload Industrial new/edit lead forms. Expected: New selections use active mappings; existing labels remain intact.
- **ADM-INT-02 — TEaaS industry equipment dropdown** (Pending): Change mapping and reload TEaaS lead form. Expected: Only mapped active equipment is selectable.
- **ADM-INT-03 — Attendance geofence integration** (Pending): Check in at just-inside and just-outside coordinates; inspect attendance. Expected: Inside accepted; outside rejected; 200 m is used.
- **ADM-INT-04 — Attendance, Today and Field Activity** (Pending): Change schedule; verify same-day attendance and Today results. Expected: Only confirmed saved schedule behavior changes; no inferred penalty or overtime.
- **ADM-INT-05 — Lead recalculation and Dashboard consistency** (Pending): Save parameter; read lead calculations and Dashboard totals. Expected: Updated values match the authoritative calculation engine and scope.
- **ADM-INT-06 — Mutations appear in System Activity** (Pending): Perform each operation; filter feed by actor/action/record. Expected: Each successful mutation has one safe audit event.
- **ADM-REG-01 — Inactive user access and token validity** (Pending): Deactivate user; test existing access token and refresh; reactivate. Expected: Protected functionality follows confirmed immediate-revocation behavior.
- **ADM-REG-02 — Admin/Manager/Member scope and margin** (Pending): Run dashboard API regression script and compare DB counts. Expected: Scopes remain unchanged; margin only returned to Admin.
- **ADM-REG-03 — Personal scope and deleted records** (Pending): Run Today API regression script. Expected: Token-derived personal scope remains; deleted data excluded.
- **ADM-REG-04 — Attendance/site visits/GPS/report permissions** (Pending): Run Field Activity API regression script after migration. Expected: 200 m office radius and prior route/report authorization remain correct.
- **ADM-REG-05 — Backend/frontend/mobile and Prisma checks** (Pending): Run test/build/typecheck/Prisma commands listed in guide. Expected: All successful commands pass; failures are recorded without reclassifying.
- **ADM-BUG-01 — Bug triage** (Pending): Link reproducible steps, screenshots/logs and affected build. Expected: Every confirmed defect has owner, severity, reproduction and resolution evidence.

## Regression commands

From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.

## Scoring configuration verification — 2026-12-11

- Admin-only Industrial and TEaaS rubric read/write authorization passed for Admin, Manager and Member.
- Persisted rubric updates re-scored all 4 active Industrial and 2 active TEaaS leads; default confirmed values were restored and verified.
- Prior calculations and audit history were retained. Browser rendering and an injected database rollback test remain Pending.


## Scoring configuration verification — 2026-12-11

- Admin-only Industrial and TEaaS rubric read/write authorization passed for Admin, Manager and Member.
- Persisted rubric updates re-scored all 4 active Industrial and 2 active TEaaS leads; default confirmed values were restored and verified.
- Prior calculations and audit history were retained. Browser rendering and an injected database rollback test remain Pending.


## Dynamic roles update (2026-12-12)

See ROLES_PERMISSIONS_MANUAL_TESTING.md for role editor, scope, revocation, assignment, private download and regression procedures. ROLE-API cases contain executed API evidence. ROLE-UI cases remain Pending. The six client levels are unresolved; action grants and visibility are independent.
