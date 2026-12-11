# Follow-up Parameters manual testing

**Web:** http://localhost:3000  
**API:** http://127.0.0.1:5000/api/v1

Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. Tests below are Pending until run.

## FO-FU-01 — Stage cadence configuration

- Role: Admin
- Preconditions: Admin cadence page/API available.
- Test data: New 2d; Contacted 3d; Qualified 7d; Site Survey 7d; Proposal 3d; Negotiation 2d; On Hold 30d.
- Steps: Read, edit one cadence and reload.
- Expected: Persisted stage interval is shown and audit logged.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## FO-FU-02 — New lead due date

- Role: Member
- Preconditions: Synthetic lead creation enabled.
- Test data: New stage with configured cadence.
- Steps: Create a lead; inspect follow-up due date.
- Expected: Due date reflects configured offset and appears in Today.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## FO-FU-03 — Stage change scheduling

- Role: Member
- Preconditions: Lead exists with no active duplicate follow-up.
- Test data: Move to configured stage.
- Steps: Change stage and inspect follow-up/task/reminder.
- Expected: Correct schedule created; no duplicate active task/reminder.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## FO-FU-04 — Existing schedule on cadence edit

- Role: Admin
- Preconditions: Pending follow-up exists.
- Test data: Update cadence for its stage.
- Steps: Edit parameter and inspect existing due date/history.
- Expected: Behavior follows confirmed policy; until confirmed, no silent reschedule.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.
## FO-FU-05 — Terminal stages

- Role: Admin
- Preconditions: Admin cadence page/API available.
- Test data: Won and Lost.
- Steps: Inspect cadence choices and scheduling after terminal transition.
- Expected: Only approved behavior is applied; no inferred schedule.
- Actual: Not executed
- Status: Pending
- Severity: Medium
- Bug: None recorded
- Developer remarks: Not executed in this checkout; retain Pending until verified.