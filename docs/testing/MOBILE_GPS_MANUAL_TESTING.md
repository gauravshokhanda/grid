# MOBILE GPS manual testing guide

- Web: `http://localhost:3000/field-activity` (Admin monitor); Admin settings: `http://localhost:3000/admin/offices`; Today: `http://localhost:3000/today`.
- API: `http://127.0.0.1:5000/api/v1`; health: `http://127.0.0.1:5000/api/v1/health`.
- Use local development accounts only. Synthetic Manager/Member account details are in ignored `.tmp/dashboard-test-accounts.json`; Admin credentials come from local `backend/.env` seed settings. Never copy credentials into this workbook or use production accounts.
- Development-only fixture: run `node docs/testing/seed-dashboard-test-data.cjs` against verified local `grid_v2` before testing. The API runner mutates only the named synthetic Member attendance checkout fields to make same-day attendance repeatable.
- Keep unexecuted browser, manual, and physical-device cases Pending. Never use production data.

## MOBILE_GPS-001 · Foreground location permission denial

- Role: Member
- Preconditions: Physical development build installed.
- Test data: Deny permission.
- Steps: Tap Start my day and deny foreground request.
- Expected: No session tracking starts; clear permission explanation is shown.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-002 · Background permission denial

- Role: Member
- Preconditions: Foreground permission granted.
- Test data: Deny background permission.
- Steps: Tap Start my day.
- Expected: Tracking does not claim active and no server session remains active.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-003 · Android foreground service and locked-screen tracking

- Role: Member
- Preconditions: Android development build and physical budget phone.
- Test data: Outdoor 30-minute route.
- Steps: Start day, lock screen, pocket device, switch apps.
- Expected: Ongoing notification appears; actual points arrive with gaps under 15 minutes.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-004 · iOS background location lifecycle

- Role: Member
- Preconditions: iOS development build and physical iPhone.
- Test data: Outdoor route.
- Steps: Grant Always/Precise permission; start, lock, switch apps.
- Expected: Background samples continue per OS policy and stop at End my day.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-005 · SQLite persistence and app restart

- Role: Member
- Preconditions: Active session and airplane mode.
- Test data: Offline captured locations.
- Steps: Disconnect network; capture; force-close/reopen app.
- Expected: Device timestamps and unsynced event IDs remain in SQLite.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-006 · Reconnect and acknowledged batch sync

- Role: Member
- Preconditions: Pending SQLite records and server reachable.
- Test data: Batch up to 250 events.
- Steps: Reconnect; observe sync; compare server rows and queue.
- Expected: Only acknowledged IDs are marked synchronized; failures remain pending.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-007 · Live GPS batch idempotency and route authorization

- Role: Member, Manager, Admin
- Preconditions: Local API and synthetic active session.
- Test data: Two out-of-order samples, replay, role route reads.
- Steps: Run `node docs/testing/run-field-activity-api-checks.cjs`.
- Expected: Two GPS rows insert once; replay inserts zero; owner/Manager/Admin scopes pass.
- Actual: GPS batch ingestion with out-of-order delivery: HTTP 201, expected 201; Session, location and client IDs validated.
GPS batch acknowledges two inserts: Both events persisted; inserted=2; acknowledgements=2.
GPS conflicting sequence is rejected: HTTP 409; different event cannot reuse sequence 1.
GPS duplicate batch: Replay created no duplicates.
Member cannot access foreign route: HTTP 404, expected 404; Other Member route hidden.
Other Manager route denied: HTTP 404, expected 404; No cross-team access.
Direct Manager route permitted: HTTP 200, expected 200; Direct-report route access.
Admin route permitted: HTTP 200, expected 200; Organization route access.
Route reads persisted points and labels distance: Both new points are present alongside any previously saved route history.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 9 assertions mapped.
## MOBILE_GPS-008 · Duplicate/retry and partial failure

- Role: Member
- Preconditions: Synthetic pending batch.
- Test data: Repeat one event and include a failed batch.
- Steps: Replay IDs, simulate auth expiry or partial failure.
- Expected: No DB duplicates; failures remain queued and retry after valid auth.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-009 · Device timestamp ordering

- Role: Member, Admin
- Preconditions: At least two GPS samples delivered out of order.
- Test data: Earlier/later timestamp and sequence.
- Steps: Send batch in reverse order; inspect route.
- Expected: Persisted route sorts by capturedAt; no route is fabricated across gaps.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-010 · End session and logout stop

- Role: Member
- Preconditions: Active native tracking task.
- Test data: End my day; sign out.
- Steps: Confirm task stopped and no later local points are added.
- Expected: Tracking stops both ways; queued events remain safely associated with session.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-011 · Restart reconciliation

- Role: Member
- Preconditions: Server session active; app terminated/restarted.
- Test data: Existing session token and permissions.
- Steps: Relaunch the app and inspect session/tracker status.
- Expected: App restores only its authenticated active session and shows errors if permission/task is unavailable.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-012 · Network state and expired access token

- Role: Member
- Preconditions: Expired access token and queued points.
- Test data: Refresh token valid/expired.
- Steps: Attempt sync after API returns 401.
- Expected: Valid refresh rotates credentials; expired session leaves queue untouched and requests sign-in.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-013 · Battery and vendor OS restrictions

- Role: Member
- Preconditions: Budget Android device.
- Test data: Battery saver/background restriction states.
- Steps: Repeat run with settings recorded; inspect battery and gaps.
- Expected: Observed restrictions are documented; no claim of device support without evidence.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-014 · Mobile TypeScript validation

- Role: Mobile
- Preconditions: Node dependencies installed.
- Test data: Expo SDK 52 TypeScript project.
- Steps: Run mobile typecheck.
- Expected: TypeScript check passes; device behavior remains Pending.
- Actual: Mobile TypeScript check passed on 2026-12-11; physical GPS not verified.
- Status: Pass
- Developer remarks: Automated/unit evidence passed; this does not imply manual UI or device acceptance.
## MOBILE_GPS-015 · Expo location/camera/audio config

- Role: Mobile
- Preconditions: Expo dependencies installed.
- Test data: Configured Expo SDK 52 plugins.
- Steps: Run `npm.cmd exec --workspace mobile -- expo config --type public --json`; inspect location, camera and audio plugins.
- Expected: Expo config resolves with all three permission-related plugins present.
- Actual: Expo public config parsed successfully with expo-location, expo-camera and expo-audio plugins.
- Status: Pass
- Developer remarks: Automated/unit evidence passed; this does not imply manual UI or device acceptance.
## MOBILE_GPS-016 · Sampling cadence configuration

- Role: Admin/Developer
- Preconditions: Development build and configured env.
- Test data: EXPO_PUBLIC_GPS_INTERVAL_MS.
- Steps: Set a controlled interval and verify observed timestamps.
- Expected: Cadence remains configurable and does not exceed the 15-minute contract maximum.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## MOBILE_GPS-017 · No off-duty location capture

- Role: Member
- Preconditions: No active session or after logout/end.
- Test data: App backgrounded.
- Steps: Observe SQLite count before/after off-duty delay.
- Expected: No new location event is recorded outside authorized session.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.