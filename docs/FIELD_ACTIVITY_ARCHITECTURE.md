# Field Activity architecture

## Current implementation

NestJS `FieldActivityModule` uses the existing MySQL/Prisma `Attendance`, `FieldSession`, `PlannedVisit`, `FieldVisit`, `GpsPoint`, `VisitAttachment`, `FieldStop`, `OfflineSyncRecord`, `ReportingSchedule`, `Office`, `LeadActivity`, and `AuditEvent` models. Two additive migrations are recorded after the original three migrations:

- `20261211100000_field_activity_lifecycle`: field-based Member flag, office radius, reporting grace, active-session unique key, GPS altitude/heading/server-received timestamp.
- `20261211110000_add_planned_field_visits`: planned-visit table and optional planned-visit link on saved visits.

Office attendance and field working sessions are distinct records. Starting a working day requires an active field-based Member and an active field session is protected by a nullable unique user key plus a user-row lock. Office check-in writes the daily Attendance row. Both operations are audited.

## Data lifecycle

1. A field-based Member explicitly grants foreground and background location permission and taps **Start my day**.
2. The app creates/recovers the authenticated Member's working session, then starts the Expo background location task. The task writes timestamped GPS events to local SQLite.
3. Planned visits are attached to a live lead and the signed-in Member. Site check-in requires an active working session, an accessible lead with saved site coordinates, and a position. The prototype radius is 200 m; an outside check-in requires a reason.
4. Site checkout stores an outcome, next step, optional follow-up, location and notes; the update and LeadActivity/AuditEvent rows are transactional.
5. GPS batch ingestion verifies session ownership and each device timestamp against the session, uses client event IDs for idempotency, and acknowledges only database-accepted events.
6. End my day stops native collection and closes the session. On logout the native task is stopped. Offline rows remain in SQLite until an authenticated server acknowledgment.

## Access rules

- A Member can access only their own Attendance, working sessions, visits and GPS route.
- A Manager can inspect their own session and sessions of active direct reports, consistent with the signed contract and preserved V101 prototype.
- Admin can inspect organization Field Activity. The new web monitor and its overview endpoint are Admin-only as requested in the current implementation brief.
- Office and Reporting Timings configuration is Admin-only.
- Lead details returned through a visit are restricted to a non-deleted lead the caller can access. Out-of-scope visit/session IDs return not found.

## Calculations and current limitations

- Attendance business dates use `Asia/Kolkata`. Late is check-in after saved reportDue plus saved graceMinutes; default grace is 30 minutes from the prototype.
- Office check-in radius is saved per Office and defaults to 120 m from the prototype. Customer visit radius is 200 m.
- Recorded-path distance sums Haversine distances between timestamp-ordered GPS samples. It is point-to-point GPS distance, not road-network distance.
- A missing point for 15 minutes is the prototype's no-signal rule. A 60-second collection interval is a configurable development default (`EXPO_PUBLIC_GPS_INTERVAL_MS`) chosen below the contract's 15-minute maximum gap; it is not a final client-approved battery policy.
- Stop detection runs when GPS points are accepted. It uses the V101 10-minute duration and 200 m customer exclusion, breaks clusters across GPS gaps longer than 15 minutes, and reads `FIELD_STOP_RADIUS_METERS` (50 m development default pending client confirmation). Drive segmentation/travel duration and automatic visit start/stop on geofence entry/exit remain unimplemented.
- Visit media upload/list/download uses private local storage under the backend upload directory, signature/MIME validation, a 20 MB limit and visit access checks. The native Member screen includes permission-gated camera capture, voice recording/upload and authorized playback; these flows still need Android/iOS device validation.
- Admin Excel and PDF day reports are generated from the filtered overview data. Sample client report files were not present, so columns follow available saved data and V101.
- The original reference names Google Maps or Mappls. No provider key/configuration is available in this checkout; the Admin view exposes stored coordinates and reports the map limitation.
- Data-retention duration and GPS deletion/purge policy require client direction. No automatic purge is configured.

## Local files and offline data

Mobile GPS rows are stored in the app-private SQLite database `grid-field-activity.db`. Visit media files are stored under private `backend/uploads/field-visits/` and served through authenticated routes; they are not publicly exposed. The local database remains client-owned and was not reset.

## Next work

Remaining work: drive/travel duration, automatic geofence transitions, client confirmation of stop radius and GPS cadence, map provider configuration, physical-device validation and browser acceptance. API reports/media and native attendance/planned/site visit/media flows have passed the available code/API checks but still need applicable browser/device acceptance. Do not claim Field Activity acceptance until applicable manual tests pass.
