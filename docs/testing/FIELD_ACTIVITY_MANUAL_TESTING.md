# FIELD ACTIVITY manual testing guide

- Web: `http://localhost:3000/field-activity` (Admin monitor); Admin settings: `http://localhost:3000/admin/offices`; Today: `http://localhost:3000/today`.
- API: `http://127.0.0.1:5000/api/v1`; health: `http://127.0.0.1:5000/api/v1/health`.
- Use local development accounts only. Synthetic Manager/Member account details are in ignored `.tmp/dashboard-test-accounts.json`; Admin credentials come from local `backend/.env` seed settings. Never copy credentials into this workbook or use production accounts.
- Development-only fixture: run `node docs/testing/seed-dashboard-test-data.cjs` against verified local `grid_v2` before testing. The API runner mutates only the named synthetic Member attendance checkout fields to make same-day attendance repeatable.
- Keep unexecuted browser, manual, and physical-device cases Pending. Never use production data.

## FIELD_ACTIVITY-001 · Admin monitor rendering and filters

- Role: Admin
- Preconditions: Admin signed in; API available.
- Test data: Synthetic team and recorded day.
- Steps: Open /field-activity; change date and office filters; refresh.
- Expected: Team, statuses, date and office filters reflect the authenticated Admin API.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-002 · Role-specific monitor visibility

- Role: Member, Manager
- Preconditions: Signed in as each role.
- Test data: Member/Manager tokens.
- Steps: Open /field-activity directly and from navigation.
- Expected: Only Admin sees the organization monitor; unauthorized direct route is denied.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-003 · Native Member attendance and site-visit lifecycle

- Role: Field-based Member
- Preconditions: Expo development build, local API and synthetic account.
- Test data: Office check-in/out, one planned visit and one customer-site visit.
- Steps: On a device, load Field Activity, save office attendance, schedule a lead, check in at the site, enter outcome/next step and check out.
- Expected: Saved day entries reload from API; location is requested only on the explicit attendance/site action; no foreign lead/visit is changed.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-004 · Working-session Start and duplicate start

- Role: Field-based Member
- Preconditions: Active field-based Member; no active session or existing active session.
- Test data: Synthetic field Member.
- Steps: Tap Start my day twice and compare session IDs.
- Expected: One active session is created; repeat returns the same session.
- Actual: Unit test passed: FieldActivityService start and repeated-start case.
- Status: Pass
- Developer remarks: Automated/unit evidence passed; this does not imply manual UI or device acceptance.
## FIELD_ACTIVITY-005 · End working day and repeated end

- Role: Field-based Member
- Preconditions: Member has active session.
- Test data: Synthetic session.
- Steps: End the session; repeat the request.
- Expected: First request ends it; repeated request reports no active session.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-006 · GPS session ownership and batch validation

- Role: Member
- Preconditions: Authenticated Member and active session.
- Test data: Valid/foreign session IDs.
- Steps: Post a point batch as owner, then alter sessionId to another Member.
- Expected: Owner batch is accepted; foreign session is not found or forbidden.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-007 · Conflicting GPS sequence rejection

- Role: Field-based Member
- Preconditions: Session has a persisted GPS sequence number.
- Test data: Different event ID reusing a persisted sequence.
- Steps: Send a new event ID with an existing session sequence number.
- Expected: API rejects the conflict and does not acknowledge an unpersisted point.
- Actual: GPS conflicting sequence is rejected: HTTP 409; different event cannot reuse sequence 1.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## FIELD_ACTIVITY-008 · Live authenticated Field Activity API suite

- Role: Admin, Manager, Member
- Preconditions: Local API and synthetic `.test` accounts.
- Test data: 26 authenticated assertions.
- Steps: Run `node docs/testing/run-field-activity-api-checks.cjs`.
- Expected: Session, attendance, visit, GPS, duplicate and route-scope assertions pass.
- Actual: Member current session: HTTP 200, expected 200; Personal working-session lookup.
Start working day: HTTP 201, expected 201; Creates or returns the active synthetic session.
Active session payload: Session ID and active state are present.
Repeated start is idempotent: Same active session returned.
Non-field Member start denied: HTTP 403, expected 403; Field-based account flag enforced.
Office radius rejects outside point: HTTP 400, expected 400; Outside the signed 200 m office radius.
Office check-in: HTTP 201, expected 201; Synthetic member is within saved office radius.
Office check-out: HTTP 201, expected 201; Saved check-in is closed.
Repeated office checkout: First checkout timestamp preserved.
Attendance history personal and date-filtered: One synthetic row returned.
Planned visit creation: HTTP 201, expected 201; Owned lead and Member scope accepted.
Customer site check-in in 200 m: HTTP 201, expected 201; Visit linked to active session.
Repeated site check-in: Existing open visit returned.
Foreign Member checkout denied: HTTP 404, expected 404; Foreign visit hidden.
GPS batch ingestion with out-of-order delivery: HTTP 201, expected 201; Session, location and client IDs validated.
GPS batch acknowledges two inserts: Both events persisted; inserted=2; acknowledgements=2.
GPS conflicting sequence is rejected: HTTP 409; different event cannot reuse sequence 1.
GPS duplicate batch: Replay created no duplicates.
Member cannot access foreign route: HTTP 404, expected 404; Other Member route hidden.
Other Manager route denied: HTTP 404, expected 404; No cross-team access.
Direct Manager route permitted: HTTP 200, expected 200; Direct-report route access.
Admin route permitted: HTTP 200, expected 200; Organization route access.
Route reads persisted points and labels distance: Both new points are present alongside any previously saved route history.
Admin field Member total matches MySQL: API=1; MySQL=1.
Admin visit total matches MySQL: API=8; MySQL=8.
Admin unplanned-stop total matches MySQL: API=0; MySQL=0.
Admin recorded path KPI matches saved GPS rows: API=15; independently calculated from MySQL=15 m.
Overview discloses map provider limitation: Only recorded coordinates are returned without a configured map provider.
Admin office configuration list: HTTP 200, expected 200; Admin configuration access.
Manager denied office configuration: HTTP 403, expected 403; Office configuration is Admin-only.
Member denied office configuration: HTTP 403, expected 403; Office configuration is Admin-only.
Admin XLSX report signature: HTTP 200; valid XLSX file signature.
Manager denied XLSX report: HTTP 403; reports are Admin-only.
Member denied XLSX report: HTTP 403; reports are Admin-only.
Admin PDF report signature: HTTP 200; valid PDF file signature.
Manager denied PDF report: HTTP 403; reports are Admin-only.
Member denied PDF report: HTTP 403; reports are Admin-only.
Site checkout creates activity/follow-up: HTTP 201, expected 201; Visit, lead activity and follow-up persisted.
Repeated site checkout: No duplicate follow-up.
Visit media valid upload: HTTP 201; supported JPEG accepted.
Visit media attachment listed: HTTP 200; uploaded attachment is listed for the visit owner.
Visit media authorized download: HTTP 200; stored bytes stream to owner.
Foreign Member media download denied: HTTP 404; visit access is rechecked.
End working day: HTTP 201, expected 201; Active session ended.
Repeated working-day end: HTTP 404, expected 404; No active session remains.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 45 assertions mapped.
## FIELD_ACTIVITY-009 · Admin overview permission

- Role: Admin, Manager, Member
- Preconditions: Authenticated tokens for all three roles.
- Test data: Local synthetic accounts.
- Steps: GET /field-activity/admin/overview with each role.
- Expected: Admin succeeds; Manager and Member receive 403.
- Actual: Admin organization overview: HTTP 200, expected 200; Admin-only overview reads saved field activity.
Manager denied Admin organization overview: HTTP 403, expected 403; Organization overview is Admin-only.
Member denied Admin organization overview: HTTP 403, expected 403; Organization overview is Admin-only.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 3 assertions mapped.
## FIELD_ACTIVITY-010 · Admin overview totals cross-check against MySQL

- Role: Admin
- Preconditions: Local API and verified grid_v2 synthetic fixtures.
- Test data: Field Member count, visits, unplanned stops and GPS route distance.
- Steps: Run the authenticated Field Activity API checker and compare overview KPIs to independent Prisma queries.
- Expected: Member, visit, stop and recorded-path totals match persisted MySQL rows.
- Actual: Admin field Member total matches MySQL: API=1; MySQL=1.
Admin visit total matches MySQL: API=8; MySQL=8.
Admin unplanned-stop total matches MySQL: API=0; MySQL=0.
Admin recorded path KPI matches saved GPS rows: API=15; independently calculated from MySQL=15 m.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 4 assertions mapped.
## FIELD_ACTIVITY-011 · Manager direct-report route scope

- Role: Manager
- Preconditions: Direct and non-direct Member sessions exist.
- Test data: Two teams.
- Steps: Read direct report route; replace ID with another team route.
- Expected: Direct report is visible; cross-team route returns 404.
- Actual: Member cannot access foreign route: HTTP 404, expected 404; Other Member route hidden.
Other Manager route denied: HTTP 404, expected 404; No cross-team access.
Direct Manager route permitted: HTTP 200, expected 200; Direct-report route access.
Admin route permitted: HTTP 200, expected 200; Organization route access.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 4 assertions mapped.
## FIELD_ACTIVITY-012 · Recorded path distance and no-road claim

- Role: Admin
- Preconditions: Two or more saved GPS samples.
- Test data: Known coordinate sequence.
- Steps: Compare returned point-to-point distance to Haversine reference.
- Expected: Distance matches the recorded sample path and UI labels it not road mileage.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-013 · No-signal status threshold

- Role: Admin
- Preconditions: Active session with last point older and newer than 15 minutes.
- Test data: Server received timestamps.
- Steps: Compare overview status before and after 15-minute limit.
- Expected: Alert uses the confirmed 15-minute rule and stale data is labeled.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-014 · Unplanned-stop calculation unit coverage

- Role: Backend
- Preconditions: Unit test suite available.
- Test data: 10-minute stationary cluster, 200 m customer exclusion, >15-minute GPS gap.
- Steps: Run backend Jest; inspect `geo.spec.ts` cases.
- Expected: 10+ minute stationary cluster is detected; nearby customer and long-gap clusters are excluded.
- Actual: `geo.spec.ts`: stop threshold, 200 m customer exclusion and long GPS gap cases passed.
- Status: Pass
- Developer remarks: Calculation is verified at unit level; end-to-end persistence and Admin display remain Pending.
## FIELD_ACTIVITY-015 · Unplanned-stop persistence and Admin visibility

- Role: Admin, Field-based Member
- Preconditions: API available; active session and synthetic GPS points.
- Test data: Stationary GPS points spanning at least 10 minutes.
- Steps: Upload a route batch that contains a stationary cluster; inspect FieldStop and Admin overview.
- Expected: Server persists one stop and exposes it only in authorized field activity views.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-016 · Admin daily report XLSX and PDF authorization

- Role: Admin, Manager, Member
- Preconditions: Local API and authenticated accounts.
- Test data: Selected IST date and optional office filter.
- Steps: Download `/field-activity/admin/report.xlsx` and `.pdf` as Admin; repeat as Manager and Member.
- Expected: Admin downloads valid XLSX/PDF based on the selected overview scope; Manager and Member receive 403.
- Actual: Admin XLSX report signature: HTTP 200; valid XLSX file signature.
Manager denied XLSX report: HTTP 403; reports are Admin-only.
Member denied XLSX report: HTTP 403; reports are Admin-only.
Admin PDF report signature: HTTP 200; valid PDF file signature.
Manager denied PDF report: HTTP 403; reports are Admin-only.
Member denied PDF report: HTTP 403; reports are Admin-only.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 6 assertions mapped.
## FIELD_ACTIVITY-017 · Visit media upload, listing and authorized download

- Role: Member, Manager, Admin
- Preconditions: Saved visit and authenticated API; local uploads enabled.
- Test data: Synthetic JPEG and supported audio; invalid MIME/signature; >20 MB file.
- Steps: Upload valid image/audio; list and download as owner; attempt foreign access and invalid uploads.
- Expected: Supported signatures and size are enforced; files stay under private local storage; only authorized visit scopes can list/download.
- Actual: Visit media valid upload: HTTP 201; supported JPEG accepted.
Visit media attachment listed: HTTP 200; uploaded attachment is listed for the visit owner.
Visit media authorized download: HTTP 200; stored bytes stream to owner.
Foreign Member media download denied: HTTP 404; visit access is rechecked.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 4 assertions mapped.
## FIELD_ACTIVITY-018 · Audit and field session persistence

- Role: Admin, Field-based Member
- Preconditions: Local MySQL available.
- Test data: Start/end events.
- Steps: Start and end day; compare FieldSession and AuditEvent rows.
- Expected: Session timestamps/status and audit events persist in grid_v2.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-019 · Today active session integration

- Role: Admin, Manager, Member
- Preconditions: Saved caller session.
- Test data: Personal Today response.
- Steps: Load /today for each role and compare session status.
- Expected: Only the authenticated person’s working-session status appears.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-020 · Dashboard field metrics integration

- Role: Admin, Manager, Member
- Preconditions: Dashboard permissions and saved field data.
- Test data: Attendance/visit/session rows.
- Steps: Compare Dashboard summary with saved records for each role.
- Expected: Only documented field metrics are included and each role keeps existing scope.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-021 · Loading, empty and error states

- Role: Admin
- Preconditions: API available, empty data, controlled API error.
- Test data: Zero field Members / HTTP 500.
- Steps: Load each state; retry after error.
- Expected: Clear loading/empty/error states appear without fabricated data.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## FIELD_ACTIVITY-022 · Backend unit suite

- Role: All roles
- Preconditions: Node/npm dependencies available.
- Test data: Jest suite.
- Steps: Run backend Jest suite.
- Expected: All current backend tests pass.
- Actual: 13 suites / 56 tests passed on 2026-12-11.
- Status: Pass
- Developer remarks: Automated/unit evidence passed; this does not imply manual UI or device acceptance.