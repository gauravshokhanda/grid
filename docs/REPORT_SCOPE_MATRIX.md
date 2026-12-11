# Reports scope matrix

## Scope decision

The signed contract is the source of truth: Phase 1 includes Today, Dashboard, Tasks, Leads and Field Activity; **Reports & Analytics is explicitly listed in Phase 2** as “Every report in the mockup, with filters and Excel/CSV download, using the price-basis history.” The V101 Reports screen therefore does not authorize building a general Reports module before Phase 1 acceptance and Phase 2 authorization. This matrix records the visible report concepts without treating them as Phase 1 work.

The only report-like deliverable confirmed in Phase 1 is the Field Activity day report, as part of the Field Activity feature already implemented. No standalone reporting module, new endpoint family, generalized report definitions, or report page is being added here.

## References inspected

- `references/Grid v2  Upwork contract scope (Phase 1 and Phase 2).pdf` and the extracted text at `docs/CONTRACT_SCOPE_EXTRACTED.md`.
- `references/Grid V101 - Web.html` and `references/Grid V101 - Mobile App.html` (preserved, read-only). The Web prototype contains a Reports & analytics screen and the contract puts all its reports in Phase 2.
- No `references/updated-v101/` folder or report Excel/PDF sample files are present in this checkout. The V101 reports screen uses sample data; it is not a client report sample or a source of authoritative financial formulas.

## Identified report concepts

For the V101 chart reports below, the mockup supplies a shared date range, State and Sales engineer filter row; chart/table switch; per-chart CSV; and whole-page Excel/PDF controls. It does not provide signed report column specifications, exact formulas, or real sample exports. The contract specifies Excel/CSV at the Phase 2 level; PDF appears as a prototype control, so its Phase 2 requirement needs confirmation. Data models below are likely source domains inferred from the labels, not an approved query contract. All these reports remain **Phase 2 — not implemented**.

| Report ID | Report name | Phase | Source reference | Required filters shown | Required columns / calculation rules | Export formats | Roles | Likely source models | Implementation status | Outstanding dependencies / clarification |
|---|---|---|---|---|---|---|---|---|---|---|
| RPT-01 | Leads created and won, by month | Phase 2 | V101 Web, Reports / Sales pipeline | Date range, State, Sales engineer | Monthly created and won counts; exact date fields and handling of reopened/multi-stage leads require confirmation. No row columns specified. | XLSX, CSV by contract; PDF control in prototype | Not specified for Reports; permissions must be confirmed | Lead, LeadStageHistory, User, lead-type extensions | Not implemented | Confirm created/won date authority, role scopes and row detail. |
| RPT-02 | Pipeline funnel | Phase 2 | V101 Web, Reports / Sales pipeline | Shared report filters | Leads reaching each stage and drop from previous stage. Stage attribution and denominator rules are unspecified. | XLSX, CSV; prototype PDF | Not specified | Lead, LeadStageHistory, LeadStage | Not implemented | Confirm stage-history vs current-stage method and conversion formula. |
| RPT-03 | Leads by current fuel | Phase 2 | V101 Web, Where the leads come from | Shared report filters | Lead counts by current fuel; source fields differ by lead type and require mapping. | XLSX, CSV; prototype PDF | Not specified | IndustrialLead, TeaasLead and related fuel/master data | Not implemented | Confirm lead-type inclusion and normalized fuel labels. |
| RPT-04 | Leads by plant type | Phase 2 | V101 Web, Where the leads come from | Shared report filters | Lead counts by plant type. Multi-plant leads may affect totals; counting rule is unspecified. | XLSX, CSV; prototype PDF | Not specified | IndustrialLead, plant/equipment records and masters | Not implemented | Confirm one-count-per-lead vs one-count-per-plant. |
| RPT-05 | Leads by source | Phase 2 | V101 Web, Where the leads come from | Shared report filters | Lead count/share by source among leads created in range; exact source coverage is unspecified. | XLSX, CSV; prototype PDF | Not specified | Lead and lead-type extensions | Not implemented | Confirm source taxonomy and missing-source bucket. |
| RPT-06 | Customer saving by stage | Phase 2 | V101 Web, Savings & impact | Shared report filters | Customer savings grouped by stage. Monetary basis, period, price-basis history selection and aggregation are unspecified. | XLSX, CSV; prototype PDF | Not specified; any Retail margin data must remain Admin-only | LeadCalculation, price-basis history, lead extensions | Not implemented | Confirm savings formula, historical price basis and role-level masking. |
| RPT-07 | LPG volume committed by won leads | Phase 2 | V101 Web, Savings & impact | Shared report filters | LPG volume for won leads. Units, annualization and treatment of tenure are unspecified. | XLSX, CSV; prototype PDF | Not specified | LeadCalculation and Industrial/TEaaS extensions | Not implemented | Confirm volume units, monthly/annual basis and won-date rule. |
| RPT-08 | Visits per month | Phase 2 | V101 Web, Field activity | Shared report filters | Monthly site-visit counts; timestamp/date field and planned-vs-completed treatment need confirmation. | XLSX, CSV; prototype PDF | Not specified; Field Activity organization view currently Admin-only | FieldVisit, User, Lead | Not implemented as a Reports chart | Confirm whether reports share Admin-only Field Activity policy or allow team roles. |
| RPT-09 | Visit outcomes | Phase 2 | V101 Web, Field activity | Shared report filters | Visit counts by outcome. Existing outcome enum differs from V101 wording and needs client confirmation. | XLSX, CSV; prototype PDF | Not specified | FieldVisit | Not implemented as a Reports chart | Confirm canonical labels, unknown outcome handling and role scopes. |
| RPT-10 | Visits by engineer | Phase 2 | V101 Web, Field activity | Shared report filters | Visit counts grouped by Member; duplicate/member attribution rules unspecified. | XLSX, CSV; prototype PDF | Not specified | FieldVisit, User | Not implemented as a Reports chart | Confirm permitted visibility across Managers and Admin. |
| RPT-11 | When visits happen | Phase 2 | V101 Web, Field activity | Shared report filters | Visit distribution by time; bucket size and check-in vs duration basis unspecified. | XLSX, CSV; prototype PDF | Not specified | FieldVisit | Not implemented as a Reports chart | Confirm timezone and time-bucket definitions. |
| RPT-12 | Vendors by item category | Phase 2 | V101 Web, Vendors & procurement | Shared report filters shown in Reports prototype | Vendor counts by item category. Vendor/item domain is Phase 2 and not present as implemented Phase 1 data. | XLSX, CSV; prototype PDF | Not specified | Vendor, Item (Phase 2) | Not implemented | Depends on Phase 2 Vendors and Item master. |
| RPT-13 | BOQ coverage | Phase 2 | V101 Web, Vendors & procurement | Shared report filters shown in Reports prototype | Coverage measure is not defined. | XLSX, CSV; prototype PDF | Not specified | BOQ/proposal, Vendor, Item (Phase 2) | Not implemented | Depends on Phase 2 Proposal Builder/vendor/item work and definition of coverage. |
| RPT-14 | Price spread between quotes | Phase 2 | V101 Web, Vendors & procurement | Shared report filters shown in Reports prototype | Quote price spread; item matching, tax, unit, date and price-basis rules are unspecified. | XLSX, CSV; prototype PDF | Not specified | Vendor quotes, Item and price history (Phase 2) | Not implemented | Depends on Phase 2 procurement models and approved comparison formula. |
| FA-01 | Field Activity day report | Phase 1 | Signed contract Field Activity; V101 Field Activity | Business date and optional office | Existing saved day summary, team-day records, visit log, attendance/session/GPS-derived available values and alerts. Recorded GPS distance is point-to-point, not road travel. | XLSX and PDF implemented; contract does not prescribe exact report file schema | Admin-only overview and export under current Field Activity implementation brief | Attendance, FieldSession, GpsPoint, FieldStop, FieldVisit, PlannedVisit, User, Office, Lead | Implemented and API-verified; manual browser/device acceptance pending | Client sample files absent. Map provider, stop tolerance/cadence and road travel duration remain unresolved. See `FIELD_ACTIVITY_ARCHITECTURE.md` and Field Activity testing workbook. |

## Candidate areas not separately specified as a report in the Reports screen

The following were requested as inventory candidates but do not appear as separately titled report charts in the V101 Reports screen. They are not authorized Phase 1 reports and must not be added based solely on Dashboard or module existence:

| Candidate | Scope finding |
|---|---|
| Industrial Lead pipeline | The report screen has a general pipeline funnel and general lead charts, not a separately specified Industrial-only report. Phase 2 pending. |
| Lead Follow-ups | No separately titled report or column/formula specification located. Phase 2 scope change/clarification required. |
| Task Management | No separately titled report or column/formula specification located. Phase 2 scope change/clarification required. |
| Team performance / Sales engineer performance | Visits by engineer is shown; broader performance scoring is not specified in the Reports screen. People is Phase 2. |
| Lead conversion | Created/won trend and funnel are shown; a distinct conversion-rate report/formula is not specified. |
| Retail Business Leads / SaaS/TEaaS pipeline | General charts may span leads, but distinct per-type report layouts/formulas are not specified. |
| Admin-only Retail margins | Retail margin is Admin-only under Phase 1 rules, but no dedicated margin report title/specification was found. Any future report must preserve Admin-only filtering across metadata, rows, aggregates and exports. |
| Office attendance | No separately titled attendance report is shown in this Reports screen. The Field Activity day report is a distinct Phase 1 deliverable. |

## Decision

Do not add `/reports`, general report APIs, new schema, report-specific workbook, or Phase 2 exports in this task. Preserve the existing Dashboard and Field Activity endpoints. Revisit the matrix when Phase 2 is authorized or the client provides a written scope change and report samples/definitions. The existing Phase 1 Field Activity day report remains covered by `docs/testing/FIELD_ACTIVITY_TESTING.xlsx`, its CSV and manual test guide.
