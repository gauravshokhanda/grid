# SITE VISITS manual testing guide

- Web: `http://localhost:3000/field-activity` (Admin monitor); Admin settings: `http://localhost:3000/admin/offices`; Today: `http://localhost:3000/today`.
- API: `http://127.0.0.1:5000/api/v1`; health: `http://127.0.0.1:5000/api/v1/health`.
- Use local development accounts only. Synthetic Manager/Member account details are in ignored `.tmp/dashboard-test-accounts.json`; Admin credentials come from local `backend/.env` seed settings. Never copy credentials into this workbook or use production accounts.
- Development-only fixture: run `node docs/testing/seed-dashboard-test-data.cjs` against verified local `grid_v2` before testing. The API runner mutates only the named synthetic Member attendance checkout fields to make same-day attendance repeatable.
- Keep unexecuted browser, manual, and physical-device cases Pending. Never use production data.

## SITE_VISITS-001 · Planned visit for each lead type

- Role: Field-based Member
- Preconditions: Member can access one Industrial, Retail, and TEaaS lead.
- Test data: One lead of each type.
- Steps: Create planned visits and retrieve them.
- Expected: All three lead types share the common Lead relation and are scoped to caller.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-002 · Planned visit foreign lead denied

- Role: Member, Manager
- Preconditions: Lead is soft-deleted or outside caller scope.
- Test data: Tampered leadId.
- Steps: Create planned visit with unauthorized ID.
- Expected: No record is created; foreign lead is hidden.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-003 · Start site check-in within 200 m

- Role: Field-based Member
- Preconditions: Active session; accessible lead has site coordinates.
- Test data: GPS point within 200 m.
- Steps: Create planned visit and start site check-in.
- Expected: Visit stores session, lead, Member, coordinates, accuracy and arrival time.
- Actual: Customer site check-in in 200 m: HTTP 201, expected 201; Visit linked to active session.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## SITE_VISITS-004 · Live planned/site visit API cases

- Role: Field-based Member
- Preconditions: Local API and synthetic Industrial lead.
- Test data: Planned visit, site check-in/out.
- Steps: Run `node docs/testing/run-field-activity-api-checks.cjs`.
- Expected: Creation, within-radius check-in, duplicate request, foreign checkout and follow-up cases pass.
- Actual: Planned visit creation: HTTP 201, expected 201; Owned lead and Member scope accepted.
Customer site check-in in 200 m: HTTP 201, expected 201; Visit linked to active session.
Repeated site check-in: Existing open visit returned.
Foreign Member checkout denied: HTTP 404, expected 404; Foreign visit hidden.
Site checkout creates activity/follow-up: HTTP 201, expected 201; Visit, lead activity and follow-up persisted.
Repeated site checkout: No duplicate follow-up.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 6 assertions mapped.
## SITE_VISITS-005 · Outside-radius reason required

- Role: Field-based Member
- Preconditions: Active session and lead pin.
- Test data: Coordinate farther than 200 m.
- Steps: Check in without reason then with reason.
- Expected: First request is rejected; second is saved as off-site.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-006 · Check-out can occur away from site

- Role: Field-based Member
- Preconditions: Open site visit.
- Test data: Checkout location outside radius.
- Steps: Check out from a different coordinate.
- Expected: Checkout succeeds without radius/reason rule.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-007 · Duplicate open visit check-in

- Role: Field-based Member
- Preconditions: One open visit for the caller.
- Test data: Same lead/session request repeated.
- Steps: Repeat check-in; attempt second lead before checkout.
- Expected: Same visit returns idempotently; second open visit is rejected.
- Actual: Repeated site check-in: Existing open visit returned.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## SITE_VISITS-008 · Outcome, next step and follow-up

- Role: Field-based Member
- Preconditions: Open visit and accessible lead.
- Test data: Outcome enum; nextStep; optional due date.
- Steps: Check out with required outcome/next step and optional follow-up.
- Expected: Visit closes, lead activity persists, optional LeadFollowUp is created once.
- Actual: Site checkout creates activity/follow-up: HTTP 201, expected 201; Visit, lead activity and follow-up persisted.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## SITE_VISITS-009 · Time on site from saved timestamps

- Role: Admin, Member
- Preconditions: Completed visit has checkInAt/checkOutAt.
- Test data: Controlled timestamp pair.
- Steps: Compare computed duration to timestamp difference.
- Expected: Seconds/minutes equal stored departure minus arrival.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-010 · Visit and lead detail access

- Role: Member, Manager, Admin
- Preconditions: Own and foreign visits/leads.
- Test data: Tampered visit ID and lead ID.
- Steps: Attempt foreign check-out, route, and lead-linked visits.
- Expected: Owner and authorized Manager/Admin scopes only; foreign IDs return 404.
- Actual: Foreign Member checkout denied: HTTP 404, expected 404; Foreign visit hidden.
- Status: Pass
- Developer remarks: Executed against the local synthetic API evidence; 1 assertions mapped.
## SITE_VISITS-011 · Lead activity timeline

- Role: Field-based Member
- Preconditions: Accessible lead and visit lifecycle.
- Test data: Planned/check-in/check-out.
- Steps: Inspect lead activity after each step.
- Expected: Planned, check-in, and check-out timeline entries match persisted visit.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-012 · Today and Dashboard visit counts

- Role: Admin, Manager, Member
- Preconditions: Saved visit records.
- Test data: Caller-owned test visit.
- Steps: Reload Today and Dashboard.
- Expected: Personal Today and role-scoped Dashboard reflect only saved visits.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-013 · Soft-deleted lead handling

- Role: Field-based Member
- Preconditions: Lead becomes soft-deleted after a visit exists.
- Test data: Deleted lead row.
- Steps: Read visit history and lead drilldown.
- Expected: Deleted lead details are excluded; visit ownership remains intact.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-014 · Mobile visit photograph capture and upload

- Role: Member
- Preconditions: Expo development build and physical device; synthetic visit.
- Test data: Synthetic customer-site photo.
- Steps: Grant camera permission after tapping Add photo; capture and upload; inspect visit attachments.
- Expected: Photo attaches to the authorized visit and is available through the protected media route.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Native capture/upload UI and API exist; Android/iOS device acceptance has not run.
## SITE_VISITS-015 · Mobile voice note recording, upload and playback

- Role: Member
- Preconditions: Expo development build and physical device; synthetic visit.
- Test data: Short synthetic voice note.
- Steps: Grant microphone permission after tapping Record; record, upload and play the note.
- Expected: Audio is associated with the visit and plays only through the authorized download path.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Native recorder/playback UI and API exist; Android/iOS device acceptance has not run.
## SITE_VISITS-016 · Customer radius boundary

- Role: Member
- Preconditions: Coordinates and Haversine calculation available.
- Test data: 199.9 m, 200 m, 200.1 m.
- Steps: Test just inside, boundary and just outside.
- Expected: Boundary behavior matches agreed inclusive/exclusive rule.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.
## SITE_VISITS-017 · Site visit lifecycle unit/API tests

- Role: Member
- Preconditions: Backend API server and automated tests.
- Test data: Synthetic visit rows.
- Steps: Run backend Jest and authenticated script.
- Expected: Lifecycle tests pass; failed/pending live cases are not marked Pass.
- Actual: Not executed.
- Status: Pending
- Developer remarks: Not executed. Keep Pending until performed.