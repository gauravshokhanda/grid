# TEaaS Parameters manual testing

**Web:** http://localhost:3000  
**API:** http://127.0.0.1:5000/api/v1

Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. TE-TP-01, TE-TP-02, TE-TP-04 and TE-TP-05 passed in local verification on 2026-12-11. TE-TP-03 TEaaS priority boundary integration and browser/manual presentation remain Pending.

## TE-TP-01 — Heat load boundaries

- Role: Admin
- Preconditions: TEaaS scoring available.
- Test data: 299,999; 300,000; 750,000; 1,500,000; 3,000,000 kcal/month.
- Steps: Calculate each fixture.
- Expected: Points are 4, 10, 18, 25, 30 respectively; zero/missing = 0.
- Actual: Automated tests verified heat-load points at zero, positive, 300k, 750k, 1.5m and 3m kcal/month thresholds.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Rubric unit tests passed; browser form remains unverified.
## TE-TP-02 — TEaaS saving/fuel/contact/stage

- Role: Admin
- Preconditions: TEaaS synthetic lead and contacts.
- Test data: Known saving bands, fuel types, contacts, stages.
- Steps: Calculate and inspect breakdown.
- Expected: Remaining categories follow confirmed Industrial rubric.
- Actual: TEaaS fixture produced 80/High from heat load, saving, fuel, contact and stage factors.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Formula unit test passed.
## TE-TP-03 — Priority thresholds

- Role: Admin
- Preconditions: TEaaS score fixture.
- Test data: Scores 44, 45, 69, 70.
- Steps: Calculate fixtures.
- Expected: 44 Low; 45 Medium; 69 Medium; 70 High.
- Actual: Shared priority helper boundaries are unit-tested; separate TEaaS-specific boundary integration was not run.
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## TE-TP-04 — TEaaS parameter update and rescore

- Role: Admin
- Preconditions: Admin TEaaS rubric editor available.
- Test data: Multiple synthetic leads.
- Steps: Edit confirmed rule, save and compare lead list/detail/Dashboard.
- Expected: Affected leads recalculate and prior snapshots remain.
- Actual: Authenticated API update rescored both active TEaaS leads; snapshots remained and confirmed defaults were restored.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: API/database verified; interactive page remains unverified.
## TE-TP-05 — Admin-only configuration

- Role: Manager / Member
- Preconditions: Non-Admin sessions.
- Test data: Configuration GET and mutation requests.
- Steps: Call endpoint as Manager and Member.
- Expected: Both denied.
- Actual: Manager and Member GET/PATCH requests for TEaaS scoring returned HTTP 403.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Authenticated local role accounts.

## Executed verification on 2026-12-11

- **TE-TP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- TE-TP-03 remains Pending for TEaaS-specific integration coverage of the 44/45/69/70 priority boundaries.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.


## Executed verification on 2026-12-11

- **TE-TP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- TE-TP-03 remains Pending for TEaaS-specific integration coverage of the 44/45/69/70 priority boundaries.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.


## Executed verification on 2026-12-11

- **TE-TP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **TE-TP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- TE-TP-03 remains Pending for TEaaS-specific integration coverage of the 44/45/69/70 priority boundaries.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.
