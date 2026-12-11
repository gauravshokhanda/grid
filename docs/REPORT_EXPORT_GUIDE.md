# Report export guide

## Current Phase 1 export

The only report export in the confirmed Phase 1 scope is the Admin Field Activity day report:

- XLSX: `GET /api/v1/field-activity/admin/report.xlsx?date=YYYY-MM-DD&officeId=<optional-office-id>`
- PDF: `GET /api/v1/field-activity/admin/report.pdf?date=YYYY-MM-DD&officeId=<optional-office-id>`

Both require a valid authenticated Admin session and use the same Asia/Kolkata date and optional office filter as the Field Activity Admin overview. Files are generated from saved MySQL records. The XLSX has summary, team day, visit log and flags worksheets; the PDF has summary, team day and visit log sections. Their API/file-signature and permission checks are recorded in `docs/TESTING_REPORT.md` and the Field Activity test artifacts.

## Phase 2 Reports & Analytics

The V101 Reports screen shows XLSX, CSV and PDF controls, while the signed contract's Phase 2 wording specifies Excel/CSV downloads. PDF scope, workbook columns/styles, PDF pagination, exact formulas and role visibility require client clarification. No general report export API exists yet. Do not treat prototype sample data as valid production output or rename CSV content with an `.xlsx` extension. The matrix records every identified chart and its unresolved export contract.
