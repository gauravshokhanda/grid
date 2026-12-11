# Price Basis manual testing

**Web:** http://localhost:3000  
**API:** http://127.0.0.1:5000/api/v1

Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. Tests below are Pending until run.

## PR-PB-01 — Effective date inclusive boundaries

- Role: Admin
- Preconditions: Rows available for adjacent dates.
- Test data: From 2026-01-01 through 2026-01-31 inclusive.
- Steps: Query calculation on both boundary dates and next date.
- Expected: From/to dates are inclusive; next period selected after end.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## PR-PB-02 — Overlap latest start wins

- Role: Admin
- Preconditions: Overlapping synthetic records in isolated DB.
- Test data: Two dates with overlapping ranges.
- Steps: Request effective price during overlap.
- Expected: Record with latest effective-from date wins.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## PR-PB-03 — Gap fallback

- Role: Admin
- Preconditions: Prior row and a gap exist in isolated DB.
- Test data: A date after prior period and before next.
- Steps: Request effective price within gap.
- Expected: Latest record before gap is selected, per V101.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## PR-PB-04 — Decimal accuracy

- Role: Admin
- Preconditions: Admin price API available.
- Test data: Decimal amounts with four fractional digits.
- Steps: Save and read values, then run calculation.
- Expected: Prisma Decimal precision is preserved; no binary-float drift.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## PR-PB-05 — Invalid interval rejection

- Role: Admin
- Preconditions: Admin price API available.
- Test data: effectiveTo earlier than effectiveFrom.
- Steps: Submit invalid date range.
- Expected: Request rejected; no row or audit event is created.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## PR-PB-06 — Admin only

- Role: Manager / Member
- Preconditions: Valid non-Admin sessions.
- Test data: GET and POST price configuration.
- Steps: Call endpoints as Manager and Member.
- Expected: 403/denied; no pricing configuration payload.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.