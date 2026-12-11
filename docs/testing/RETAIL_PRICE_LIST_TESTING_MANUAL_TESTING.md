# Retail Price List manual testing

**Web:** http://localhost:3000  
**API:** http://127.0.0.1:5000/api/v1

Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. Tests below are Pending until run.

## RE-RP-01 — Retail price entry CRUD

- Role: Admin
- Preconditions: Admin Retail price-list route/API available.
- Test data: Synthetic cylinder type and approved price/margin.
- Steps: Create/edit entry and reload history.
- Expected: Price, discount, margin and effective dates persist with audit.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## RE-RP-02 — Monthly margin formula

- Role: Admin
- Preconditions: Retail calculation fixture available.
- Test data: 10 cylinders/month; margin ₹150/cylinder; offered discount ₹20.
- Steps: Calculate the Retail lead.
- Expected: Margin is ₹1,300/month: 10 × (150 − 20).
- Actual: Not executed
- Status: Pending
- Severity: High
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## RE-RP-03 — Margin confidentiality

- Role: Manager / Member
- Preconditions: Non-Admin Retail lead and sessions.
- Test data: Synthetic retail line with margin.
- Steps: Call list/detail/dashboard/Today/export/audit/trash surfaces.
- Expected: Margin values and derived margin fields are absent everywhere.
- Actual: Not executed
- Status: Pending
- Severity: High
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## RE-RP-04 — Effective price lookup

- Role: Admin
- Preconditions: Two synthetic effective rows.
- Test data: Same cylinder, different dates.
- Steps: Calculate on dates on either side of change.
- Expected: Applicable row selected by agreed effective-date policy.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## RE-RP-05 — No approved defaults

- Role: Admin
- Preconditions: Empty isolated price list.
- Test data: V101 sample rows only.
- Steps: Open configuration with no approved local entries.
- Expected: No illustrative V101 sample values are presented as persisted defaults.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.