# Lead scoring and re-scoring rules

## Confirmed calculation rules

The following tables are present in the seed configuration and match the current Industrial scoring implementation. Scores are points summed across categories; priority is High at 70 or above, Medium at 45–69, otherwise Low.

| Category | Input bands and points |
|---|---|
| Industrial volume | LPG kg/month: ≥75,000 = 30; ≥50,000 = 25; ≥25,000 = 18; ≥10,000 = 10; positive = 4; missing/zero = 0. |
| Customer saving | ₹/month: ≥500,000 = 20; ≥300,000 = 16; ≥150,000 = 12; ≥50,000 = 7; positive = 3; zero/negative/missing = 0. |
| Fuel fit | Tyre oil = 15; FO = 13; LDO = 12; HSD/SKO = 10; coal/biomass = 5; unknown = 3; already gas = 0. |
| Contact quality | Decision-maker = 8; manager/engineer = 5; unknown = 2; add 4 for mobile and 3 for email, capped at 15. |
| Stage | New = 2; Contacted = 5; Qualified = 8; Site Survey = 12; Proposal Sent = 15; Negotiation = 18; Won = 20; On Hold = 3; Lost = 0. |
| TEaaS heat load | ≥3,000,000 kcal/month = 30; ≥1,500,000 = 25; ≥750,000 = 18; ≥300,000 = 10; positive = 4; otherwise 0. Remaining TEaaS categories use the Industrial saving/fuel/contact/stage rubric. |
| Retail | Monthly margin ≤₹10,000 = 0; ≥₹500,000 = 100; straight line and rounded between: `round((monthlyMargin − 10000) / (500000 − 10000) × 100)`. Priority uses the same 70/45 bands. |

Retail monthly margin is `Σ(quantity per month × (configured margin per cylinder − offered discount per cylinder))`. Retail margin is Admin-only and must be filtered on the backend across all response and export paths.

## Configuration and re-scoring behavior

The Admin rubric is stored as JSON in a dedicated `ScoringParameter` row per lead type (`factorKey=RUBRIC_CONFIG`); the existing legacy seed description rows are left intact. Confirmed V101 defaults are served when no rubric row exists. Admin pages are `/admin/priority-parameters` for Industrial and `/admin/teaas-scoring` for TEaaS. API routes are `GET/PATCH /api/v1/leads/scoring-parameters/{INDUSTRIAL|TEAAS}` and Admin-only `GET .../history`.

New and edited leads read the persisted rubric. Saving a changed rubric validates it, writes the setting, rescales every active non-deleted lead of that type, appends `LeadCalculation` and `CALCULATED` activity rows, and records before/after configuration plus affected count in `AuditEvent` within one Serializable transaction. Any calculation/database failure aborts the transaction; stale `expectedUpdatedAt` values are rejected. An unchanged saved rubric returns `NO_CHANGE` and does not produce duplicate snapshots.

Re-scoring uses the latest saved estimate inputs for score-only updates and preserves the latest estimate/financial fields when appending a snapshot, so Dashboard financial totals do not get replaced by nulls. Industrial and TEaaS leads without a prior estimate are scored from available values; missing size/saving contributes the configured empty points. Soft-deleted records are excluded; Won and Lost leads are included because the confirmed rubric defines their stage points. No follow-up cadence is changed by a score update.

Authenticated local verification changed and restored both rubrics against the synthetic `grid_v2` fixture population: 4 Industrial and 2 TEaaS active leads rescored on each change. The exact score/priority values matched confirmed default formulas after initial re-scoring corrected stale fixture scores. Historical calculation rows and audit events were retained. See `docs/TESTING_REPORT.md` for individual values and role assertions.

## Price and cadence effects

V101 specifies inclusive effective-from/effective-to boundaries, latest-start wins on overlap, open-ended periods, and fallback to the latest prior price for a gap. The create flow now accepts optional effective-to and the service validates exact calendar dates and non-reversed ranges. The current Industrial price lookup selects an active covering row for today only; overlap precedence and gap fallback are not complete. The contract says edits trigger rescoring, but whether price history edits recalculate older leads using historical or current prices is unspecified.

Follow-up cadence seed examples use days. Existing lead hooks use the saved cadence when a lead is created or its stage changes. No Admin editor is present, and the effect of a cadence edit on already scheduled follow-ups is not established. Keep existing scheduled rows and completed history intact until that policy is agreed.

## Test evidence

The scoring unit tests cover Industrial/TEaaS bands, configurable point changes, priority boundaries, and validation. Authenticated local API checks passed 25/25 assertions for Admin reads/updates, Manager/Member denial, active-lead rescoring, saved calculation snapshots, audit events, and restoration of confirmed defaults. Existing saved calculations were preserved. Injected transaction-failure rollback and browser flows remain Pending; consult `docs/testing/PRIORITY_PARAMETERS_TESTING_MANUAL_TESTING.md` and `TEAAS_PARAMETERS_TESTING_MANUAL_TESTING.md`.
