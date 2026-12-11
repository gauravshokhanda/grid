# Audit coverage matrix

Audit evidence is persisted in `AuditEvent`. An Admin-only, read-only System Activity API/UI now provides bounded pagination, actor/action/entity/date filters, and recursive credential-key redaction. “Partial” means events exist for some operations or summaries only; the feed does not compensate for missing audit writes in product mutation paths.

| Area | Current evidence | Coverage status | Required audit coverage / privacy checks |
|---|---|---|---|
| Users | Create, update, activate/deactivate event paths in `UsersService` | Partial | Confirm actor/action/entity/timestamp; no raw password; cover assignment changes and failed/last-Admin attempts appropriately. |
| Roles and permissions | No management service found | Missing | Record role creation/edit/permission changes; never allow self-escalation without explicit Admin action. |
| Priority/scoring parameters | Industrial and TEaaS rubric updates persist before/after configuration, outcome and affected lead count in an Admin audit event | Implemented; acceptance pending | Authenticated Admin mutation and non-Admin denial passed; browser and injected rollback acceptance pending. |
| Follow-up parameters | Model/scheduler exists; Admin CRUD absent | Missing | Audit cadence edits and effective time; retain completed follow-up history; cadence changes must not silently reschedule existing rows. |
| Retail price/margin | Retail calculation reads `RetailPriceList`; Admin-only response filtering exists for lead margin | Partial/unverified | Audit approved price-list changes; do not expose margin in non-Admin activity/API/export/error surfaces. No Admin CRUD yet. |
| TEaaS parameters | TEaaS rubric changes are persisted and audited with transactional rescore | Implemented; acceptance pending | Authenticated persistence/rescore passed; browser acceptance pending. |
| Plant/equipment/fuel masters | CRUD and mapping events exist in MastersService | Partial | Verify create/edit/activate/deactivate/map/unmap and actor attribution. |
| TEaaS industry/equipment mappings | No CRUD found | Missing | Audit create/edit/deactivate after implementation. |
| Offices | Create/update event paths exist | Partial | Include changed field names; avoid leaking unrelated member details. |
| Reporting timings | Schedule save event exists | Partial | Verify changed fields and member target; timezone and timing values are business data, not credentials. |
| General Settings | No settings service found | Missing | Audit only allowlisted setting keys; never include secrets. |
| Industrial/Retail/TEaaS leads | Several mutation paths create audit events | Partial | Verify every create/edit/stage/restore/delete path, snapshots, scope and Retail margin redaction. |
| Tasks/reminders | Task service has mutation behavior | Partial | Verify create/edit/assign/status/delete/comments/attachments/reminder transitions and do not log file content/secrets. |
| Follow-ups | Completion and stage scheduling paths exist | Partial | Cover create/reschedule/complete without duplicating sensitive lead detail. |
| Attendance / working sessions | Field Activity services write events | Partial | Cover check-in/out/session lifecycle; protect GPS/location details by access scope. |
| Site visits / GPS / media | Field Activity event writes exist | Partial | Avoid copying raw media, auth headers or excessive GPS payload into audit details. |
| Trash / restore / permanent deletion | Trash restore and permanent-delete services create `TRASH_RECORD_RESTORED` and `TRASH_RECORD_PERMANENTLY_DELETED`; a unique synthetic Task API run verified the delete event remains after record deletion | Partial | Extend lifecycle support to confirmed types; test attachment cleanup with synthetic Lead media. Keep audit rows immutable and avoid sensitive snapshots. |
| Authentication / tokens | Auth/session audit coverage requires separate verification | Unverified | Never persist passwords, OTPs, access/refresh tokens or cookie values. |

## Activity feed implementation and remaining coverage

`GET /api/v1/admin/system-activity` applies a hard Admin check and returns a selected immutable event projection with bounded pagination and IST half-open dates. Credential-like keys are recursively redacted before serialization. Service tests cover actor/action/entity/date construction, pagination and redaction; authenticated API tests cover role denial, date validation and result shape. No activity-feed export is authorized by the current contract evidence. Full before/after snapshots and module-wide audit coverage remain incomplete; Retail margin must never be added to non-Admin surfaces.
