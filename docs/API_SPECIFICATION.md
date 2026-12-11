# API specification

## Reports scope

The signed contract assigns the general Reports & Analytics module and every report in the V101 mockup to Phase 2. No general `/reports` API or page is currently in scope. The Phase 1 Field Activity day overview and XLSX/PDF exports are documented under [Field Activity and attendance](#field-activity-and-attendance); these are part of Field Activity, not the general Reports module. See `REPORT_SCOPE_MATRIX.md` for inventory and unresolved report definitions.

# API specification

## Dashboard

All Dashboard endpoints require a Bearer access token and `DASHBOARD` permission at access level 1 or greater. Admin bypasses the mapping. The Dashboard service repeats this check at its service boundary.

### `GET /api/v1/dashboard/summary`

Query parameters:

| Name | Values | Meaning |
|---|---|---|
| `range` | `today`, `yesterday`, `lastweek`, `3`, `6`, `12`, `custom` | Defaults to `6` complete calendar months. `lastweek` is the prior Monday through Sunday. Numeric values mean that many complete months, excluding the current month. |
| `from` | `YYYY-MM-DD` | Required for `custom`; inclusive Asia/Kolkata start date. |
| `to` | `YYYY-MM-DD` | Required for `custom`; inclusive Asia/Kolkata end date. Future, invalid, or reversed custom windows are rejected. |

Response groups: `scope`, `dateRange`, `sales`, `operations`, `leads.byType`, `leads.pipeline`, `leads.stageDistribution`, `leads.priorityDistribution`, `tasks`, `followUps`, `teamPerformance`, `fieldActivity`, and `leave`. See `DASHBOARD_KPIS.md` for formulas, periods and unavailable schema fields. Decimal amounts are returned as strings with four fractional digits. Retail margin fields are selected and returned only for Admin.

### `GET /api/v1/dashboard/operations`

Returns `followUpsOverdue`, `followUpsDueToday`, and an `attendance` object for the current Asia/Kolkata date. The detailed summary also returns overdue task count and stores it in `operations.overdueTasks`.

### Dashboard scope

- Admin: active organization users and organization data.
- Manager: self plus active direct reports.
- Member/custom role: own lead owner and task assignment records, if Dashboard permission grants access.

Lead list and task list filters support the same scope so Dashboard drilldowns preserve the Dashboard authorization boundary.

## Field Activity and attendance

All routes require a Bearer access token. Personal writes derive the Member ID from that token; owner/session identifiers in request bodies cannot change ownership.

| Method and path | Behavior / permission |
|---|---|
| `GET /api/v1/field-activity/session` | Current caller's active working session. |
| `POST /api/v1/field-activity/session/start` | Starts or idempotently returns a session for an active field-based Member. |
| `POST /api/v1/field-activity/session/end` | Ends only the caller's active session; repeated end returns 404. |
| `POST /api/v1/field-activity/attendance/check-in` | Saves today's IST attendance at the assigned active Office; validates its saved radius and coordinates. |
| `POST /api/v1/field-activity/attendance/check-out` | Saves check-out location for the caller's same-day attendance; no radius requirement. |
| `GET /api/v1/field-activity/attendance/history?from=YYYY-MM-DD&to=YYYY-MM-DD` | Caller-only history, max one-year range. |
| `GET /api/v1/field-activity/planned-visits?from=&to=` / `POST /api/v1/field-activity/planned-visits` | Caller-only planned visits on authorized, non-deleted leads. |
| `GET /api/v1/field-activity/visits?from=&to=` | Caller-only saved visit history; deleted lead details are omitted. |
| `POST /api/v1/field-activity/visits/check-in` | Requires caller's active working session, lead access and saved customer coordinates; 200 m radius, outside reason. |
| `POST /api/v1/field-activity/visits/:visitId/check-out` | Owner-only close with required outcome/next step and optional follow-up date/location/notes. |
| `POST /api/v1/field-activity/gps/batch` | Ingests 1–250 caller-owned session points idempotently using client event IDs; late offline points are accepted only when captured within session timestamps. |
| `GET /api/v1/field-activity/sessions/:sessionId/route` | Route owner, direct Manager or Admin only. Distance is recorded GPS point-to-point distance, not road mileage. |
| `GET /api/v1/field-activity/admin/overview?date=&officeId=` | Admin-only organization overview. Reports unavailable map-provider configuration rather than generating roads. |
| `GET /api/v1/field-activity/admin/report.xlsx?date=&officeId=` / `GET /api/v1/field-activity/admin/report.pdf?date=&officeId=` | Admin-only day reports generated from the same filtered overview data. XLSX includes summary, team day, visit log and flags; PDF includes summary, team day and visit log. |
| `GET/POST /api/v1/field-activity/visits/:visitId/media` | List authorized visit attachments or upload supported JPEG/PNG/WebP and selected audio formats (20 MB maximum) to private local storage. |
| `GET /api/v1/field-activity/media/:attachmentId/download` | Streams a stored attachment after rechecking visit owner/direct-Manager/Admin scope. |
| `GET/POST/PATCH /api/v1/admin/offices[/:id]` | Admin-only office configuration, saved coordinates, active state and check-in radius. |
| `GET /api/v1/admin/reporting-schedules` / `PATCH /api/v1/admin/users/:id/reporting-schedule` | Admin-only reporting times, grace period, active-days mask and timezone. |

GPS ingestion recalculates unplanned stops from saved points, using the V101 10-minute duration and 200 m customer exclusion. Stationary radius is configurable with `FIELD_STOP_RADIUS_METERS` (50 m development default pending client confirmation); a gap over 15 minutes breaks a cluster. Visit/day report endpoints and private local media endpoints are implemented. Native visit scheduling/check-in/out, media capture, automatic geofence transitions, road-based route/travel metrics and approved map tiles remain incomplete.

## Other implemented API groups

Auth/session, users/permissions, masters, leads, tasks/follow-ups, Dashboard and Today routes are implemented in their respective Nest controllers. Phase 2 APIs remain out of scope.

## Today — personal day view

`GET /api/v1/today` requires a valid Bearer access token. It always derives the user from that token; query parameters such as `userId`, `ownerId`, or `assigneeId` do not change the personal scope. Admin, Manager, and Member each receive their own assigned tasks, own-lead follow-ups, addressed reminders, attendance, and saved visits. The response does not include Retail margin fields.

All day boundaries use `Asia/Kolkata`. Date windows are half-open (`from <= timestamp < to`); timestamps in the response are ISO UTC values. `summary` contains active assigned task totals, overdue and due-today task counts, overdue and due-today follow-up counts, and saved site-visit count. Task counts exclude soft-deleted tasks; follow-ups exclude completed entries and soft-deleted leads.

The response contains:

- `date` and `timezone` for the requested day.
- `summary`: `openTasks`, `overdueTasks`, `tasksDueToday`, `overdueFollowUps`, `followUpsDueToday`, `siteVisits`.
- `attendance`: the caller's attendance record for the day, including saved check-in/out and office name, or a not-checked-in state.
- `tasks`: active tasks assigned to the caller that are overdue, due today, or undated. Lead links are included only when the caller owns the linked lead.
- `followUps`: pending follow-ups due before the end of the caller's IST day on non-deleted leads owned by the caller. A linked task is included only when it is active and assigned to the caller. Industrial, Retail, and TEaaS records use the same access rule.
- `reminders`: reminders addressed to the caller and attached to an active task assigned to the caller, due before the end of the IST day.
- `visits`: saved `FieldVisit` check-in/out records for the caller on this day. This is an activity log; it does not represent planned visits.
- `timeline`: records with stored timestamps only. Task/follow-up due dates retain their saved value; visit and attendance timestamps come from saved activity. No time or location is inferred.
- `fieldActivity.available`: currently `false` for the Today view; `activeSession` reports the caller's saved working-day status. Planned visits, attendance actions, site visits, route history and synchronization are handled outside Today by Field Activity APIs/mobile flows.

Task completion remains `POST /api/v1/tasks/:id/status` with `{ "status": "COMPLETED" }`. The service checks that the caller can access the task before changing it. Follow-up completion remains `POST /api/v1/leads/follow-ups/:id/complete`; the lead service checks caller access to the owning lead before updating either record. Out-of-scope identifiers return 404. These action endpoints do not accept a caller-supplied owner or assignee override.

## Admin System Activity and Trash

`GET /api/v1/admin/system-activity` requires an authenticated Admin. Optional query parameters are `q`, `action`, `entityType`, `actorId`, `from`, `to`, `page`, and `limit` (1–100). `from` and `to` use `YYYY-MM-DD` in `Asia/Kolkata`, with an inclusive end date. The endpoint returns a bounded, stable-paged read-only projection of `AuditEvent`; credential-like keys in details are recursively redacted. There are no update/delete or export routes for audit events.

`GET /api/v1/trash` requires a valid access token plus either Admin role or an explicit `TRASH` page permission. It accepts `q`, `entityType` (`Lead` or `Task`), `page`, and `limit` (1–100). Admin sees all active Trash entries. Manager and Member results are scoped to records deleted by the authenticated user; filter parameters cannot widen that scope. Deleted record summary fields exclude Retail margin.

`POST /api/v1/trash/:id/restore` restores a soft-deleted Lead or Task when the entry is in the caller's Trash scope. Repeated, unknown, or out-of-scope restoration returns 404. `DELETE /api/v1/trash/:id` is Admin-only and permanently deletes a supported Lead or Task with its relational cascade, writes a `TRASH_RECORD_PERMANENTLY_DELETED` audit event, and removes referenced media only when the resolved local path remains under the corresponding private upload directory. Current Trash support is limited to Lead and Task records. Expiry is nullable and no automatic retention/purge is scheduled.

The local Admin verification run confirmed the Admin/Manager/Member policy with a disposable synthetic Task, including restoration, foreign restore denial, non-Admin permanent-delete denial, and Admin deletion/audit persistence. Lead media cleanup and browser confirmation behavior remain Pending manual tests.

## Admin business parameter APIs (2026-12-11)

Admin-only scoring configuration endpoints are `GET/PATCH /api/v1/leads/scoring-parameters/INDUSTRIAL`, `GET/PATCH /api/v1/leads/scoring-parameters/TEAAS`, and `GET /api/v1/leads/scoring-parameters/{INDUSTRIAL|TEAAS}/history`. PATCH accepts `{ rubric, expectedUpdatedAt? }`; changed settings are persisted and automatically rescore active, non-deleted leads of that type transactionally. See `ADMIN_CONFIGURATION_GUIDE.md` and `LEAD_RESCORING_RULES.md`. Admin-only Follow-up Parameter endpoints are `GET/PUT /api/v1/leads/follow-up-parameters`; the PUT accepts a complete `items` matrix of `{ leadType, stage, offsetDays, enabled }`. Price Basis endpoints are `GET/POST/PATCH /api/v1/leads/pricing-parameters` and `GET /api/v1/leads/pricing-parameters/current`. Retail price configuration uses `GET/POST/PATCH /api/v1/leads/retail-prices`.
