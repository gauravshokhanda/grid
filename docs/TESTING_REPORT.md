# Final Regression & Bug Fixing — 2026-12-12

## Executed

- Backend Jest: 30 suites, 166 tests passed (baseline 162 plus four TEaaS priority-boundary cases).
- Backend production build, Frontend typecheck/build, Prisma schema validation and local migration status passed in this continuation. No schema change, reset or migration was made.
- Authenticated local API runners: Auth 9/9; Roles & Permissions 62/62; Admin Users/System Activity/Trash and attachment audit 78/78; Field Activity 49/49; Lead Import/Export 16/16; Dashboard 79/79; Today 42/42; Follow-up 25/25; Masters 50/50; Offices/Reporting Timings 22/22; synthetic Lead Trash dependencies 7/7. Total: 439/439 assertions.
- Dashboard API totals for Industrial fuel/savings, Retail margin, TEaaS GCal/savings, sales history, follow-ups, visits and attendance were cross-checked against MySQL using exact decimal totals. Admin/Manager/Member scopes and Retail CSV margin visibility were checked.
- Backend unit coverage includes failed scoring re-score rollback before audit, priority boundary cases, Trash dependency restore validation and permanent-delete dependency details. Synthetic API coverage also verifies Task restore denial while its Lead is deleted, restore order, permanent-delete counts, FieldVisit attachment retention, PlannedVisit cascade, Task relation cleanup and audit details.
- Chrome headless/CDP rendered the login screen, authenticated Admin Roles page and reported no page exception/failed request on that isolated route. At 390px emulated width, document width remained 390px. Full browser route/form/loading/error and V101 visual acceptance remains Pending; repeated hard reloads in an exploratory sweep triggered local refresh rate limiting and are not counted as passing.
- The 2026-12-12 Dashboard check runner had two test-only variable-name mistakes; corrected, reran, and all 79 assertions passed. No application calculation defect was found.

## Pending and blocked

- Client/browser UAT for all pages/forms, user roles and V101 comparisons is not complete. Do not declare Phase 1 accepted.
- Manual testing workbooks retain unexecuted cases as Pending. The consolidated workbook is `docs/testing/PHASE_1_WEB_UAT.xlsx` with CSV and manual guide alongside it.
- Blocked client clarifications: six access-level definitions, exact editable General Settings, cross-Lead-type duplicate policy, and approved Web password-reset delivery channel/configuration. Field Activity map/provider acceptance also remains external.
- System Activity/Trash full cross-surface Retail margin acceptance and full UI/client acceptance remain Pending.

## Safe test data

Local authenticated runners used disposable/synthetic test fixtures. No database reset, migration, existing-record purge, deployment or external provider action occurred. Test-only cleanup is documented in individual runners. Do not use existing records for permanent-delete acceptance.
