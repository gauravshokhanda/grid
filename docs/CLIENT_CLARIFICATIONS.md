# Client clarifications

## Resolved scope discrepancies

| Prototype screen | Signed contract scope | Resolution |
|---|---|---|
| Proposal Builder | Phase 2 | Exclude from Phase 1 implementation |
| Vendors and Vendor forms/pages | Phase 2 | Exclude from Phase 1 implementation |
| Items, Price Comparison and Inventory | Phase 2 | Exclude from Phase 1 implementation |
| Reports & Analytics, People, Leave/appeals, Announcements, Notifications and app-store release | Phase 2 | Exclude from Phase 1 implementation |
| Admin setup shown in web and mobile prototype areas | Admin setup is web-only; mobile receives applicable operational app screens | Build Admin screens on web; do not expose Admin setup on mobile |

The signed contract explicitly assigns “every report in the mockup” to Phase 2 and specifies filters plus Excel/CSV download. The V101 Web mockup also displays a PDF control; confirm whether PDF is included in the Phase 2 export contract. See `REPORT_SCOPE_MATRIX.md` for the 14 named V101 chart reports, scope findings and unresolved formulas/permissions. The Field Activity day report is separately part of the Phase 1 Field Activity deliverable and is implemented; its browser/device acceptance remains pending.

## Dashboard data availability and prototype dependencies

| V101 Dashboard element | Phase 1 contract / current schema | Implemented behavior |
|---|---|---|
| Sales KPIs, pipeline, tasks, team view | Phase 1 explicitly includes role-based leads, pipeline, tasks, field activity, and Manager/Admin team view | Read from Lead, LeadStageHistory, latest LeadCalculation, Task, FieldVisit, and Attendance. Dashboard API and list drilldowns use Admin organization, Manager own plus active direct reports, or Member/custom own-record scope. |
| Date selector | V101 options are today, yesterday, last week, last 3/6/12 full months, and custom | Implemented using Asia/Kolkata business dates. Custom endpoints are inclusive dates; comparisons use the immediately preceding equal-length window. |
| Retail margin | Admin-only in Phase 1 | Selected and returned only for Admin. CSV omits the margin section for non-Admin. |
| People title, state and leave panel | People/Leave are Phase 2; current Office model has no state or title columns and no Leave model exists | Team table uses the saved role and office name. Leave is shown unavailable. No title, State, or leave/absence totals are fabricated. |
| Detailed field routes, GPS, travel metrics | Field Activity is Phase 1; GPS point routes and time on site are persisted, while drive segmentation and road travel metrics are not integrated | Dashboard counts saved FieldVisit records and saved Attendance records only. Field Activity exposes recorded point-to-point distance; road mileage and travel duration remain unavailable. |
| Reports link shown in prototype | Reports & Analytics is Phase 2 under the signed contract | No Reports workflow or report link was added to Dashboard. |

The Phase 2 People, Leave and Reports prototype dependencies do not authorize implementing those modules in Phase 1. Confirm any requested scope change against the signed contract before adding those workflows.

The contract says Phase 2 begins only after Phase 1 acceptance. Refer to `CONTRACT_SCOPE_EXTRACTED.md` and the signed PDF for exact wording. The contract leaves open whether V1 leads/tasks are imported in Phase 1; migration remains deferred until separately authorized V1 DB access.

## Today personal scope and Field Activity dependency

The signed contract’s Today acceptance says an Admin, Manager and Member each see their own day. The preserved root Web prototype also contains Admin/Manager team-status panels. The current user instruction confirms personal Today for all three roles, so the Today API and page use only the authenticated person’s assignments and owned-lead follow-ups. No Team Today panel was added; request written client clarification before treating the prototype team panel as a required Today view.

Today reads persisted personal Attendance and FieldVisit activity; it does not infer a visit schedule, timestamp or location. Planned visits, office attendance and working sessions are implemented in the Field Activity API. The Today screen's field visit creation/check-in flow remains outside the Today UI.

The requested `references/updated-v101/` directory is absent in this checkout. Original root-level V101 files remain unchanged and were used for this continuation; a newer reference must be supplied before any further differences are resolved.

## Field Activity clarifications and scope conflicts

| Topic | Evidence found | Current safe behavior / clarification |
|---|---|---|
| Field Activity team scope | Signed Phase 1 contract requires a Manager team map; V101 Web shows Manager team cards/map and V101 Mobile shows Manager Live map. | Resolved from signed scope: Admin sees active field-based Members organization-wide; Manager sees active direct-report field-based Members only. Member remains limited to own record. Map tiles remain unavailable pending provider selection; recorded coordinate routes are shown. Admin-only exports/configuration remain restricted. |
| Office radius and grace | V101 annotations specify 120 m office radius and late after reporting time plus 30-minute grace; signed contract specifies a 200 m radius for office and site check-ins. | Signed contract takes precedence: office and site check-in use 200 m. New migration updates the Office configuration/default to 200 m and Admin can no longer override it. Grace remains 30 minutes by prototype default; confirm whether it applies to every Member or must be assigned. |
| Customer radius | V101 lead/check-in annotations and contract specify 200 m. | Site check-in uses 200 m; outside requires a reason. Confirm whether the customer's saved pin must be compulsory for all lead types (current API requires it). |
| GPS cadence | Contract acceptance says no route gaps over 15 minutes; references do not define a sampling interval. | Configurable development default is 60 seconds. Confirm approved cadence/battery policy before release. |
| Stop detection | V101 says 10+ minutes in one place with no customer within 200 m but does not specify stationary-distance tolerance or GPS-drift handling. | Server detection uses configurable `FIELD_STOP_RADIUS_METERS` with a 50 m development default; a GPS gap over 15 minutes breaks a cluster. Confirm stationary radius and jump/accuracy policy before release. |
| Visit outcomes and follow-up cadence | V101 Mobile uses Met / Partly met / Not met and example next-step cadences. Existing Phase 1 schema has TECHNICAL_AGREEMENT / READY_FOR_PROPOSAL / NEUTRAL / CUSTOMER_UNAVAILABLE / NEGATIVE / OTHER. | API currently uses existing schema enum. Confirm canonical outcome labels and stage/outcome-to-follow-up cadence before automating next-step dates. Caller-supplied optional follow-up date creates a LeadFollowUp. |
| Visits triggered by geofence | V101 describes a visit starting at site check-in or on entering 200 m and ending at checkout or leaving it. | Current API supports explicit check-in/out only; automatic GPS-radius transitions need device/geofence lifecycle rules and are pending. |
| Location privacy/retention | Prototype limits tracking to Start my day → End my day and route visibility to the Member and Manager. No retention duration is provided. | Lifecycle and access are enforced; data-retention duration/purge and final disclosure text need client confirmation. |
| Map provider | V101 mentions Google Maps or Mappls; no credentials/configuration or tile/license selection is present. | Map integration boundary is present. Admin page displays real coordinates and reports map unavailable; no paid key or third-party tiles added. Confirm provider and local development configuration. |
| Media and report samples | The repository has no sample Field Day/Attendance/Site Visit report files. | Private local media upload/list/download, native photo/voice capture/upload/playback and Admin XLSX/PDF day report endpoints are implemented from available saved fields and V101. Physical-device validation is pending. Confirm report columns against supplied samples. |

The updated V101 directory remains absent. Only the preserved original Web/Mobile HTML and signed contract were inspected; no claim is made that the implementation includes newer client corrections.
# Business parameter decisions still required (review 2026-12-11)

- The signed contract requires parameter changes to re-score every lead. Industrial and TEaaS Admin rubric configuration and transactional rescore are implemented using the confirmed V101 formulas. Remaining acceptance limits are browser verification and failure-injection coverage; this clarification is closed as an implementation gap.
- V101 defines inclusive price effective dates, latest effective-from winning overlaps, and fallback to the latest prior record for gaps. Confirm whether historical lead calculations use the price effective on the lead/calculation date or always use current prices when re-scored.
- Follow-up examples omit Won and Lost. Confirm whether these stages disable cadence or have a configured interval.
- Pending cadence behavior is explicit for this implementation: an Admin cadence change must not move existing pending follow-ups; completed history remains intact. Any future rescheduling behavior requires a separate client confirmation.
- Confirm the Retail price-list lookup key. The current model has business type, cylinder, and brand, while the existing calculation selects by cylinder type only. V101 sample prices/margins are illustrative and are not approved defaults.
- `references/updated-v101/` is unavailable in this checkout; only the original Web/Mobile prototypes were reviewed.

## Office and Settings decisions still required (review 2026-12-12)

- V101 names a General Settings tab but the supplied material does not define its editable Phase 1 keys, allowed values or consuming services. The current Settings route links to the confirmed Office and Reporting Timings controls. Provide the exact General settings before additional MySQL configuration is added.
- V101 Reporting Timings mentions an applies-from date, history and notification. Confirm effective-date, historical-change and notification behavior before extending the current per-user timetable model or dispatching messages.
- The existing weekday mask uses Monday as bit 0 and the schema default 31 means Monday-Friday. Confirm whether this matches the client's intended assignment and whether unscheduled-day check-ins should remain permitted without a Late label. Current behavior allows check-in and avoids marking it Late; no penalty or overtime is inferred.

## Lead import and export decisions (review 2026-12-12)

- V101 Lead form fields specify a case-insensitive company-name duplicate check on save with an open-existing link. The signed contract also requires Excel import and CSV download for all three Phase 1 Lead types. Import preview and create endpoints reject duplicate company names within the same Lead type and return an existing-record reference only when the actor can view it. V101 does not state whether the duplicate check spans other Lead types; the implementation checks within the selected type pending client confirmation.

## Authentication and remaining access definitions (review 2026-12-12)

- Web sign-in is company Zoho email plus Grid password with forgot-password. The contract assigns mobile OTP to mobile authentication and does not specify a Web OTP flow. The Web login/session flow is implemented; password recovery endpoints and delivery are absent. No email provider or delivery authorization is configured, so recovery remains blocked pending an approved delivery channel and configuration.
- The signed contract calls for six access levels but does not define their labels or meaning. Keep action permissions separate from OWN/TEAM/ALL record visibility until the client supplies these definitions.
- General Settings is named in V101, but editable Phase 1 keys and behavior remain undefined; do not add speculative settings.
- Lead duplicate checks are case-insensitive within each type. Whether duplicates should be detected across Industrial, Retail and TEaaS remains unconfirmed.
