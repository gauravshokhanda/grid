# Phase 1 Web requirement matrix — final regression snapshot

Updated: 2026-12-12. Status describes current code/test evidence, not client acceptance.

| Requirement | Status | Evidence / remaining acceptance |
|---|---|---|
| Web login, logout, session refresh/revocation, inactive-user/API denial, dynamic permissions | Verified | Auth API 9/9; authenticated Chrome Admin session and direct Admin Roles route observed. Full browser auth workflow remains Pending. |
| Forgot/reset password | Blocked | No approved delivery provider/configuration; see CLIENT_CLARIFICATIONS.md. |
| Today personal scope, task/follow-up drilldowns, attendance KPIs | Verified | Today API 42/42; database KPI cross-checks passed. Browser/UAT Pending. |
| Dashboard role scopes, filters, Retail margin, operational and pipeline totals | Verified | Dashboard API 79/79; independent MySQL decimal aggregates match. Browser/UAT Pending. |
| Industrial, Retail, TEaaS lead grids, scope and APIs | Implemented | API scope/privacy checks passed; comprehensive in-browser page/form acceptance remains Pending. |
| Excel import and CSV export for all Lead types | Verified | Lead import/export API 16/16, including validation, filters/scope, and margin export controls. Browser file-picker and manual template checks Pending. |
| Tasks, calendar, follow-ups, reminders, comments, attachments | Verified | Admin API attachment coverage, Follow-up API 25/25, Today/Dashboard task scopes. UI interaction and V101 comparison Pending. |
| Attendance and Manager Field Activity scope/map | Verified | Field Activity API 49/49; map/provider and browser/device acceptance Pending. |
| Admin Users, custom Roles and Permissions, assignment/revocation | Verified | Roles API 62/62; Admin API 78/78; action grants and record visibility remain separate. Browser acceptance Pending. |
| Scoring rollback, priority boundaries, configuration and Masters | Verified | Backend Jest 30 suites/166 tests includes rollback, dependency and threshold unit cases; TEaaS-specific 44/45/69/70 boundaries added. Admin Masters API 50/50. DB-boundary acceptance beyond existing API runners Pending. |
| Offices and Reporting Timings | Verified | API checks 22/22. Browser/client acceptance Pending. |
| Additional General Settings | Blocked | V101 does not define Phase 1 keys or behavior; do not invent settings. |
| System Activity confidentiality and append-only API | Implemented | Admin audit API checks passed; attachment audit assertion included in Admin API 78/78. Full event/filter/detail UI regression and client acceptance Pending. |
| Trash restore, scope, dependencies and permanent deletion | Verified | Existing Trash API checks and synthetic Lead dependency API checks pass; FieldVisit history survives, dependent PlannedVisit is removed, Task relation is nulled and dependency audit is retained. Full UI acceptance remains Pending. Permanent deletion remains Admin-only. |
| Retail margin confidentiality | Verified | Dashboard API role checks and CSV checks; list/detail privacy assertions; Retail remains Admin-only in service policy. Full audit/Trash surface review Pending. |
| Web browser navigation, responsive layout, loading/errors, V101 comparison | Pending | Chrome CDP verified Admin Roles route and 390px no-overflow layout. A full authenticated SPA sweep was interrupted by refresh-endpoint throttling during test setup; manual V101 acceptance remains outstanding. |
| Contract's six named access levels | Blocked | Definitions remain client-owned; action and OWN/TEAM/ALL scope are kept separately configurable. |
| Cross-type Lead duplicate policy | Blocked | Current behavior checks duplicates within the selected type pending client decision. |
