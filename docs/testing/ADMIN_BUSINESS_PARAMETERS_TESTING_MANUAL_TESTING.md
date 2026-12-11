# Admin Business Parameters manual testing

**Web:** http://localhost:3000  
**API:** http://127.0.0.1:5000/api/v1

Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. AD-AP-01, AD-AP-02, AD-AP-04 and AD-AP-05 passed in local verification on 2026-12-11; AD-AP-03 database-level fault injection and AD-AP-06 browser rendering remain Pending.

## AD-AP-01 — Industrial scoring configuration

- Role: Admin
- Preconditions: Admin signed in; synthetic leads exist.
- Test data: Approved rubric values from seed rules.
- Steps: Open scoring settings; change one confirmed point band; save and reload.
- Expected: Saved value persists and is consumed by backend scoring; audit has before/after.
- Actual: Authenticated Admin PATCH persisted the Industrial rubric and completed a 4-lead rescore; audit recorded before/after config and affected count.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Verified through the local API; browser editing remains unverified.
## AD-AP-02 — Automatic re-scoring

- Role: Admin
- Preconditions: Multiple synthetic Industrial leads cover different score bands.
- Test data: Synthetic leads with saved calculations.
- Steps: Change an applicable rubric value, then inspect each affected lead and Dashboard.
- Expected: All in-scope leads recalculate atomically; prior calculation snapshots and activity remain.
- Actual: Update rescored four active Industrial and two active TEaaS leads transactionally; prior calculation snapshots and activity remained.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Authenticated local API verification; see TESTING_REPORT.md.
## AD-AP-03 — Failed recalculation rollback

- Role: Admin
- Preconditions: Synthetic lead has incomplete calculation inputs.
- Test data: Invalid/unscorable affected lead.
- Steps: Attempt a configuration change that triggers re-score.
- Expected: Failure is visible; configuration and lead scores cannot be left partially updated.
- Actual: Unit failure-path coverage passed. Database-level injected calculation failure has not been run.
- Status: Pending
- Severity: High
- Bug: None recorded
- Developer remarks: Keep Pending until MySQL transaction rollback is fault-injected.
## AD-AP-04 — Role protection

- Role: Manager / Member
- Preconditions: Valid Manager and Member sessions.
- Test data: Requests to Admin parameter routes.
- Steps: GET and attempt mutation on each parameter API.
- Expected: Both roles are denied; no pricing or margin configuration is returned.
- Actual: Manager and Member GET/PATCH requests for Industrial and TEaaS scoring returned HTTP 403.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: Authenticated with local synthetic role accounts.
## AD-AP-05 — System Activity audit

- Role: Admin
- Preconditions: Admin can open activity feed.
- Test data: Synthetic configuration update.
- Steps: Update a parameter and filter System Activity by entity/action.
- Expected: Actor, action, identifier, time and safe previous/updated values are visible.
- Actual: AuditEvent entries included actor and previous/updated rubric with affected count.
- Status: Pass
- Severity: Medium
- Bug: None recorded
- Developer remarks: API and database verified; System Activity browser view remains unverified.
## AD-AP-06 — Admin page rendering

- Role: Admin
- Preconditions: Web app running; browser available.
- Test data: Desktop and mobile widths.
- Steps: Open each parameter route; inspect loading, empty, error and validation states.
- Expected: Page follows V101 and remains usable without console/network errors.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.

## Executed verification on 2026-12-11

- **AD-AP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- AD-AP-03 remains Pending for a database-level injected-failure rollback check.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.


## Executed verification on 2026-12-11

- **AD-AP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- AD-AP-03 remains Pending for a database-level injected-failure rollback check.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.


## Executed verification on 2026-12-11

- **AD-AP-01: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-02: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-04: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- **AD-AP-05: PASS.** See the matching workbook row and docs/TESTING_REPORT.md for executed evidence.
- AD-AP-03 remains Pending for a database-level injected-failure rollback check.
- Browser page rendering, responsive behavior, console and network checks remain Pending because the browser host is unavailable.
