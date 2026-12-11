# Report definitions and scope

The signed contract places Reports & Analytics in Phase 2. The report concepts found in the V101 screen and the missing specifications are catalogued in `REPORT_SCOPE_MATRIX.md`; no general Reports endpoint/page is implemented by this scope reconciliation.

## Existing Phase 1 Field Activity day report

This is a Field Activity feature, not the general Reports module. Existing authenticated Admin endpoints:

- `GET /api/v1/field-activity/admin/overview?date=YYYY-MM-DD&officeId=...`
- `GET /api/v1/field-activity/admin/report.xlsx?date=YYYY-MM-DD&officeId=...`
- `GET /api/v1/field-activity/admin/report.pdf?date=YYYY-MM-DD&officeId=...`

Date filters use the `Asia/Kolkata` business day; office filtering is optional. All formats use the same filtered overview result. XLSX contains summary, team day, visit log and flags. PDF contains summary, team day and visit log. The detailed current saved fields and limitations are documented in `FIELD_ACTIVITY_ARCHITECTURE.md` and `API_SPECIFICATION.md`.

The report only presents persisted records. GPS distance is summed between captured points and is not road mileage. Travel duration/drive segmentation is not calculated; map tiles are unavailable without a configured provider. No client sample report files were found, so the current column layout is based on available records and the V101 design and awaits client comparison.

## Financial and cross-module calculations

No new financial formula is authorized by this document. Future Reports must reuse the authoritative lead calculation and price-basis-history logic, preserve decimal precision, define time basis and aggregation, exclude soft-deleted records as applicable, and restrict Retail margin to Admin at query and response/export boundaries. The exact V101 savings and LPG volume formulas are unresolved; see `REPORT_SCOPE_MATRIX.md`.
