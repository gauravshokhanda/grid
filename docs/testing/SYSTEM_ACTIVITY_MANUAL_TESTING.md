# System Activity manual testing

Web: http://localhost:3000/admin/system-activity  
API: http://127.0.0.1:5000/api/v1/admin/system-activity

Run only against verified local `grid_v2` using synthetic Admin, Manager and Member accounts. Never include passwords, tokens, Retail margins or customer data in manual notes.

## Cases

- Open the Activity page as Admin. Search by actor, action, record ID and text; filter by module, actor and inclusive IST dates; page forward and backward. Confirm module, actor, timestamp and record identity are correct.
- Open event details and check change information. Verify credential-like keys are redacted. Confirm non-Admin direct API requests are denied.
- Create/edit a synthetic task, change status/assignment, add/remove a reminder, add a comment, soft-delete, restore, and permanently delete only a disposable test task as Admin. Confirm the relevant actor/action/module/record/time is logged once.
- Repeat safe lead note, follow-up completion and configuration changes with disposable or reversible synthetic inputs. Confirm audit events contain useful changed-field details without secrets.
- Try POST, PATCH and DELETE against the activity route. Normal APIs must not modify existing audit rows.

All browser and unexecuted cases stay Pending in `SYSTEM_ACTIVITY_TESTING.xlsx` and CSV. Do not use actual client records for permanent deletion.

Executed API evidence: Admin Activity/Trash checks passed 72/72, including module query handling, append-only route behavior, protected reads, and Task create/edit/status/assignment/comment/reminder audit details. See `.tmp/admin-verification-evidence.json`. Attachment, Lead note/follow-up/calculation and browser checks remain Pending.
