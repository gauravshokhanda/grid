# Priority Parameters manual testing

**Web:** http://localhost:3000  
**API:** http://127.0.0.1:5000/api/v1

Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. API/formula cases PR-PP-01 through PR-PP-05 passed in local verification on 2026-12-11; browser/manual presentation remains Pending.

## PR-PP-01 — Industrial score boundaries

- Role: Admin
- Preconditions: Scoring engine available.
- Test data: Volume: 9,999; 10,000; 25,000; 50,000; 75,000 kg/month.
- Steps: Calculate a lead at each boundary.
- Expected: Points are 4, 10, 18, 25, 30 respectively; 0/unknown yields 0.
- Actual: Automated tests verified volume points 0/4/10/18/25/30 at zero, positive, 10k, 25k, 50k and 75k thresholds.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Formula unit tests passed; browser form not tested.
## PR-PP-02 — Saving score boundaries

- Role: Admin
- Preconditions: Scoring engine available.
- Test data: Monthly savings: 0; 1; 50,000; 150,000; 300,000; 500,000.
- Steps: Calculate each fixture.
- Expected: Points are 0, 3, 7, 12, 16, 20 respectively.
- Actual: Automated tests verified saving bands from nonpositive through ₹500,000.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Formula unit tests passed; browser form not tested.
## PR-PP-03 — Priority thresholds

- Role: Admin
- Preconditions: Industrial score can be controlled by fixture.
- Test data: Scores 44, 45, 69, 70.
- Steps: Calculate all four fixtures.
- Expected: 44 Low; 45 Medium; 69 Medium; 70 High.
- Actual: Priority thresholds verified at 44/45/69/70 as Low/Medium/Medium/High.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Unit boundary checks passed.
## PR-PP-04 — Contact cap

- Role: Admin
- Preconditions: Synthetic contact records.
- Test data: Decision maker with phone and email.
- Steps: Calculate contact factor.
- Expected: Contact score is capped at 15.
- Actual: Decision-maker + mobile + email points were capped at 15 in the automated rubric test.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Unit coverage passed.
## PR-PP-05 — Config update affects scoring

- Role: Admin
- Preconditions: Parameter editor exists.
- Test data: One approved scoring parameter.
- Steps: Edit and save, then create/edit a lead.
- Expected: Calculation uses the persisted setting and records a new snapshot.
- Actual: Authenticated Admin API persisted changed rubric, rescored all four active Industrial leads, then restored confirmed defaults and verified resulting priorities.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: API/database verified; interactive page workflow remains pending.

## Executed verification on 2026-12-11

- **PR-PP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-03: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.


## Executed verification on 2026-12-11

- **PR-PP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-03: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.


## Executed verification on 2026-12-11

- **PR-PP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-03: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **PR-PP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.
