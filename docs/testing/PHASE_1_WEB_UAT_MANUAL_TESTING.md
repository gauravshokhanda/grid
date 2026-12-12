# Phase 1 Web UAT guide

Use `PHASE_1_WEB_UAT.xlsx` and the matching CSV. Unexecuted cases remain Pending. Record tester, date, actual result and evidence in the workbook.

## Local URLs

- Web: http://localhost:3000
- API: http://localhost:5000/api/v1
- Health: http://localhost:5000/api/v1/health

## Acceptance steps

1. Confirm the local client-owned MySQL target is `grid_v2`; use authorized synthetic test accounts.
2. Sign in separately as Admin, Manager, Member and each client-approved custom role.
3. Execute every Pending row using its preconditions and steps. Include direct page/API attempts and record-scope checks.
4. Use synthetic records only. Permanent deletion must use a newly created disposable synthetic record; never select existing client data.
5. Verify Retail margin appears only to Admin across pages, API, exports, audit and Trash.
6. Compare browser interactions/layout against the immutable V101 Web reference. Record viewport and screenshots.
7. Mark Pass only after observing the expected result. Use Blocked only for an actual client/provider dependency; otherwise leave Pending.
8. Record failed network requests, console errors, loading/error behavior and rerun affected cases after fixes.

This checklist does not declare Phase 1 complete. See `docs/PHASE_1_REQUIREMENT_MATRIX.md` and `docs/TESTING_REPORT.md` for current evidence and blockers.
