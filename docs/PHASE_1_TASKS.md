# Phase 1 tasks

Signed Phase 1 scope: Today, Dashboard, Tasks, three lead types (Industrial, Retail Business, SaaS/TEaaS), follow-ups, Field Activity, Admin Priority Parameters, Admin Masters, Users & Permissions, Offices, Reporting Timings, Settings, System Activity and Trash. The contract excludes Proposal Builder from Phase 1 and makes Admin setup web-only. See `CONTRACT_SCOPE_EXTRACTED.md`; prototype screens that belong to Phase 2 are recorded in `CLIENT_CLARIFICATIONS.md`.

## Dashboard delivery notes

The Dashboard is implemented at `/dashboard` with `GET /api/v1/dashboard/summary` and `GET /api/v1/dashboard/operations`. Its supported date ranges, metric definitions, permission scopes, CSV behavior and schema limitations are recorded in `DASHBOARD_KPIS.md`. No migration was required. General Reports & Analytics, People and Leave remain Phase 2 and are not implemented from prototype presence alone. The separate Field Activity day report is a Phase 1 Field Activity deliverable; see `REPORT_SCOPE_MATRIX.md`.

## Dashboard acceptance tasks

- [x] Read-only summary and operations endpoints with date presets and inclusive custom IST dates.
- [x] Admin organization, Manager team, and Member/custom own-record scope; Dashboard permission enforced in the guard and service.
- [x] Counts and current-state pipeline derived from existing leads, stage history and latest calculation records.
- [x] Task/follow-up counts, attendance rows, visit counts and exact savings totals from existing models.
- [x] Retail margin omitted from non-Admin API response, UI and CSV.
- [x] Drilldown filters on lead, task and follow-up list routes; corresponding backend scoping for lead/task list queries.
- [x] Responsive Dashboard date selector, charts, lists, empty/error states and CSV export.
- [x] Unit tests for dates, permission scope, duplicate stage events, exact decimals, margin protection, multi-assignee tasks, soft-deleted leads and attendance/visit records.
- [x] Authenticated live API smoke test; 73 assertions passed for Admin, two Managers and two Members, with synthetic data cross-checks.
- [x] Manual workbook, CSV and guide updated in `docs/testing/` with executed checks distinguished from pending cases.
- [ ] Authenticated browser interaction, responsive layout, CSV download, console and Network checks remain pending because the browser access host is unavailable.

## Today module completion and verification

- [x] Personal token-derived Today scope for Admin, Manager and Member; no caller-supplied owner/assignee filter.
- [x] Asia/Kolkata day boundaries and personal task, owned-lead follow-up, reminder, attendance and saved-visit data.
- [x] Summary counts and chronological timeline use persisted records; soft-deleted tasks/leads are excluded where applicable.
- [x] Task and lead drilldowns omit inaccessible links/data; Retail margin is not selected or returned.
- [x] Task completion and follow-up completion enforce caller scope before mutation.
- [x] Web Today page has actions, loading/error/empty states and an unavailable Field Activity/planned-visit message.
- [x] 48 backend tests and 42 authenticated API assertions passed; frontend typecheck/build, mobile typecheck and Prisma checks passed.
- [x] `docs/testing/TODAY_TESTING.xlsx`, CSV fallback, and manual guide generated with unexecuted browser cases left Pending.
- [ ] Browser visual/responsive/console/network checks; browser host unavailable during this pass.
- [ ] Native Today on Android/iOS and Field Activity workflows remain outside this web/API completion pass and are still outstanding Phase 1 dependencies.
- [ ] Today does not provide planned-visit actions; scheduling is available through the separate Field Activity API, with native and browser workflow verification still pending.

The Today route remains short of full acceptance until the Pending browser/manual cases pass. Use `docs/testing/TODAY_MANUAL_TESTING.md` for local URLs and safe account instructions.

## Field Activity implementation and acceptance

- [x] Additive MySQL migrations for field-based Members, session lifecycle, GPS metadata and planned visits; local target `grid_v2` verified and migration status up to date.
- [x] Separate working-day sessions and office attendance with saved office radius/reporting schedules and Admin office settings.
- [x] Planned visit and customer visit API lifecycle, owner/Manager/Admin route scope, visit activities/follow-ups, and date-filtered attendance/visit history.
- [x] GPS batch idempotency, persisted acknowledgement IDs, sequence conflict rejection, recorded route distance, no-signal status and configurable unplanned-stop detection.
- [x] Private local visit media upload/list/download with signature and size checks; Admin overview and XLSX/PDF day reports.
- [x] Admin organization-wide and Manager direct-report Web monitor; role-scoped route/config APIs; Expo explicit Start/End day, background task, SQLite retry queue, office attendance, planned visits and customer site check-in/out/outcomes.
- [x] Field Activity coverage: 60 backend tests across the related feature suites and 49 authenticated API assertions passed, including Manager direct-team overview and four Admin overview KPI comparisons against MySQL; backend build, frontend typecheck/build, and Prisma validation passed.
- [x] Generated Field Activity, Attendance, Site Visit and Mobile GPS workbooks, CSV alternatives, detailed manual guides and synthetic test-data instructions.
- [x] Authenticated Admin and Manager overview scope; Admin-only report permissions, XLSX/PDF signatures and private media owner/foreign-Member access were verified.
- [ ] Browser visual/responsive/console/network/download testing is blocked because the browser access host and native pipe are unavailable.
- [x] Native camera/photo capture, voice recording/upload and authorized playback UI added to the Member Field Activity screen.
- [ ] Device-level camera/microphone/media, attendance, visit and offline GPS tests remain outstanding on Android and iOS.
- [ ] Confirm 50 m stationary-radius and 60-second cadence development defaults; select/configure a map provider.
- [ ] Road-network distance/travel duration and automatic geofence visit transitions remain unimplemented; confirm if these require additional approved scope/data.

Field Activity remains IN PROGRESS until the Pending acceptance cases are run and client clarifications are resolved. See `docs/testing/FIELD_ACTIVITY_MANUAL_TESTING.md`, `docs/testing/FIELD_ACTIVITY_TEST_DATA.md`, and the four Field Activity workbooks.
# Admin business parameters — current acceptance state

- [x] Source-based gap matrix and scoring rules documented from signed Phase 1 scope, V101, seed rows and current calculation code.
- [x] Six module-specific testing workbooks and CSV/manual fallbacks generated; cases remain Pending unless actually executed.
- [x] Industrial/TEaaS scoring parameter Admin CRUD and backend-driven configurable scoring; authenticated local API persistence and formula checks passed. Browser acceptance pending.
- [x] Contract-required transactional automatic re-scoring; authenticated 4 Industrial/2 TEaaS lead update and audit/snapshot retention passed. Injected failure/rollback test remains pending.
- [ ] Follow-up cadence Admin CRUD and full scheduling verification.
- [ ] Retail Price List Admin CRUD and complete margin confidentiality verification.
- [ ] Price Basis effective-date history UI/edit and retroactive calculation policy verification.
- [ ] Authenticated API, browser and full regression acceptance for these parameter surfaces.
