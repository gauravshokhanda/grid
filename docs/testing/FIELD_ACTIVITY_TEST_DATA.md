# Field Activity synthetic test data

The only supported dataset for these cases is the local synthetic run `GRIDV2-DASHBOARD-UAT-20261211` in the verified development database `grid_v2`. Do not run the seed or API scripts against production or a shared client environment.

## Repeatable baseline

Run `node docs/testing/seed-dashboard-test-data.cjs` from the repository root after confirming `backend/.env` targets local `127.0.0.1:3306/grid_v2`. It reuses named synthetic records and does not reset the database. It provisions two synthetic Managers, three synthetic Members in two teams, one synthetic field office, eight leads (4 Industrial, 2 Retail, 2 TEaaS), four tasks (two open, one in progress, one completed; two overdue; one multi-assignee), three attendance rows and three saved visit rows. Only Member A is explicitly set as field-based and assigned to the synthetic office. The three attendance/visit rows support Dashboard/Today fixture tests; they must not be interpreted as three field-based Members.

Lead site pin and synthetic office center: latitude `17.0000000`, longitude `78.0000000`. Member A's Industrial customer pin: latitude `17.0005000`, longitude `78.0005000`. The signed contract office and customer radius is 200 m.

## Field Activity API run expected values

`node docs/testing/run-field-activity-api-checks.cjs` uses the synthetic `.test` accounts stored in ignored `.tmp/dashboard-test-accounts.json`. It runs only against the local API and resets only Member A's named same-day synthetic attendance checkout fields to allow the repeatable check-in/out workflow.

Per successful invocation, expected checks include:

- Field Activity Admin overview: exactly 1 explicitly field-based synthetic Member in the baseline dataset; Manager and Member overview calls return 403.
- Office attendance: one existing daily Attendance row remains one row; check-in/check-out timestamps are saved and repeated checkout preserves the first timestamp.
- Planned/site visit: one new PlannedVisit and one new closed FieldVisit linked to Member A's accessible Industrial lead; one follow-up is created by checkout. Re-running creates a new planned/site visit test pair rather than deleting old history.
- GPS: two unique points are acknowledged for the session. Their points are at `(17.0005000, 78.0005000)` and `(17.0006000, 78.0006000)`; the segment is about 15.386 m and rounds to 15 m. The generated timestamps are less than 15 minutes apart, so this pair alone must not create a 10-minute stop. Replays of the same client event IDs insert zero additional rows.
- Route history includes both points from the current invocation plus any earlier persisted points for that session. This avoids assuming a clean database or deleting historical synthetic rows.
- Report files must begin with ZIP/XLSX signature `PK` and PDF signature `%PDF`; Manager and Member downloads return 403. Manager and Member office-configuration reads return 403.
- Media test uploads a 4-byte JPEG-signature fixture to the closed synthetic visit, verifies the attachment appears in the owner's visit media list, downloads the identical bytes as its owner, and expects a foreign Member to receive 404. This is synthetic test content, not a real photo.

The Admin overview displays persisted history, so its total visit count and total route distance may grow across repeated API runs. Compare the per-run deltas above, not a hard-coded organization-wide total. The workbook records only observed API results as Pass; browser and device cases remain Pending.
