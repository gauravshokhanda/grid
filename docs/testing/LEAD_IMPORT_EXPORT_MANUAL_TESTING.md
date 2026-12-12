# Lead import and export manual testing

## Local pages and API

- Industrial Leads: `http://localhost:3000/leads/industrial`
- Retail Business Leads: `http://localhost:3000/leads/retail`
- TEaaS Leads: `http://localhost:3000/leads/teaas`
- API base: `http://localhost:5000/api/v1`

## Import workflow

1. Sign in with an Admin or a custom role that has View and Import for the selected Lead type.
2. Download that type’s Excel template from the grid. Keep the exact header row. Use the field formats in the template: equipment/cylinder collections are JSON arrays; master lookups use active IDs.
3. Add synthetic test rows only. Include company name and verify required nested fields, numbers, email, quantity, equipment/master mappings and long text.
4. Upload the `.xlsx` file. Review the preview, row errors and duplicate links before committing.
5. Confirm successful records appear in the selected grid and detail page with the existing calculation and priority output. Confirm rejected rows do not create records.
6. Test a duplicate company name with different letter casing in the same Lead type. It should be rejected and show an existing Lead link only when the actor can view that Lead. The cross-type duplicate rule needs client confirmation.
7. Confirm the actor, created Lead and import batch appear in Admin System Activity.

## Export workflow

1. Apply search, stage and priority filters, then select a sort column and direction.
2. Export CSV. Compare the CSV rows with the filtered grid and confirm only visible records and authorized columns are present.
3. Repeat with own, team and all scopes for Admin, Manager, Member and custom roles. Try direct export API requests with missing or revoked Export permission.
4. For Retail, verify Admin export contains the authorized margin column. Verify Manager, Member and custom role exports contain neither margin headings nor margin values.
5. Test commas, quotes, newlines, formula-like text and negative numeric values in synthetic fields.

## Grid workflow

1. Search by company, city and contact; filter by stage and priority; move between result pages.
2. Sort each displayed data column both ways. Compare computed savings, quantities, deal value, score, priority and follow-up with the Lead detail page.
3. Confirm the layout and labels against the immutable `references/Grid V101 - Web.html` at desktop width.

## Safety and status

- Use synthetic records only. Do not edit, merge or delete existing client Leads while testing.
- Confirm a failed/duplicate row leaves existing records unchanged.
- The repeatable API smoke script creates unique synthetic Leads, soft-deletes them after verification, and removes its temporary user, role and session: `node docs/testing/run-lead-import-export-api-checks.cjs`.
- `LEAD_IMPORT_EXPORT_TESTING.xlsx` and `.csv` distinguish completed evidence from Pending checks. Browser visual review, full per-column sorting and complete multi-role scope matrix remain Pending.
