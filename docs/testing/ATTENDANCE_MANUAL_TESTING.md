# ATTENDANCE manual testing guide

- Web: `http://localhost:3000/field-activity` (Admin monitor); Admin settings: `http://localhost:3000/admin/offices`; Today: `http://localhost:3000/today`.
- API: `http://127.0.0.1:5000/api/v1`; health: `http://127.0.0.1:5000/api/v1/health`.
- Use local development accounts only. Synthetic Manager/Member account details are in ignored `.tmp/dashboard-test-accounts.json`; Admin credentials come from local `backend/.env` seed settings. Never copy credentials into this workbook or use production accounts.
- Development-only fixture: run `node docs/testing/seed-dashboard-test-data.cjs` against verified local `grid_v2` before testing. The API runner mutates only the named synthetic Member attendance checkout fields to make same-day attendance repeatable.
- Keep unexecuted browser, manual, and physical-device cases Pending. Never use production data.

## ATTENDANCE-001 · Office check-in/out controls

- Role: Field-based Member
- Preconditions: Synthetic Member assigned to active office.
- Test data: Saved office coordinates.
- Steps: Check in, inspect state, check out.
- Expected: Saved timestamps and office/status display accurately.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-002 · Inside office-radius check-in

- Role: Member
- Preconditions: Active office with coordinates.
- Test data: Point inside 200 m.
- Steps: Submit check-in from an inside point.
- Expected: Attendance is saved for the Member’s current IST date.
- Actual: Office check-in: HTTP 201, expected 201; Synthetic member is within saved office radius.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## ATTENDANCE-003 · Live attendance and office-radius API cases

- Role: Member
- Preconditions: Local API and synthetic office/member.
- Test data: Outside/inside 200 m; check-in/out.
- Steps: Run `node docs/testing/run-field-activity-api-checks.cjs`.
- Expected: Office radius, check-in/out idempotency and personal history assertions pass.
- Actual: Office radius rejects outside point: HTTP 400, expected 400; Outside the signed 200 m office radius.
Office check-in: HTTP 201, expected 201; Synthetic member is within saved office radius.
Office check-out: HTTP 201, expected 201; Saved check-in is closed.
Repeated office checkout: First checkout timestamp preserved.
Attendance history personal and date-filtered: One synthetic row returned.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 5 assertions mapped.
## ATTENDANCE-004 · Outside office-radius check-in rejected

- Role: Member
- Preconditions: Active office has saved coordinates.
- Test data: Point beyond 200 m.
- Steps: Submit distant coordinate.
- Expected: API returns validation error and creates no attendance mutation.
- Actual: Office radius rejects outside point: HTTP 400, expected 400; Outside the signed 200 m office radius.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## ATTENDANCE-005 · Office check-out outside radius

- Role: Member
- Preconditions: Member has checked in.
- Test data: Point outside office radius.
- Steps: Submit check-out.
- Expected: Check-out is saved; no radius restriction applies.
- Actual: Office check-out: HTTP 201, expected 201; Saved check-in is closed.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## ATTENDANCE-006 · Late reporting time plus grace

- Role: Admin, Member
- Preconditions: Member ReportingSchedule has reportDue and graceMinutes.
- Test data: Check-ins just before and after boundary.
- Steps: Compare exact-time records with saved schedule.
- Expected: Late status starts after reportDue + configured grace only.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-007 · Default grace period

- Role: Admin
- Preconditions: No explicit Member grace configured.
- Test data: 30-minute prototype default.
- Steps: Create attendance around expected boundary.
- Expected: Applied default is 30 minutes and is visible/editable in Admin settings.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-008 · Attendance ownership

- Role: Member
- Preconditions: Two Members have attendance records.
- Test data: Change userId query/body.
- Steps: Attempt to read or mutate another Member row.
- Expected: API ignores caller overrides and returns only own attendance.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-009 · IST work-date boundaries

- Role: Member
- Preconditions: Local MySQL and a controlled clock/fixture.
- Test data: 23:59 / 00:00 Asia/Kolkata.
- Steps: Check in around UTC 18:30 boundary; inspect workDate.
- Expected: Exactly one row per Member per IST date is stored.
- Actual: Unit tests validate IST midnight conversion.
- Status: Pass
- Developer remarks: Automated/unit evidence passed; this does not imply manual UI or device acceptance.
## ATTENDANCE-010 · Duplicate check-in and checkout

- Role: Member
- Preconditions: One row exists for the current IST date.
- Test data: Repeated same actions.
- Steps: Repeat check-in and check-out requests.
- Expected: No duplicate daily row; original timestamps remain intact.
- Actual: Repeated office checkout: First checkout timestamp preserved.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## ATTENDANCE-011 · Missing office assignment and coordinates

- Role: Member
- Preconditions: Member has no office, then office without coordinates.
- Test data: No location configuration.
- Steps: Attempt office check-in.
- Expected: Request is rejected with clear configuration message and no attendance write.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-012 · Admin office configuration authorization

- Role: Admin, Manager, Member
- Preconditions: Tokens for each role.
- Test data: GET/POST/PATCH /admin/offices.
- Steps: Call office endpoints with each role.
- Expected: Admin succeeds; other roles are forbidden.
- Actual: Admin office configuration list: HTTP 200, expected 200; Admin configuration access.
Manager denied office configuration: HTTP 403, expected 403; Office configuration is Admin-only.
Member denied office configuration: HTTP 403, expected 403; Office configuration is Admin-only.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 3 assertions mapped.
## ATTENDANCE-013 · Office create/edit and assigned Member

- Role: Admin
- Preconditions: Admin office page available.
- Test data: Synthetic name/coordinates/radius.
- Steps: Create and edit an office; assign Member through Users page.
- Expected: Office and Member assignment persist in MySQL.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-014 · Reporting Timings edit

- Role: Admin
- Preconditions: Active synthetic Member.
- Test data: Report due, start/end, grace, timezone.
- Steps: Save and reload reporting schedule.
- Expected: Saved timing values reload and late check-in uses saved values.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## ATTENDANCE-015 · Attendance API and unit regression

- Role: Admin, Manager, Member
- Preconditions: Backend server and automated tests.
- Test data: Synthetic attendance records.
- Steps: Run relevant unit and authenticated API cases.
- Expected: No scope leakage; existing Today response remains personal.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.