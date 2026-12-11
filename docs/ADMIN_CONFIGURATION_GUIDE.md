# Admin configuration guide

This guide reflects the current checkout on 2026-12-11. Admin setup is web-only. Use synthetic local records only. Local development API is `http://127.0.0.1:5000/api/v1`; web is `http://localhost:3000`.

## Available configuration routes

- `/admin/users` — Users, role/office/manager assignment and status.
- `/admin/masters` — Plant Types, Equipment, Fuels and plant/equipment mappings.
- `/admin/priority-parameters` — Industrial scoring rubric, plus LPG Price Basis configuration.
- `/admin/teaas-scoring` — TEaaS scoring rubric.
- `/admin/offices` — offices and reporting schedules.
- `/admin/system-activity` — Admin-only audit feed.

Follow-up cadence and Retail pricing are Admin-only configuration sections on Priority Parameters. Retail V101 sample rows are illustrative only; enter only approved business prices/margins.

## Industrial and TEaaS scoring

The Industrial rubric is on `/admin/priority-parameters`; TEaaS has its own page at `/admin/teaas-scoring`. The forms read actual server configuration, including confirmed V101 defaults where a database rubric has not yet been saved. Save validates descending thresholds, point caps, and total category weightage of 100. Saving a changed rubric automatically re-scores active, non-deleted leads of that type in one database transaction. Earlier calculation snapshots remain in history. An unchanged configuration returns without re-scoring. The scoring APIs are Admin-only:

- `GET /api/v1/leads/scoring-parameters/INDUSTRIAL`
- `PATCH /api/v1/leads/scoring-parameters/INDUSTRIAL`
- `GET /api/v1/leads/scoring-parameters/TEAAS`
- `PATCH /api/v1/leads/scoring-parameters/TEAAS`
- `GET /api/v1/leads/scoring-parameters/{INDUSTRIAL|TEAAS}/history`

PATCH carries `{ rubric, expectedUpdatedAt? }`; include the returned `updatedAt` for updates to a saved rubric. The response reports `leadsRescored` and `outcome`. If any scoring update fails, the configuration and score snapshots roll back together.

## Price Basis, fuel history and Retail Price List

The authenticated, Admin-only endpoints are `GET/POST/PATCH /leads/pricing-parameters`, `GET/POST/PATCH /leads/fuel-prices`, and `GET/POST/PATCH /leads/retail-prices`. The Priority Parameters page provides create/edit/history forms for these records. Effective dates are strict `YYYY-MM-DD`, inclusive, same-day ranges are valid, and reversed ranges are rejected. Overlaps are allowed with latest effective-from winning; a gap falls back to the latest prior record, as specified by V101. Updates preserve old calculation snapshots. Effective configuration changes append a new calculation for matching active, non-deleted leads; future-dated records are recalculated when they become effective. Values use Prisma Decimal and calculation Decimal.js. The Retail formula uses the lead offered discount; the Admin discount column is persisted as configured. Retail business type/brand remain metadata because the confirmed current engine lookup key is cylinder type.

## Local accounts and data safety

Use credentials already configured in ignored local `backend/.env` and local synthetic test-account files. Do not copy credentials or tokens into tracked documentation or command output. Before any database write, verify the local target is `grid_v2`; do not reset it. Authenticated tests changed both rubric rows and restored the confirmed defaults; no migration was required.

## Verification boundary

Admin and Manager/Member API behavior was authenticated locally; both non-Admin roles were denied GET/PATCH for each rubric. Browser rendering, responsive, console and network acceptance remain Pending because no browser host was available. See the business-parameter workbooks and manual guides under `docs/testing/` for reproducible cases and expected formula values.


## Follow-up cadence

The authenticated Admin-only endpoints are `GET /api/v1/leads/follow-up-parameters` and `PUT /api/v1/leads/follow-up-parameters`. The GET endpoint returns all 27 lead-type/stage cells. PUT requires the complete matrix, with each combination exactly once. Enabled intervals must be whole days from 1 to 3650; a disabled row can be left blank. Existing seed cadence values are preserved. Won and Lost have no inferred defaults.

Each changed save is written transactionally to the existing `FollowUpParameter` model and logged through System Activity. Saving does not move any existing pending due date or alter completed history. New lead creation, stage changes and follow-up completion read the current saved interval. A row lock prevents multiple open follow-ups per lead. Duplicate reminders with the same task, timestamp, channel and recipient reuse the existing TaskReminder. The app uses the existing scheduler.
