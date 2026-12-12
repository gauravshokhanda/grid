# Trash manual testing

Web: http://localhost:3000/trash  
API: http://127.0.0.1:5000/api/v1/trash

Use the verified local `grid_v2` database and synthetic accounts/records only. Do not reset the database, delete existing records or invent a retention period.

## Cases

- Search by record label and ID; filter by Lead/Task, inclusive deletion dates in IST, and deleted-by user as Admin. Confirm pagination and deleted-by details.
- As Member, restore a permitted own record. Confirm it returns to active lists with its data and history intact. Try a foreign record ID and altered deleted-by query; neither should widen access.
- As a custom role, test TRASH View and Restore separately under the configured visibility. Confirm direct API calls enforce the same grants.
- Confirm only Admin can permanently delete. Use only an isolated synthetic disposable record, inspect dependencies first, delete that exact record, then verify its row is gone and its audit event remains.
- Attempt restore/delete when the source row is missing or dependencies reject the operation. Confirm no partial changes occur.
- For a synthetic Task linked to a soft-deleted Lead, try restoring Task first. Confirm the API denies it without changing either row, then restore Lead and retry Task.

All browser and unexecuted cases stay Pending in `TRASH_TESTING.xlsx` and CSV. Permanent deletion cases must never target existing client data.

Executed API evidence: Admin Activity/Trash checks passed 72/72, including IST/deleter filters, query-tampering protection, dependency counts and permanent deletion of one synthetic Task with retained audit details. Dynamic-role checks passed 62/62, including scoped Trash View/Restore, view-only restore denial and cross-user denial. See `.tmp/admin-verification-evidence.json` and `docs/testing/roles-api-results.json`. Lead dependency/media preservation and browser checks remain Pending.
