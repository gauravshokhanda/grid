# Admin configuration guide

This guide reflects the current checkout on 2026-12-11. Admin setup is web-only. Use synthetic local records only. Local development API is `http://127.0.0.1:5000/api/v1`; web is `http://localhost:3000`.

## Available configuration routes

- `/admin/users` — Users, role/office/manager assignment and status.
- `/admin/masters` — Plant Types, Equipment, Fuels and plant/equipment mappings.
- `/admin/priority-parameters` — Industrial scoring rubric, plus LPG Price Basis configuration.
- `/admin/teaas-scoring` — TEaaS scoring rubric.
- `/admin/offices` — offices and reporting schedules.
- `/admin/system-activity` — Admin-only audit feed.

Follow-up Parameters and Retail Price List do not have configuration routes yet. Do not treat editing seed files as a runtime configuration workflow. Retail price/margin sample rows in V101 are illustrative only and must not be entered as approved business data without confirmation.

## Industrial and TEaaS scoring

The Industrial rubric is on `/admin/priority-parameters`; TEaaS has its own page at `/admin/teaas-scoring`. The forms read actual server configuration, including confirmed V101 defaults where a database rubric has not yet been saved. Save validates descending thresholds, point caps, and total category weightage of 100. Saving a changed rubric automatically re-scores active, non-deleted leads of that type in one database transaction. Earlier calculation snapshots remain in history. An unchanged configuration returns without re-scoring. The scoring APIs are Admin-only:

- `GET /api/v1/leads/scoring-parameters/INDUSTRIAL`
- `PATCH /api/v1/leads/scoring-parameters/INDUSTRIAL`
- `GET /api/v1/leads/scoring-parameters/TEAAS`
- `PATCH /api/v1/leads/scoring-parameters/TEAAS`
- `GET /api/v1/leads/scoring-parameters/{INDUSTRIAL|TEAAS}/history`

PATCH carries `{ rubric, expectedUpdatedAt? }`; include the returned `updatedAt` for updates to a saved rubric. The response reports `leadsRescored` and `outcome`. If any scoring update fails, the configuration and score snapshots roll back together.

## Existing Price Basis API

The authenticated, Admin-only endpoints are `GET /leads/pricing-parameters`, `GET /leads/pricing-parameters/current` and `POST /leads/pricing-parameters`. They use the existing Prisma Decimal fields and audit creation. The current page is `/admin/priority-parameters`; the add form accepts effective-from and optional effective-to. The backend validates exact `YYYY-MM-DD` calendar dates and rejects a reversed range. There is no edit endpoint. Do not modify historical rows directly. Prototype overlap precedence and gap fallback are not yet implemented; historical lead recalculation behavior remains unimplemented.

## Local accounts and data safety

Use credentials already configured in ignored local `backend/.env` and local synthetic test-account files. Do not copy credentials or tokens into tracked documentation or command output. Before any database write, verify the local target is `grid_v2`; do not reset it. Authenticated tests changed both rubric rows and restored the confirmed defaults; no migration was required.

## Verification boundary

Admin and Manager/Member API behavior was authenticated locally; both non-Admin roles were denied GET/PATCH for each rubric. Browser rendering, responsive, console and network acceptance remain Pending because no browser host was available. See the business-parameter workbooks and manual guides under `docs/testing/` for reproducible cases and expected formula values.
