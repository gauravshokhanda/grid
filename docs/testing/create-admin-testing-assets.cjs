const ExcelJS = require('../../node_modules/exceljs');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const out = __dirname;
const columns = ['Test Case ID','Module','Feature','User Role','Preconditions','Test Data','Step-by-step Testing Instructions','Expected Result','Actual Result','Status','Severity','Bug Description','Developer Remarks'];
const groups = {
  UI: [
    ['ADM-UI-01','Users','Users listing and status filter','Admin','Admin authenticated; local API and web running.','Synthetic Admin, Manager and Member accounts.','Open /admin/users; filter by name and status; clear filters.','Rows and count reflect the selected filters.'],
    ['ADM-UI-02','Masters','Plant, equipment, fuels and mapping tabs','Admin','Admin authenticated.','Existing synthetic master values.','Open /admin/masters; visit each tab; search; open create/edit forms.','Each category loads records and presents only supported actions.'],
    ['ADM-UI-03','Offices','Office management uses contractual radius','Admin','Admin authenticated.','Synthetic office.','Open /admin/offices; inspect create/edit radius display; save office fields.','UI displays fixed 200 m and does not offer a radius override.'],
    ['ADM-UI-04','System Activity','Activity feed loading, filters and pagination','Admin','API contains audit events.','Synthetic audit events.','Open /admin/system-activity; filter by text, action, type, IST date; page next/previous.','Filtered events and pagination are correct; empty/loading/error states are understandable.'],
    ['ADM-UI-05','Settings','General Settings destination','Admin','Admin authenticated.','None.','Open /admin/settings directly and via sidebar.','Only confirmed settings are shown; no fabricated settings or secret values.'],
    ['ADM-UI-06','Trash','Trash destination','Admin','Admin authenticated.','Synthetic soft-deleted records only.','Open /trash directly and through navigation.','Deleted records can be inspected and only Admin sees permanent-delete action.'],
    ['ADM-UI-07','Admin shell','Responsive Admin navigation','Admin','Browser available at desktop and mobile widths.','Desktop and narrow viewport.','Navigate each Admin route; resize viewport; inspect horizontal overflow and forms.','Admin screens remain usable at both widths; no console errors.'],
  ],
  Functional: [
    ['ADM-FN-01','Users','Create Member and hash password','Admin','Valid role exists.','Unique @example.test email and synthetic password.','Create a Member; inspect returned JSON and sign in with the supplied synthetic password.','Password is bcrypt-hashed; response has no passwordHash; audit event exists.','Pass','UsersService unit test verified hashing, response omission and transactional audit.',''],
    ['ADM-FN-02','Users','Edit profile and assignments','Admin','Synthetic Member exists.','Synthetic office, manager and role IDs.','Edit display name, phone, office, manager and role; reload.','Saved values persist and are reflected in listing.'],
    ['ADM-FN-03','Users','Duplicate email or phone rejected','Admin','Existing synthetic account.','Duplicate normalized email/phone.','Create or update with a duplicate value.','Conflict response; no duplicate record is written.'],
    ['ADM-FN-04','Users','Deactivate and reactivate account','Admin','Synthetic Member is active.','Synthetic Member ID.','Deactivate; attempt fresh protected login; reactivate and log in.','Inactive account cannot establish a protected session; status changes are audited.'],
    ['ADM-FN-05','Users','Protect last active Admin','Admin','Disposable isolated test environment or mocked unit case.','Last active Admin.','Attempt to deactivate or demote the only active Admin.','Request is rejected and an active Admin remains.','Pass','UsersService unit test covers the last-active-Admin guard.',''],
    ['ADM-FN-06','Users','Reject reporting hierarchy cycle','Admin','Synthetic reporting line exists.','Assign a manager whose chain includes target user.','Save the cyclic reporting assignment.','Validation rejects the cycle; existing reporting line remains unchanged.'],
    ['ADM-FN-07','Priority Parameters','Current and historical price basis','Admin','Pricing entries with distinct effective dates.','Synthetic Decimal price basis values.','List history; query current; compare date-boundary records and a lead calculation.','Effective price is selected consistently with the approved date rule; decimals remain exact.'],
    ['ADM-FN-08','Priority Parameters','Scoring rubric configuration','Admin','Client confirms scoring rubric.','Approved thresholds and weights.','Create/edit rubric; recalculate affected leads; compare saved calculations.','Only approved formula is applied and all affected leads reflect the documented behavior.'],
    ['ADM-FN-09','Priority Parameters','Follow-up cadence configuration','Admin','Client confirms stage cadence and change policy.','Lead type, stage, interval.','Edit cadence; create/stage-change a synthetic lead; inspect follow-up/task schedule.','Configured cadence is consumed without duplicate tasks; existing pending follow-ups follow confirmed policy.'],
    ['ADM-FN-10','Priority Parameters','Retail pricing and margin confidentiality','Admin, Manager, Member','Synthetic Retail lead and approved price data.','Synthetic cylinder line and margin.','Read/write price config and request lead, Dashboard, Today, audit and export surfaces by role.','Margin is returned only to Admin across all responses and files.'],
    ['ADM-FN-11','Priority Parameters','TEaaS scoring parameters','Admin','Client confirms TEaaS rubric.','Approved scoring categories and thresholds.','Update an approved parameter; calculate a synthetic TEaaS lead; compare details/grid/Dashboard.','The same confirmed scoring engine is used throughout.'],
    ['ADM-FN-12','Masters','Inactive masters remain readable historically','Admin, Member','Lead references a master later marked inactive.','Synthetic master and linked lead.','Deactivate the master; open historical lead and new-lead form.','Historical label remains visible while inactive value is omitted from new selections.'],
    ['ADM-FN-13','Masters','TEaaS industry-equipment mapping','Admin','Confirmed mapping behavior.','Synthetic IndustryType/Equipment.','Create, list, deactivate/remove mapping; inspect TEaaS form choices.','Mapping is unique, auditable and feeds the correct form choices.'],
    ['ADM-FN-14','Offices','Office coordinates and activation','Admin','Synthetic office and assigned Member.','Valid coordinates; active/inactive status.','Create/edit office; toggle active; inspect user options and attendance eligibility.','Valid coordinates persist; inactive office cannot be newly assigned or used for check-in.'],
    ['ADM-FN-15','Reporting Timings','Per-Member timetable and timezone','Admin','Synthetic Member.','IST report due, work times, grace and active-day mask.','Save timing; verify persisted row and attendance late calculation.','Saved schedule affects only documented attendance calculations; no penalty/overtime is inferred.'],
    ['ADM-FN-16','System Activity','Filter and safe audit details','Admin','Activity events exist.','Audit row containing secret-like keys in fixture.','Search and filter; inspect event details.','Events are read-only, paginated and credential fields display [REDACTED].','Pass','SystemActivityService unit tests passed for pagination, filters, invalid dates and recursive redaction.',''],
    ['ADM-FN-17','Trash','Restore owned task and preserve active listing','Member','A disposable task was created through the authenticated task API.','Unique GRIDV2-TRASH-UAT task.','Soft-delete; inspect scoped Trash; restore as owner; confirm it returns to the active task list.','Only its owner can restore it; task data remains available after restoration.'],
    ['ADM-FN-18','Trash','Admin permanent deletion','Admin','Disposable synthetic soft-deleted row and confirmed dependency plan.','Disposable test-only record.','Permanently delete; verify dependent-row/media handling and audit evidence.','Only Admin can permanently remove the synthetic row; no unrelated data changes.'],
  ],
  API: [
    ['ADM-API-01','Users','Admin user listing','Admin','Admin bearer token.','GET /api/v1/admin/users.','Call the endpoint; inspect response fields.','200 response; password hashes and secrets are absent.'],
    ['ADM-API-02','Users','Non-Admin user administration denial','Manager, Member','Valid synthetic tokens.','GET/POST/PATCH /api/v1/admin/users.','Call endpoints and try an unrelated target ID.','403; no state change.'],
    ['ADM-API-03','Roles & Permissions','Unknown permission defaults deny','Custom role','Custom role token with no mapping.','Direct request to protected page API.','Request page API without an explicit permission.','403/denied; no privilege from a manipulated query or ID.'],
    ['ADM-API-04','System Activity','Admin-only audit listing','Admin, Manager, Member','Valid tokens for each role.','GET /api/v1/admin/system-activity with and without filters.','Request feed by all three roles and attempt page/date tampering.','Admin receives bounded result; Manager and Member receive 403.'],
    ['ADM-API-05','System Activity','Reject invalid/reversed IST dates','Admin','API available.','Invalid date and reversed range.','Call endpoint with from=2026-02-30 and from later than to.','400 validation response; database query is not executed.','Pass','SystemActivityService unit test verified invalid and reversed dates are rejected.',''],
    ['ADM-API-06','Offices','Reject radius override','Admin','API available.','POST/PATCH office with 100 or 120 m.','Submit payload containing checkInRadiusMeters other than 200.','400 or ignored by whitelist; persisted office remains 200 m.'],
    ['ADM-API-07','Trash','Owner-only restore and foreign restore denial','Member, Manager','A disposable synthetic task has a TrashEntry.','Unique GRIDV2-TRASH-UAT task and Trash ID.','Try a foreign restore; then restore the task as its owner.','Foreign restore returns 404; the owner restore succeeds and the task returns to the active list.'],
    ['ADM-API-09','Trash','Admin permanent deletion of synthetic Task','Admin','A disposable task was created through the authenticated task API, with no attachments.','Unique GRIDV2-TRASH-UAT task and its Trash ID.','Permanently delete the test task through Admin Trash; query MySQL for the exact task ID and audit event.','The selected synthetic task is removed and an Admin deletion audit event remains.'],
    ['ADM-API-08','Priority Parameters','Price-basis read/write authorization','Admin, Manager, Member','Valid Admin, Manager and Member tokens.','Price-basis history/current endpoints and a non-mutating denied write request.','Read history/current as each role; attempt a price-basis write as Manager and Member.','Admin reads succeed; Manager and Member reads and writes return 403.'],
    ['ADM-API-10','Masters','Admin-only Master list authorization','Admin, Manager, Member','Valid tokens for each standard role.','GET /api/v1/admin/masters/plant-types.','Request the Master list as Admin, Manager and Member.','Admin receives the list; Manager and Member receive 403.'],
    ['ADM-API-11','Offices','Admin-only Office configuration authorization','Admin, Manager, Member','Valid tokens for each standard role.','GET /api/v1/admin/offices.','Request Office settings as Admin, Manager and Member.','Admin receives Office data; Manager and Member receive 403.'],
  ],
  Database: [
    ['ADM-DB-01','Offices','Radius migration applied','Admin','Local DB verified as grid_v2.','Migration 20261211120000_office_radius_contract.','Inspect Prisma migrate status and group Office records by checkInRadiusMeters.','All existing office configuration and new Office default are 200 m.','Pass','Applied reviewed additive migration on local grid_v2; migrate status reports schema up to date.',''],
    ['ADM-DB-02','Users','Password hash and audit transaction','Admin','Disposable synthetic account.','Temporary synthetic password.','Create user; query passwordHash and AuditEvent using Prisma.','Hash verifies; raw password absent; audit row recorded.'],
    ['ADM-DB-03','System Activity','Pagination and IST filtering query','Admin','Seeded audit events near IST day boundary.','Events before and inside the requested date.','Query filtered feed and compare to SELECT count/date boundaries.','Rows match half-open IST window and stable ordering.'],
    ['ADM-DB-04','Trash','Soft delete and restore integrity','Member, Admin','Disposable synthetic lead/task and related rows.','Soft-delete, restore and deletedAt values.','Compare rows and foreign keys before/after each operation.','No hard deletion on restore; dependent history remains intact.'],
  ],
  Calculation: [
    ['ADM-CALC-01','Industrial Scoring','Boundary and Decimal precision','Admin','Approved scoring specification and test vectors.','Values exactly at each approved threshold.','Run calculation for just below/at/above thresholds.','Priority and decimal amounts match approved expected values.'],
    ['ADM-CALC-02','Price Basis','Effective-dated price selection','Admin','Approved date-range convention.','Price rows spanning adjacent dates.','Calculate a lead at each boundary instant.','Exactly one applicable price row is selected; no overlap ambiguity.'],
    ['ADM-CALC-03','Follow-up Parameters','Cadence and duplicate prevention','Admin','Approved cadence.','Lead moved across stages and task retries.','Change stage; repeat operation; inspect pending and completed follow-ups.','One pending next action exists; history remains; no duplicate tasks/reminders.'],
    ['ADM-CALC-04','Retail Pricing','Admin-only margin accuracy','Admin','Approved Retail formula and synthetic prices.','Decimal cylinder line inputs.','Compare Retail calculation API and stored LeadCalculation.','Exact approved formula; margin hidden for other roles.'],
    ['ADM-CALC-05','TEaaS Scoring','TEaaS rubric validation','Admin','Approved scoring formula.','Threshold edge and missing-value rows.','Calculate rows and compare grid/detail/Dashboard.','All surfaces share the same saved calculation.'],
  ],
  Permission: [
    ['ADM-PERM-01','Roles & Permissions','Admin-only configuration endpoints','Admin, Manager, Member','Valid role tokens.','Users/masters/offices/system-activity/settings routes.','Call each route as all three roles and open direct web URLs.','Admin allowed where implemented; Manager/Member denied.'],
    ['ADM-PERM-02','Roles & Permissions','Six access level meanings','Admin','Client-supplied written permission-level definitions.','Exact labels/order/action/scope semantics.','Review the six definitions before creating a custom role.','Matrix matches client definitions and each level is enforced at API and record query.','Blocked','The signed contract states six levels but neither it nor available V101 files define their labels or semantics. Client clarification required.','Fail-closed behavior retained; do not guess.'],
    ['ADM-PERM-03','Retail Margin','Custom role cannot reveal margin','Custom role','Client-confirmed custom permission semantics.','Retail record containing margin.','Give custom role broad Retail page access; call APIs/export/drilldowns.','Margin remains Admin-only at query and serialization boundaries.'],
    ['ADM-PERM-04','Trash','Record scope and delete authority','Admin, Manager, Member','Owned and foreign synthetic deleted records.','Different owners/managers.','Try list, restore and permanent delete with manipulated IDs.','Restore follows confirmed record scope; only Admin may permanently delete.'],
    ['ADM-PERM-05','Mobile','Admin setup stays web-only','Admin, Member','Expo app available.','Admin and Member sessions.','Inspect app navigation and try Admin setup route/API from mobile.','No Admin setup screen is available in mobile; API still enforces Admin.'],
  ],
  Integration: [
    ['ADM-INT-01','Masters','Industrial lead form dropdowns','Admin, Member','Active/inactive masters exist.','Plant/equipment/fuel mapping.','Edit master; reload Industrial new/edit lead forms.','New selections use active mappings; existing labels remain intact.'],
    ['ADM-INT-02','Masters','TEaaS industry equipment dropdown','Admin, Member','Confirmed mapping data.','IndustryType mapping rows.','Change mapping and reload TEaaS lead form.','Only mapped active equipment is selectable.'],
    ['ADM-INT-03','Offices','Attendance geofence integration','Admin, Member','Member assigned to active office with coordinates.','200 m boundary points.','Check in at just-inside and just-outside coordinates; inspect attendance.','Inside accepted; outside rejected; 200 m is used.'],
    ['ADM-INT-04','Reporting Timings','Attendance, Today and Field Activity','Admin, Member','Saved reporting schedule and synthetic attendance.','IST due time and grace.','Change schedule; verify same-day attendance and Today results.','Only confirmed saved schedule behavior changes; no inferred penalty or overtime.'],
    ['ADM-INT-05','Priority Parameters','Lead recalculation and Dashboard consistency','Admin, Member','Approved parameter and isolated leads.','Synthetic open leads.','Save parameter; read lead calculations and Dashboard totals.','Updated values match the authoritative calculation engine and scope.'],
    ['ADM-INT-06','Audit','Mutations appear in System Activity','Admin','Supported Admin/lead/task operations available.','Synthetic create/edit/delete operations.','Perform each operation; filter feed by actor/action/record.','Each successful mutation has one safe audit event.'],
  ],
  Regression: [
    ['ADM-REG-01','Authentication','Inactive user access and token validity','Admin, Member','Disposable synthetic Member and active session.','Deactivate/reactivate sequence.','Deactivate user; test existing access token and refresh; reactivate.','Protected functionality follows confirmed immediate-revocation behavior.'],
    ['ADM-REG-02','Dashboard','Admin/Manager/Member scope and margin','Admin, Manager, Member','Dashboard synthetic fixture exists.','Manipulated owner/assignee filters.','Run dashboard API regression script and compare DB counts.','Scopes remain unchanged; margin only returned to Admin.'],
    ['ADM-REG-03','Today','Personal scope and deleted records','Admin, Manager, Member','Today fixture exists.','Foreign user IDs and deleted related records.','Run Today API regression script.','Token-derived personal scope remains; deleted data excluded.'],
    ['ADM-REG-04','Field Activity','Attendance/site visits/GPS/report permissions','Admin, Manager, Member','Field Activity synthetic fixture exists.','Route and foreign IDs.','Run Field Activity API regression script after migration.','200 m office radius and prior route/report authorization remain correct.'],
    ['ADM-REG-05','Builds','Backend/frontend/mobile and Prisma checks','Developer','Dependencies installed; local MySQL is grid_v2.','Current checkout.','Run test/build/typecheck/Prisma commands listed in guide.','All successful commands pass; failures are recorded without reclassifying.'],
  ],
};

const modules = {
  USERS: row => row[1] === 'Users',
  ROLES_PERMISSIONS: row => row[1] === 'Roles & Permissions' || row[1] === 'Retail Margin' || row[1] === 'Mobile',
  PRIORITY_PARAMETERS: row => row[1] === 'Priority Parameters' || row[1] === 'Industrial Scoring' || row[1] === 'Price Basis' || row[1] === 'Follow-up Parameters' || row[1] === 'Retail Pricing' || row[1] === 'TEaaS Scoring',
  MASTERS: row => row[1] === 'Masters',
  OFFICES_SETTINGS: row => row[1] === 'Offices' || row[1] === 'Reporting Timings' || row[1] === 'Settings',
  SYSTEM_ACTIVITY_TRASH: row => row[1] === 'System Activity' || row[1] === 'Trash' || row[1] === 'Audit',
};

const executed = new Map([
  ['ADM-FN-01', 'UsersService Jest test passed: bcrypt hash verified, passwordHash omitted from response, audit written transactionally.'],
  ['ADM-FN-05', 'UsersService Jest test passed: deactivation of the last active Admin rejected.'],
  ['ADM-FN-16', 'SystemActivityService Jest tests passed: pagination/filter construction and nested sensitive-key redaction.'],
  ['ADM-FN-17', 'Authenticated API checker created a uniquely named synthetic Task, soft-deleted it, verified owner-only Trash scope and foreign restore denial, restored it, and confirmed it returned to the active task list.'],
  ['ADM-API-01', 'Authenticated local API checker received HTTP 200 for Admin user listing; response omitted password hashes.'],
  ['ADM-API-02', 'Authenticated local API checker received HTTP 403 for Manager and Member user listing.'],
  ['ADM-API-04', 'Authenticated local API checker verified Admin activity listing, pagination, redaction, and Manager/Member denial.'],
  ['ADM-API-05', 'Authenticated local API checker verified invalid and reversed IST dates return HTTP 400.'],
  ['ADM-API-07', 'Authenticated local API checker verified owner restoration, foreign restore denial, and non-Admin permanent-delete denial with a disposable synthetic Task.'],
  ['ADM-API-09', 'Authenticated local API checker permanently deleted its own isolated synthetic Task through Admin Trash and verified the exact Task ID no longer exists.'],
  ['ADM-API-10', 'Authenticated local API checker received HTTP 200 for Admin Master list and HTTP 403 for Manager and Member.'],
  ['ADM-API-11', 'Authenticated local API checker received HTTP 200 for Admin Office list and HTTP 403 for Manager and Member.'],
  ['ADM-API-08', 'Authenticated local API checker verified Admin price-basis reads and Manager/Member read/write denial.'],
  ['ADM-DB-01', 'Reviewed office and Trash migrations applied to local grid_v2; Prisma migration status is up to date.'],
]);

function toCase(row) {
  const [id,module,feature,role,preconditions,testData,steps,expected,initialStatus,actual,remarks] = row;
  const evidence = executed.get(id);
  return {
    'Test Case ID': id, Module: module, Feature: feature, 'User Role': role,
    Preconditions: preconditions, 'Test Data': testData, 'Step-by-step Testing Instructions': steps,
    'Expected Result': expected, 'Actual Result': actual || evidence || '',
    Status: evidence ? 'Pass' : initialStatus || 'Pending',
    Severity: /last active|margin|permission|restore|permanent|security|radius/i.test(feature) ? 'High' : 'Medium',
    'Bug Description': '', 'Developer Remarks': remarks || (evidence ? 'Executed in this continuation; see docs/TESTING_REPORT.md.' : ''),
  };
}

const allCases = Object.values(groups).flat().map(toCase);
const colors = { green:'FFE8F5E9', red:'FFFDE8E8', yellow:'FFFFF4CC', orange:'FFFFE0B2' };
const widths = [18,20,32,20,42,34,64,48,48,14,14,40,42];

function addCaseSheet(wb, name, cases) {
  const ws = wb.addWorksheet(name);
  ws.addRow(columns);
  ws.getRow(1).height = 34;
  ws.getRow(1).eachCell(cell => { cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1B5E3F'}}; cell.font={bold:true,color:{argb:'FFFFFFFF'},size:10}; cell.alignment={vertical:'middle',horizontal:'center',wrapText:true}; });
  for (const test of cases) {
    const row=ws.addRow(columns.map(column=>test[column] ?? ''));
    row.height=56;
    row.eachCell(cell=>{cell.alignment={vertical:'top',wrapText:true};cell.border={bottom:{style:'hair',color:{argb:'FFD0C8B8'}}};});
  }
  ws.columns=widths.map(width=>({width}));
  ws.views=[{state:'frozen',ySplit:1}];
  ws.autoFilter={from:'A1',to:`M${Math.max(1,cases.length+1)}`};
  if(cases.length) {
    ws.dataValidations.add(`J2:J${cases.length+1}`,{type:'list',allowBlank:false,formulae:['"Pending,Pass,Fail,Blocked"']});
    ws.dataValidations.add(`K2:K${cases.length+1}`,{type:'list',allowBlank:false,formulae:['"Critical,High,Medium,Low"']});
    ws.addConditionalFormatting({ref:`J2:J${cases.length+1}`,rules:[
      {type:'containsText',operator:'containsText',text:'Pass',style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:colors.green}}}},
      {type:'containsText',operator:'containsText',text:'Fail',style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:colors.red}}}},
      {type:'containsText',operator:'containsText',text:'Pending',style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:colors.yellow}}}},
      {type:'containsText',operator:'containsText',text:'Blocked',style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:colors.orange}}}},
    ]});
  }
  return ws;
}

function addSummary(wb, count) {
  const ws=wb.addWorksheet('Testing Summary',0);
  ws.addRow(['Grid V2 · Phase 1 Admin Testing']);
  ws.mergeCells('A1:B1'); ws.getCell('A1').font={bold:true,size:16,color:{argb:'FF1B5E3F'}};
  ws.addRow(['Metric','Count']); ws.getRow(2).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(2).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1B5E3F'}};
  ws.addRow(['Total test cases',{formula:`COUNTA('All Test Cases'!A2:A${count+1})`}]);
  ws.addRow(['Passed',{formula:`COUNTIF('All Test Cases'!J2:J${count+1},"Pass")`}]);
  ws.addRow(['Failed',{formula:`COUNTIF('All Test Cases'!J2:J${count+1},"Fail")`}]);
  ws.addRow(['Pending',{formula:`COUNTIF('All Test Cases'!J2:J${count+1},"Pending")`}]);
  ws.addRow(['Blocked',{formula:`COUNTIF('All Test Cases'!J2:J${count+1},"Blocked")`}]);
  ws.addRow(['Pass percentage',{formula:`IF(B3=0,0,B4/B3)`,result:count?0:0}]);
  ws.getCell('B8').numFmt='0.0%'; ws.columns=[{width:30},{width:18}];
  ws.addRow([]); ws.addRow(['Status boundary','Only checks actually executed in this checkout are marked Pass. Browser/manual cases remain Pending.']);
  ws.mergeCells('B10:F10'); ws.getRow(10).height=34;ws.getCell('B10').alignment={wrapText:true,vertical:'top'};
  return ws;
}

function csvEscape(value) { const text=String(value ?? ''); return `"${text.replace(/"/g,'""')}"`; }
function writeCsv(file,cases) { fs.writeFileSync(file,[columns.map(csvEscape).join(','),...cases.map(c=>columns.map(col=>csvEscape(c[col])).join(','))].join('\r\n'),'utf8'); }

async function workbook(file,cases,sheets) {
  const wb=new ExcelJS.Workbook(); wb.creator='Grid V2 QA';wb.created=new Date();wb.calcProperties.fullCalcOnLoad=true;
  addSummary(wb,cases.length);
  addCaseSheet(wb,'All Test Cases',cases);
  for(const [name, subset] of Object.entries(sheets||{})) addCaseSheet(wb,name,subset);
  await wb.xlsx.writeFile(file);
}

function guide(title,cases) {
  return [
    '# ' + title + ' — Manual Testing Guide',
    '', 'All unexecuted steps begin as **Pending**. Set a result only after executing the case and record evidence in the workbook.',
    '', '## Local URLs', '',
    '- Web: http://localhost:3000', '- API base: http://127.0.0.1:5000/api/v1',
    '- Admin Users: http://localhost:3000/admin/users', '- Priority Parameters: http://localhost:3000/admin/priority-parameters',
    '- Masters: http://localhost:3000/admin/masters', '- Offices / Reporting Timings: http://localhost:3000/admin/offices',
    '- System Activity: http://localhost:3000/admin/system-activity', '- Settings: http://localhost:3000/admin/settings', '- Trash: http://localhost:3000/trash',
    '', '## Test roles and data', '',
    'Use the local synthetic Admin configured in private backend/.env and synthetic Manager/Member accounts from ignored .tmp/dashboard-test-accounts.json. Do not copy credentials into this guide or a tracked file. Run only against the local grid_v2 database. The fixture seed is node docs/testing/seed-dashboard-test-data.cjs; inspect its effects before running because it refreshes named synthetic fixture rows. Never reset the DB or permanently delete existing data. For permanent-delete cases, create unique disposable @example.test records and verify IDs before deletion.',
    '', '## Permission rules', '',
    'Admin configuration APIs must deny Manager and Member. Undefined custom-role permissions deny access. Contract six-level labels are not defined in supplied references; keep role-level tests Blocked until written definitions are available. Retail margin is Admin-only.',
    '', '## Current case inventory', '',
    ...cases.map(c=>'- **'+c['Test Case ID']+' — '+c.Feature+'** ('+c.Status+'): '+c['Step-by-step Testing Instructions']+' Expected: '+c['Expected Result']),
    '', '## Regression commands', '',
    'From the repository root, run backend tests/build, frontend typecheck/build, mobile typecheck, Prisma validation/migration status, and the three authenticated scripts documented in docs/TESTING_REPORT.md. The authenticated scripts mutate only their named synthetic test records; do not run them against production. Browser/device cases remain Pending if those environments are unavailable.',
  ].join('\n');
}

(async()=>{
  const casesBySheet={
    'UI Testing':groups.UI.map(toCase),'Functional Testing':groups.Functional.map(toCase),'API Testing':groups.API.map(toCase),
    'Database Testing':groups.Database.map(toCase),'Calculation Testing':groups.Calculation.map(toCase),
    'Role and Permission Testing':groups.Permission.map(toCase),'Integration Testing':groups.Integration.map(toCase),
    'Regression Testing':groups.Regression.map(toCase),
  };
  const bugTracker=[toCase(['ADM-BUG-01','Admin','Bug triage','Developer','Review a confirmed failure.','Recorded failing test case.','Link reproducible steps, screenshots/logs and affected build.','Every confirmed defect has owner, severity, reproduction and resolution evidence.'])];
  casesBySheet['Bug Tracker']=bugTracker;
  for(const [sheet, rows] of Object.entries(casesBySheet)) for(const row of rows) row.Status = executed.has(row['Test Case ID']) ? 'Pass' : row.Status;
  const all=Object.values(casesBySheet).flat();
  const grouped=Object.values(groups).flat();
  const adminWorkbook=await workbook(path.join(out,'ADMIN_TESTING.xlsx'),all,casesBySheet);
  writeCsv(path.join(out,'ADMIN_TESTING.csv'),all);
  fs.writeFileSync(path.join(out,'ADMIN_MANUAL_TESTING.md'),guide('Admin',all),'utf8');

  const definitions={
    USERS:groups.UI.concat(groups.Functional,groups.API,groups.Permission,groups.Integration,groups.Regression).filter(r=>modules.USERS(r)),
    ROLES_PERMISSIONS:groups.Functional.concat(groups.API,groups.Permission).filter(r=>modules.ROLES_PERMISSIONS(r)),
    PRIORITY_PARAMETERS:groups.Functional.concat(groups.API,groups.Calculation,groups.Integration).filter(r=>modules.PRIORITY_PARAMETERS(r)),
    MASTERS:groups.UI.concat(groups.Functional,groups.API,groups.Integration).filter(r=>modules.MASTERS(r)),
    OFFICES_SETTINGS:groups.UI.concat(groups.Functional,groups.API,groups.Database,groups.Integration).filter(r=>modules.OFFICES_SETTINGS(r)),
    SYSTEM_ACTIVITY_TRASH:groups.UI.concat(groups.Functional,groups.API,groups.Database,groups.Permission,groups.Integration).filter(r=>modules.SYSTEM_ACTIVITY_TRASH(r)),
  };
  const paths={USERS:'USERS',ROLES_PERMISSIONS:'ROLES_PERMISSIONS',PRIORITY_PARAMETERS:'PRIORITY_PARAMETERS',MASTERS:'MASTERS',OFFICES_SETTINGS:'OFFICES_SETTINGS',SYSTEM_ACTIVITY_TRASH:'SYSTEM_ACTIVITY_TRASH'};
  for(const [name, raw] of Object.entries(definitions)) {
    const selected=raw.map(toCase);
    for(const row of selected) if(executed.has(row['Test Case ID'])) {row.Status='Pass';row['Actual Result']=executed.get(row['Test Case ID']);}
    const pretty=name.replaceAll('_',' ');
    await workbook(path.join(out,`${paths[name]}_TESTING.xlsx`),selected,{ 'Functional Testing':selected });
    writeCsv(path.join(out,`${paths[name]}_TESTING.csv`),selected);
    fs.writeFileSync(path.join(out,`${paths[name]}_MANUAL_TESTING.md`),guide(pretty,selected),'utf8');
  }
  console.log(JSON.stringify({main:{cases:all.length,pass:all.filter(x=>x.Status==='Pass').length,pending:all.filter(x=>x.Status==='Pending').length,blocked:all.filter(x=>x.Status==='Blocked').length,workbook:'docs/testing/ADMIN_TESTING.xlsx',csv:'docs/testing/ADMIN_TESTING.csv',guide:'docs/testing/ADMIN_MANUAL_TESTING.md'},modules:Object.fromEntries(Object.entries(definitions).map(([k,v])=>[k,v.length]))},null,2));
})().catch(error=>{console.error(error.stack||error.message);process.exitCode=1;});
