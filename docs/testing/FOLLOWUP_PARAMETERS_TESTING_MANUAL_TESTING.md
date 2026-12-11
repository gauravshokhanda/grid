# Follow-up Parameters manual testing

**Web:** http://localhost:3000/admin/priority-parameters
**API:** http://127.0.0.1:5000/api/v1/leads/follow-up-parameters

Use only local synthetic accounts and records. Verify `grid_v2` before database checks. Do not reset the database. Configuration updates do not reschedule existing pending follow-ups. Unexecuted cases remain Pending.

## FO-FU-01 ? — Admin cadence CRUD, persistence and audit

- Role: Admin
- Preconditions: Local Admin session; local API and grid_v2 available.
- Test data: Edit Industrial / Contacted from its current value; preserve a copy for restore.
- Steps: GET the cadence matrix; change one interval via PUT; GET again; inspect System Activity; restore the original setting.
- Expected: Only requested rows change and persist. System Activity records actor plus old/new settings. No pending follow-up date changes.
- Actual: Authenticated Admin GET/PUT saved and reloaded changed cadence values. System Activity AuditEvent exists; save returned pendingFollowUpsRescheduled=0.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-02 ? — Incomplete matrix and zero-day validation

- Role: Admin
- Preconditions: Local Admin session.
- Test data: Incomplete matrix; enabled cadence with a zero-day interval.
- Steps: Submit both invalid payloads to PUT /leads/follow-up-parameters.
- Expected: Both requests return 400 before database writes; enabled intervals must be positive whole days.
- Actual: Authenticated Admin incomplete-matrix PUT returned HTTP 400; backend unit test rejects enabled zero-day interval before database transaction.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-03 ? — Admin-only configuration authorization

- Role: Admin, Manager, Member
- Preconditions: Valid local synthetic sessions.
- Test data: GET and PUT follow-up parameter API.
- Steps: Call read and write as all three roles.
- Expected: Admin is allowed; Manager and Member receive 403 and do not change settings.
- Actual: Authenticated API: Admin GET/PUT allowed; Manager and Member GET/PUT each returned HTTP 403.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-04 ? — New lead cadence

- Role: Member
- Preconditions: Configured enabled cadence for the lead type and New stage.
- Test data: Industrial New cadence set to one day in an isolated local test and restored afterward.
- Steps: Create a synthetic Industrial lead and inspect its LeadFollowUp dueAt in MySQL.
- Expected: One pending follow-up is created at the configured interval.
- Actual: Authenticated Member created a synthetic Industrial lead with New cadence set to one day; MySQL showed exactly one follow-up due at the expected local date.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-05 ? — Stage change cadence

- Role: Member
- Preconditions: Synthetic lead has no open follow-up; target stage has enabled cadence.
- Test data: Contacted cadence set to four days.
- Steps: Create with New cadence disabled; move the lead to Contacted; inspect dueAt.
- Expected: A single follow-up uses the Contacted interval.
- Actual: With New disabled and Contacted set to four days, a synthetic lead stage change created exactly one follow-up at the expected due date.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-06 ? — Duplicate follow-up and pending date preservation

- Role: Member
- Preconditions: Synthetic lead has an existing open follow-up.
- Test data: Move to another stage, then retry stage change.
- Steps: Inspect follow-up count and dueAt before/after.
- Expected: No second open follow-up is created and the existing pending date is not moved. Completed history remains.
- Actual: After a stage change while an open follow-up existed, the next stage transition created no second pending row and kept the original dueAt.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-07 ? — Completion schedules next action and preserves history

- Role: Member
- Preconditions: Synthetic lead with current stage cadence and one task-linked follow-up.
- Test data: Complete follow-up/task once and retry completion.
- Steps: Complete from task status and Follow-ups UI/API; inspect LeadFollowUp and Task rows.
- Expected: Completed row stays in history; one future follow-up/task pair is created according to current cadence; retry creates no duplicate.
- Actual: Unit test verified task-linked next follow-up creation; authenticated end-to-end completion retry and completed-history preservation remain unexecuted.
- Status: Pending
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-08 ? — Duplicate task reminder prevention

- Role: Member
- Preconditions: Synthetic task assigned to test Member.
- Test data: Same task, remindAt, channel and recipient sent twice.
- Steps: POST the same reminder twice and count matching MySQL rows.
- Expected: Both calls resolve to one reminder ID and only one record is stored. Recurring scheduler uses the same idempotent insert.
- Actual: Authenticated Member posted the same task reminder twice; both responses returned the same ID and MySQL contained one row.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-09 ? — Cadence update does not reschedule pending work

- Role: Admin
- Preconditions: At least one open synthetic follow-up exists.
- Test data: Change its stage cadence and restore configuration.
- Steps: Record dueAt; save config; reload follow-up and dueAt.
- Expected: Configuration changes affect future scheduling only; existing pending dates and completed rows remain untouched.
- Actual: Admin cadence edits returned pendingFollowUpsRescheduled=0; MySQL before/after snapshots and the synthetic existing dueAt were identical.
- Status: Pass
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-10 ? — Dashboard and Today reflect follow-up changes

- Role: Admin, Manager, Member
- Preconditions: Scoped synthetic leads and active sessions for each role.
- Test data: Create/change a lead with a configured due date within or beyond today.
- Steps: Compare Dashboard follow-up counts and Today date/list against MySQL for each authorized scope.
- Expected: Counts and lists match applicable pending rows without exposing out-of-scope leads.
- Actual: Authenticated Member Dashboard pending count and Today due/overdue counts matched MySQL. Admin/Manager scope comparison and browser interaction remain unexecuted.
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-11 ? — Stages without approved defaults

- Role: Admin
- Preconditions: Admin cadence page/API.
- Test data: Won and Lost are absent from the existing seed cadence; no client interval is approved.
- Steps: Open each lead-type matrix and review Won/Lost before saving.
- Expected: No interval is seeded or inferred; rows are disabled until an Admin explicitly configures a positive interval.
- Actual: Service unit test returns unseeded Won/Lost cells disabled; Admin page visual state and manual confirmation remain unexecuted.
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
## FO-FU-12 ? — Duplicate and out-of-range cadence input

- Role: Admin
- Preconditions: Local Admin session.
- Test data: Duplicate stage row; negative, decimal and >3650 intervals.
- Steps: Submit invalid matrices to PUT /leads/follow-up-parameters.
- Expected: Each payload returns 400 and leaves saved cadence and System Activity unchanged.
- Actual: Duplicate matrix and negative/decimal/over-3650 interval requests have not been executed.
- Status: Pending
- Severity: High
- Bug: None recorded
- Developer remarks: Executed local automated/API verification on 2026-12-11; browser/manual checks remain Pending where stated.
