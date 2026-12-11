const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');

const outDir = __dirname;
const columns = ['Test Case ID', 'Module', 'Feature', 'User Role', 'Preconditions', 'Test Data', 'Step-by-step Testing Instructions', 'Expected Result', 'Actual Result', 'Status', 'Severity', 'Bug Description', 'Developer Remarks'];
const cases = [];
function add(id, category, feature, role, preconditions, data, steps, expected, severity = 'Medium', actual = '', status = 'Pending', bug = '', remarks = '') {
  cases.push({ id, category, feature, role, preconditions, data, steps, expected, actual, status, severity, bug, remarks });
}

// Browser and hands-on acceptance cases remain Pending until someone executes them in a browser.
add('TODAY-UI-001','UI Testing','Page rendering and personal heading','Admin, Manager, Member','Local web and API services running; signed-in browser session per role.','Today in Asia/Kolkata; synthetic test fixture.','Open /today. Confirm title, local business date, attendance badge and personal summary. Repeat for all roles.','Today renders without clipping and shows the signed-in user’s personal day.', 'High');
add('TODAY-UI-002','UI Testing','Sidebar navigation to Today','Admin, Manager, Member','Signed-in web session.','Use the Today sidebar item.','Select Today from the sidebar; reload and use browser Back/Forward.','Today route and active navigation state remain correct and the page is still role-authorized.', 'Medium');
add('TODAY-UI-003','UI Testing','Summary cards','Admin, Manager, Member','Authenticated Today response available.','Compare six summary fields with GET /api/v1/today.','Read Open tasks, Overdue tasks, Tasks due today, Follow-ups due today, Overdue follow-ups and visits where displayed.','Visible task/follow-up counts match the API and saved local database rows.', 'High');
add('TODAY-UI-004','UI Testing','Timeline order and labels','Admin, Manager, Member','Saved tasks, follow-ups, attendance or visit exist for the caller.','Mixed saved timestamps in today’s IST window.','Inspect the Today timeline. Open any task or lead link.','Timeline is sorted by stored timestamps; linked details open only when caller is authorized; no time/location is invented.', 'High');
add('TODAY-UI-005','UI Testing','Task detail drilldown','Admin, Manager, Member','At least one caller-assigned task appears in Today.','Use the task assigned to the current synthetic account.','Select a task title or Open task from the timeline.','Task details open for the assigned task; foreign task IDs do not open.', 'High');
add('TODAY-UI-006','UI Testing','Complete task action','Admin, Manager, Member','A pending caller-assigned task is available.','Use a disposable synthetic test task.','Select Mark done, wait for refresh, then inspect task and Today counts.','Task is marked completed; it disappears from active Today tasks; no other user’s task changes.', 'Critical');
add('TODAY-UI-007','UI Testing','Follow-up types and lead drilldown','Admin, Manager, Member','Due follow-ups for Industrial, Retail and TEaaS test leads.','Controlled local synthetic leads and pending follow-ups.','Inspect each lead type in Today. Open its lead link and compare follow-up due state.','Each due follow-up links to its correct lead type and accessible detail page.', 'High');
add('TODAY-UI-008','UI Testing','Complete follow-up action','Admin, Manager, Member','Caller owns the lead; one pending due follow-up is present.','Synthetic pending lead follow-up.','Select Mark done; refresh the lead and Today pages.','Only the owned follow-up is completed and it is no longer shown as pending.', 'Critical');
add('TODAY-UI-009','UI Testing','Reminder list and task link','Admin, Manager, Member','A reminder is addressed to caller for an assigned task.','Synthetic APP reminder.','Inspect reminder due/sent label and open its task.','Only caller-addressed task reminders are shown and the link opens an authorized task.', 'High');
add('TODAY-UI-010','UI Testing','Attendance and saved site visits','Admin, Manager, Member','Saved caller attendance and FieldVisit rows exist.','Check-in/out times and visits from synthetic local fixture.','Inspect attendance badge, saved times, office and visits.','Page shows stored values only and does not create or imply a check-in.', 'High');
add('TODAY-UI-011','UI Testing','Field Activity boundary notice','Admin, Manager, Member','Field Activity actions run outside the Today view.','Saved working-session status, attendance and site visits.','Inspect the Field Activity message when saved visits are empty and non-empty.','Today shows working-day status and explains that planned visits, attendance actions, site visits and GPS work are handled outside this view.', 'Medium');
add('TODAY-UI-012','UI Testing','Loading, empty, and API error states','Admin, Manager, Member','Browser session and ability to use a controlled local response.','Slow response; zero rows; HTTP 401/500.','Observe initial loading; load an empty dataset; simulate an API error and select Retry.','Loading is announced, empty state is useful, and an error is visible without stale counts.', 'High');
add('TODAY-UI-013','UI Testing','Responsive layouts','Admin, Manager, Member','Dashboard UI in a browser with responsive/device toolbar.','Desktop, tablet, 650px and narrow mobile widths.','Resize through target widths; use every action button and link.','Cards, lists, timeline and controls remain readable and usable without horizontal page overflow.', 'Medium');
add('TODAY-UI-014','UI Testing','Browser console and network','Admin, Manager, Member','Browser devtools available.','Navigate Today; refresh; complete a test task and follow-up.','Inspect console and Network panel for Today, task-status and follow-up calls.','No uncaught console errors or unexplained failed requests occur.', 'High');
add('TODAY-UI-015','UI Testing','Role-specific visibility','Admin, Manager, Member','Browser sessions for the three role classes.','Admin, Manager A, Member A, Member C.','Sign in as each role, open Today and compare records with each token’s response.','Every role sees personal assignments and owned lead follow-ups only; Admin does not receive an organization-wide Today list.', 'Critical');

add('TODAY-FUNC-001','Functional Testing','Open task count','Admin, Manager, Member','API and local MySQL available.','OPEN/IN_PROGRESS assignments; exclude COMPLETED/CANCELLED/deleted.','Compare summary.openTasks to the caller’s assigned active task rows.','Count includes only active, non-deleted tasks assigned to the current user.', 'High');
add('TODAY-FUNC-002','Functional Testing','Overdue task count','Admin, Manager, Member','At least one past-due open task and one completed past-due task.','dueAt before now; OPEN/IN_PROGRESS vs COMPLETED.','Compare summary.overdueTasks to qualifying task records.','Only active open/in-progress tasks with dueAt before request time count.', 'High');
add('TODAY-FUNC-003','Functional Testing','Tasks due today count','Admin, Manager, Member','Tasks with dueAt inside and outside the current IST business day.','IST [00:00, next 00:00) window.','Compare summary.tasksDueToday with raw MySQL task rows.','Count matches active caller-assigned records whose dueAt falls within today’s half-open IST window.', 'High');
add('TODAY-FUNC-004','Functional Testing','Follow-up due and overdue counts','Admin, Manager, Member','Owned leads with pending overdue, due-today, future and completed follow-ups.','Industrial, Retail and TEaaS pending and completed states.','Compare summary counts and followUps list with MySQL.','Completed and soft-deleted lead follow-ups are excluded; counts follow their documented IST windows.', 'High');
add('TODAY-FUNC-005','Functional Testing','All three lead follow-up types','Admin, Manager, Member','TodayService Jest test uses caller-owned follow-ups for every lead type.','Industrial, Retail Business and SaaS/TEaaS.','Run TodayService tests and inspect the scoped follow-up query and returned leadType values.','The generic caller-owned query includes Industrial, Retail and TEaaS and returns no Retail margin.', 'High', 'TodayService Jest test returned INDUSTRIAL, RETAIL and TEAAS records from one caller-scoped query; no Retail margin field was present.', 'Pass', '', 'Live browser rendering and persisted-dataset follow-up cases remain Pending in TODAY-UI-007 and TODAY-API-014.');
add('TODAY-FUNC-006','Functional Testing','Multiple-assignee task deduplication','Admin, Manager, Member','A single task is assigned to two Members.','One shared task row with two TaskAssignment rows.','Compare caller task list and counts to Task entity rows.','The task appears once for each authorized assigned user and does not multiply counts.', 'High');
add('TODAY-FUNC-007','Functional Testing','Soft-deleted task and lead exclusion','Admin, Manager, Member','Synthetic soft-deleted rows exist in the isolated fixture.','deletedAt not null.','Query Today and compare deleted row IDs with response.','Deleted tasks and lead follow-ups on deleted leads are absent.', 'High');
add('TODAY-FUNC-008','Functional Testing','Empty dataset handling','Admin, Manager, Member','A safe isolated empty test identity or isolated test DB is available.','No assigned tasks, owned due follow-ups, reminders, visits or attendance.','Load Today for the empty identity.','All counts are zero, lists are empty, and the UI provides useful empty states.', 'Medium');
add('TODAY-FUNC-009','Functional Testing','Reminder lifecycle display','Admin, Manager, Member','Due/sent and overdue-unsent APP reminder rows for caller.','TaskReminder recipient, task assignment, remindAt and sentAt values.','Compare Today reminders to matching database records.','Only addressed reminders for active assigned tasks are shown; labels match stored sent/due state.', 'High');

add('TODAY-API-001','API Testing','Authentication required','Unauthenticated','Local API process available.','No Authorization header.','GET /api/v1/today without a token.','HTTP 401; no personal data is returned.', 'Critical');
add('TODAY-API-002','API Testing','Admin personal response','Admin','Local Admin development login and test data.','Admin’s own assignment and lead-owner records.','Login through /api/v1/auth/login; GET /api/v1/today.','HTTP 200; data is Admin’s own day, not organization-wide records.', 'Critical');
add('TODAY-API-003','API Testing','Manager personal response','Manager','Synthetic Manager login.','Manager’s own assignments and lead ownership.','Login as Manager; GET /api/v1/today.','HTTP 200; team records do not appear unless they are also personal assignments/ownership.', 'Critical');
add('TODAY-API-004','API Testing','Member personal response','Member','Two synthetic Members under separate Managers.','Member A and Member C.','Login as each Member; GET /api/v1/today.','HTTP 200; each payload reflects that Member’s own day.', 'Critical');
add('TODAY-API-015','API Testing','Second Member isolation','Member','Members A and C are under different Managers.','Member A and Member C tokens.','Compare personal task, lead, reminder and visit IDs between the two Today responses.','No Member A-only record appears for Member C, and no Member C-only record appears for Member A.', 'Critical');
add('TODAY-API-016','API Testing','Foreign detail IDs return 404','Member','Member A and Member C have distinct tasks and leads.','Foreign Task and Lead IDs.','GET a foreign /tasks/:id and /leads/:type/:id with Member A token.','Both detail routes return 404 and do not reveal record data.', 'Critical');
add('TODAY-API-005','API Testing','Summary matched to MySQL','Admin, Manager, Member','Access to local grid_v2; synthetic test accounts.','Today summary counts and same request-time IST window.','Compare six response summary fields to independent Prisma counts for each tested identity.','Task, follow-up and visit totals match underlying MySQL records exactly.', 'Critical');
add('TODAY-API-006','API Testing','Query parameter tampering','Admin, Manager, Member','At least two test identities exist.','Append userId/ownerId/assigneeId for a different account.','GET /api/v1/today?userId=<other-user> with the caller token.','The query cannot widen or replace token-derived personal scope.', 'Critical');
add('TODAY-API-007','API Testing','Sensitive margin fields omitted','Admin, Manager, Member','Authenticated sessions for all tested roles.','Retail lead/calc rows with synthetic margin.','Recursively inspect the entire Today JSON response for margin-named properties.','Today response contains no Retail margin fields for any role.', 'Critical');
add('TODAY-API-008','API Testing','Reminder scope','Admin, Manager, Member','Synthetic APP reminder addressed to one Member; unrelated reminders exist.','recipientId and task assignments.','GET Today as recipient and as another Member; compare IDs to MySQL.','Only reminders addressed to the caller and attached to their active assigned tasks are returned.', 'Critical');
add('TODAY-API-009','API Testing','Visible task and follow-up lead drilldowns','Admin, Manager, Member','Today contains task and owned-lead follow-up links.','Visible task and lead IDs.','GET each visible /tasks/:id and /leads/:type/:id.','Every visible detail link returns HTTP 200.', 'Critical');
add('TODAY-API-010','API Testing','Task completion authorization','Member','A Member-owned task and foreign task exist.','POST /tasks/:id/status with COMPLETED.','Complete an owned isolated task, then attempt a foreign task ID; compare DB statuses.','Owned action works; foreign action returns 404 and does not mutate the task.', 'Critical');
add('TODAY-API-011','API Testing','Follow-up completion authorization','Member','Foreign pending follow-up exists.','POST /leads/follow-ups/:id/complete.','Attempt a foreign follow-up and verify no follow-up/task state changed.','Foreign action returns 404 and no out-of-scope state changes.', 'Critical');
add('TODAY-API-012','API Testing','IST boundary response','Admin, Manager, Member','Server clock and DB are available.','23:59 IST and next day 00:00 IST.','Check task/follow-up rows exactly on each half-open boundary.','The previous day excludes next-midnight rows and the new day includes them.', 'High');
add('TODAY-API-013','API Testing','Response has stable empty arrays and schema','Admin, Manager, Member','Authenticated local endpoint.','Empty/no-record identity.','Inspect response keys and JSON types.','Lists remain arrays, summary values remain numbers, and absence is not represented as a false zero record.', 'Medium');
add('TODAY-API-014','API Testing','Saved visits and attendance source','Admin, Manager, Member','Saved Attendance and FieldVisit rows exist.','Caller’s workDate/check-in times.','Compare attendance and visits response IDs/values to database.','Only saved current-day activity is returned; no planned visit, GPS route or location is generated.', 'High');

add('TODAY-PERM-001','Role and Permission Testing','Admin own day, not organization view','Admin','Admin token; Member fixture records exist.','Compare Admin assignments with team fixture assignments.','GET Today as Admin and compare tasks/follow-ups with Admin-owned records.','Admin sees only personal Today records; Dashboard organization-wide visibility does not leak into Today.', 'Critical');
add('TODAY-PERM-002','Role and Permission Testing','Manager own day, not team view','Manager','Manager A token; direct reports have separate records.','Manager and Member A/B records.','GET Today as Manager A and compare task assignments and lead ownership.','Manager receives personal data only, per current contract/task instruction.', 'Critical');
add('TODAY-PERM-003','Role and Permission Testing','Member cannot read another Member’s tasks','Member','Two Members from different Manager teams.','Member C task ID attempted by Member A.','GET Today and direct task details with Member A token.','No other Member’s task or task detail is returned.', 'Critical');
add('TODAY-PERM-004','Role and Permission Testing','Member cannot read another Member’s follow-ups','Member','Two Members own separate leads and follow-ups.','Member C lead/follow-up ID attempted by Member A.','GET Today and follow-up/lead details with Member A token.','No foreign follow-up or lead drilldown is available.', 'Critical');
add('TODAY-PERM-005','Role and Permission Testing','Task status mutation ownership','Admin, Manager, Member','Task action route and test identities.','Foreign task ID.','POST status change for another user’s task.','Only caller-authorized task assignments can be changed by the Today action.', 'Critical');
add('TODAY-PERM-006','Role and Permission Testing','Follow-up mutation ownership','Admin, Manager, Member','Follow-up completion route and owned/foreign leads.','Foreign follow-up ID.','POST complete for a lead outside caller scope.','The lead ownership guard returns 404 and no foreign follow-up/task state changes.', 'Critical');
add('TODAY-PERM-007','Role and Permission Testing','No role can override Today with query filters','Admin, Manager, Member','Valid token; other user IDs are known.','userId, ownerId, assigneeId and leadId query variants.','Repeat GET Today with each foreign query parameter.','The Today scope stays derived from the authenticated caller.', 'Critical');
add('TODAY-PERM-008','Role and Permission Testing','Retail margin privacy in nested links','Admin, Manager, Member','Retail linked-lead/calc records exist.','Retail lead and calculation with synthetic margin.','Inspect Today JSON, task lead relation, follow-up relation and error responses.','No non-Admin surface returns Retail margin fields; Today excludes margin for every role.', 'Critical');
add('TODAY-PERM-009','Role and Permission Testing','Admin and Manager do not inherit broader scope','Admin, Manager','Use Dashboard fixtures spanning teams.','Organization and team rows outside caller’s own day.','Compare Dashboard team scope with Today response.','Today is personal for every role, matching the signed Today completion criterion and user instruction.', 'High');

add('TODAY-DATE-001','Date and Timeline Testing','IST midnight conversion','Admin, Manager, Member','Unit tests and API service available.','UTC instant immediately before/after 18:30Z.','Check istDayBounds and API date around UTC/IST midnight.','Business date changes at midnight Asia/Kolkata, not midnight UTC.', 'High');
add('TODAY-DATE-002','Date and Timeline Testing','Half-open day end','Admin, Manager, Member','Rows at exact start and end instants in isolated data.','from included; to excluded.','Compare the current day and next day response.','A row at from is included; a row at to belongs to the next day only.', 'High');
add('TODAY-DATE-003','Date and Timeline Testing','Task due-today and overdue definitions','Admin, Manager, Member','Saved tasks before now and inside today’s calendar bounds.','OPEN, IN_PROGRESS, COMPLETED.','Compare overdue and due-today API fields with task timestamps/status.','Active overdue uses dueAt before now; due-today uses the current IST calendar day.', 'High');
add('TODAY-DATE-004','Date and Timeline Testing','Follow-up overdue and due-today definitions','Admin, Manager, Member','Pending follow-ups before IST start, inside today and after day end.','completedAt null vs completed.','Compare follow-up summary to database rows.','Overdue follow-ups are before IST day start; due today is the current half-open IST day.', 'High');
add('TODAY-DATE-005','Date and Timeline Testing','Timeline sorted by source timestamps','Admin, Manager, Member','Task, follow-up, visit and check-in timestamps differ.','Stored dueAt, checkInAt and Attendance.checkInAt.','Inspect API timeline ordering and UI ordering.','Timeline is ascending by saved source timestamp and uses stable item IDs.', 'High');
add('TODAY-DATE-006','Date and Timeline Testing','No fabricated time or location','Admin, Manager, Member','Task/follow-up dates and visit records exist.','Rows without stored coordinates/appointment time.','Inspect Today list and timeline.','No location or time is inferred for planned visits or unscheduled records.', 'High');
add('TODAY-DATE-007','Date and Timeline Testing','Reminder due-state date labels','Admin, Manager, Member','Due today, overdue unsent and sent reminder rows exist.','remindAt/sentAt.','Compare reminder labels to stored dates and state.','Sent and overdue labels match stored values; future reminders are not shown for Today.', 'Medium');

add('TODAY-INT-001','Integration Testing','Tasks API completion and Today refresh','Admin, Manager, Member','Task list/status APIs are available.','Caller-owned disposable task.','Complete through Today; inspect GET /tasks/:id and reload Today.','Status persists and Today no longer counts it as active.', 'Critical');
add('TODAY-INT-002','Integration Testing','Lead follow-up to lead detail','Admin, Manager, Member','Owned pending follow-up for each supported type.','Industrial/Retail/TEaaS lead routes.','Open follow-up from Today and check related lead/thread.','Lead detail and follow-up dates match persisted LeadFollowUp records.', 'High');
add('TODAY-INT-003','Integration Testing','Reminder to task detail','Admin, Manager, Member','Caller reminder and assigned task.','APP TaskReminder.','Open task from Today reminder.','Task detail is reachable and reminder association matches the database.', 'High');
add('TODAY-INT-004','Integration Testing','Attendance to Today','Admin, Manager, Member','Attendance row for the caller’s business date.','workDate, checkInAt, checkOutAt, office.','Load Today; compare badge and displayed values with attendance row.','Attendance status and times reflect saved records only.', 'High');
add('TODAY-INT-005','Integration Testing','FieldVisit to Today','Admin, Manager, Member','Saved FieldSession and FieldVisit for caller.','checkInAt, checkOutAt and optional lead.','Load Today and compare saved visit activity.','Saved visits appear; future/planned visit is not fabricated.', 'High');
add('TODAY-INT-006','Integration Testing','Field Activity boundary state','Admin, Manager, Member','Field Activity runs separately from Today.','Saved session, attendance and visits.','Inspect Today data and UI state.','Today reports working-day status and saved activity while directing operational Field Activity actions outside Today.', 'Medium');
add('TODAY-INT-007','Integration Testing','Local synthetic fixture repeatability','Admin','Local development DB and seed Admin configuration.','Run node docs/testing/seed-dashboard-test-data.cjs twice.','Run the fixture seed twice; compare controlled entity counts and reminder row.','Only named synthetic local records are reused/updated; no production data is seeded and no duplicate reminder is added.', 'High');
add('TODAY-INT-008','Integration Testing','Browser automation availability','All roles','Browser automation host discovery.','Local web URL http://localhost:3000/today.','Request browser inventory and open local Today.','Browser host is available for visual, responsive, console and Network checks.', 'Medium', 'Browser access host returned unavailable; no tab was opened. Manual UI cases remain Pending.', 'Blocked', 'Browser verification could not execute in this environment.', 'Use the manual guide after a browser access host is available.');

add('TODAY-REG-001','Regression Testing','Backend build','Developer','Current Today and Dashboard code.','npm.cmd run build in backend/.','Run backend production build.','Build completes without TypeScript/Nest errors.', 'High', 'Backend production build completed successfully after Today service/action changes.', 'Pass');
add('TODAY-REG-002','Regression Testing','Backend automated tests','Developer','Jest suite available.','All backend suites.','Run npm.cmd test -- --runInBand in backend/.','All backend automated tests pass, including Today boundaries and ownership checks.', 'Critical', '11 suites and 47 tests passed.', 'Pass');
add('TODAY-REG-003','Regression Testing','Frontend typecheck','Developer','Frontend dependencies available.','Today React page and CSS module.','Run npm.cmd run typecheck --workspace frontend.','TypeScript reports no errors.', 'High', 'Frontend TypeScript check passed after the Today page change.', 'Pass');
add('TODAY-REG-004','Regression Testing','Frontend production build','Developer','Frontend dependencies and local environment.','Next.js production build.','Run npm.cmd run build:web.','Production build completes and Today route is generated.', 'High');
add('TODAY-REG-005','Regression Testing','Mobile typecheck','Developer','Mobile workspace dependencies.','No native Today changes are expected.','Run npm.cmd run typecheck --workspace mobile.','Mobile remains type-safe; no claim of Today implementation on native.', 'Medium');
add('TODAY-REG-006','Regression Testing','Prisma validation and migration status','Developer','Local MySQL target confirmed as grid_v2.','No migration should be required.','Run Prisma validate and migrate status read-only.','Schema is valid and applied migrations are current; no migration is applied during this check.', 'Critical');
add('TODAY-REG-007','Regression Testing','Task status ownership regression','Developer, Admin, Manager, Member','Foreign task ID exists in synthetic test data.','Member A attempts Member C task.','Run API check and task service unit test.','Out-of-scope status change returns 404 before a mutation.', 'Critical', 'Live API returned 404 and confirmed the synthetic foreign task status did not change.', 'Pass', 'Task status mutation was previously missing a caller-scope check.', 'Ownership check is enforced in TasksService before status update.');
add('TODAY-REG-008','Regression Testing','Follow-up completion ownership regression','Developer, Admin, Manager, Member','Foreign pending follow-up exists.','Member A attempts Member C follow-up.','Run live API check and LeadsService scope unit test.','Out-of-scope completion returns 404 and does not update follow-up or linked task.', 'Critical', 'Live API returned 404 with follow-up unchanged; service unit test passed.', 'Pass', 'Follow-up completion previously updated by ID without validating lead scope.', 'Lead ownership check added before either record is updated.');
add('TODAY-REG-009','Regression Testing','Today payload margin privacy regression','Admin, Manager, Member','Retail calculation fixture exists.','All nested response paths.','Recursively inspect role payloads returned by live API.','No Retail margin field appears in Today payload for any tested role.', 'Critical');
add('TODAY-REG-010','Regression Testing','IST half-open query windows','Developer','TodayService unit tests available.','A fixed Asia/Kolkata date with UTC rollover.','Run TodayService tests for IST bounds and task/follow-up date query construction.','Task and follow-up day filters include the start and exclude the next-day boundary.', 'High', 'TodayService unit assertions passed for UTC-to-IST day bounds and [start, next start) task/follow-up filters.', 'Pass');

const apiEvidencePath = path.resolve('.tmp/today-api-results.json');
let apiEvidence = null;
if (fs.existsSync(apiEvidencePath)) apiEvidence = JSON.parse(fs.readFileSync(apiEvidencePath, 'utf8'));
function setFromEvidence(caseId, resultName) {
  const test = cases.find(item => item.id === caseId);
  const result = apiEvidence?.results?.find(item => item.name === resultName);
  if (test && result) { test.status = result.status; test.actual = result.detail; if (result.status === 'Fail') test.bug = 'The executed local API assertion did not match its expected result.'; }
}
setFromEvidence('TODAY-API-001', 'unauthenticated Today denied');
setFromEvidence('TODAY-API-002', 'admin Today response');
setFromEvidence('TODAY-API-003', 'manager-a Today response');
setFromEvidence('TODAY-API-004', 'member-a Today response');
const memberIsolation = cases.find(item => item.id === 'TODAY-API-015');
if (memberIsolation && apiEvidence) {
  const rows = ['member-a','member-c'].map(key => apiEvidence.results.find(item => item.name === `${key} personal record lists`));
  memberIsolation.status = rows.every(item => item?.status === 'Pass') ? 'Pass' : rows.some(item => item?.status === 'Fail') ? 'Fail' : 'Pending';
  memberIsolation.actual = rows.map(item => item?.detail ?? 'Not executed').join(' | ');
}
function setAggregate(caseId, names) {
  const test = cases.find(item => item.id === caseId);
  const rows = names.map(name => apiEvidence?.results?.find(item => item.name === name));
  if (test && rows.every(Boolean)) {
    test.status = rows.every(item => item.status === 'Pass') ? 'Pass' : rows.some(item => item.status === 'Fail') ? 'Fail' : 'Pending';
    test.actual = rows.map(item => `${item.name}: ${item.detail}`).join('\n');
    if (test.status === 'Fail') test.bug = 'At least one executed role assertion did not match the expected result.';
  }
}
for (const role of ['admin','manager-a','member-a','member-c']) {
  setAggregate('TODAY-API-005', [`${role} Today KPI database cross-check`]);
  setAggregate('TODAY-API-006', [`${role} query filter tampering`]);
  setAggregate('TODAY-API-007', [`${role} Retail margin privacy`]);
  setAggregate('TODAY-API-008', [`${role} personal record lists`]);
  setAggregate('TODAY-API-009', [`${role} task drilldowns`, `${role} follow-up lead drilldowns`]);
}
setAggregate('TODAY-API-007', ['admin Retail margin privacy','manager-a Retail margin privacy','member-a Retail margin privacy','member-c Retail margin privacy']);
setAggregate('TODAY-API-008', ['admin personal record lists','manager-a personal record lists','member-a personal record lists','member-c personal record lists']);
setAggregate('TODAY-API-009', ['admin task drilldowns','admin follow-up lead drilldowns','manager-a task drilldowns','manager-a follow-up lead drilldowns','member-a task drilldowns','member-a follow-up lead drilldowns','member-c task drilldowns','member-c follow-up lead drilldowns']);
setAggregate('TODAY-API-016', ['Member foreign task detail scope','Member foreign follow-up lead detail scope']);
setAggregate('TODAY-API-014', ['admin attendance database cross-check','manager-a attendance database cross-check','member-a attendance database cross-check','member-c attendance database cross-check','admin personal record lists','manager-a personal record lists','member-a personal record lists','member-c personal record lists']);
setAggregate('TODAY-API-005', ['admin Today KPI database cross-check','manager-a Today KPI database cross-check','member-a Today KPI database cross-check','member-c Today KPI database cross-check']);
setAggregate('TODAY-API-006', ['admin query filter tampering','manager-a query filter tampering','member-a query filter tampering','member-c query filter tampering']);
setAggregate('TODAY-PERM-008', ['admin Retail margin privacy','manager-a Retail margin privacy','member-a Retail margin privacy','member-c Retail margin privacy']);
setFromEvidence('TODAY-API-010', 'personal task completion action');
setFromEvidence('TODAY-API-011', 'Member foreign follow-up mutation blocked');
setFromEvidence('TODAY-PERM-005', 'Member foreign task mutation blocked');
setFromEvidence('TODAY-PERM-006', 'Member foreign follow-up mutation blocked');
setFromEvidence('TODAY-PERM-007', 'member-a query filter tampering');
setFromEvidence('TODAY-PERM-008', 'member-a Retail margin privacy');
setFromEvidence('TODAY-PERM-009', 'admin Today response');

const workbook = new ExcelJS.Workbook();
workbook.creator = 'Grid V2 local verification';
workbook.subject = 'Phase 1 Today module verification';
workbook.title = 'Today Module Testing';
workbook.description = 'Manual and API verification cases. Only executed cases are marked Pass.';
workbook.calcProperties.fullCalcOnLoad = true;
workbook.calcProperties.forceFullCalc = true;
const sheetNames = ['Testing Summary','UI Testing','Functional Testing','API Testing','Role and Permission Testing','Date and Timeline Testing','Integration Testing','Regression Testing','Bug Tracker'];
const categories = {
  'UI Testing': 'UI Testing', 'Functional Testing': 'Functional Testing', 'API Testing': 'API Testing',
  'Role and Permission Testing': 'Role and Permission Testing', 'Date and Timeline Testing': 'Date and Timeline Testing',
  'Integration Testing': 'Integration Testing', 'Regression Testing': 'Regression Testing',
};
const statusColors = { Pass: 'E2F0D9', Fail: 'FCE4D6', Pending: 'FFF2CC', Blocked: 'D9EAF7' };
function styleHeader(row) {
  row.height = 34;
  row.eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF233B50' } }; cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; cell.alignment = { vertical: 'middle', wrapText: true }; cell.border = { bottom: { style: 'thin', color: { argb: 'FF336B87' } } }; });
}
function addTable(ws, list, headerRow) {
  const header = ws.getRow(headerRow); columns.forEach((label, index) => { header.getCell(index + 1).value = label; }); styleHeader(header);
  list.forEach((item, index) => {
    const row = ws.getRow(headerRow + index + 1);
    const values = [item.id, item.category, item.feature, item.role, item.preconditions, item.data, item.steps, item.expected, item.actual, item.status, item.severity, item.bug, item.remarks];
    values.forEach((value, i) => { row.getCell(i + 1).value = value; row.getCell(i + 1).alignment = { vertical: 'top', wrapText: true }; });
    row.height = 42;
    row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${statusColors[item.status] ?? 'FFFFFF'}` } };
    row.getCell(10).font = { bold: true, color: { argb: 'FF233B50' } };
    if (index % 2 === 1) row.eachCell((cell, col) => { if (col !== 10) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F8FA' } }; });
  });
  const lastRow = headerRow + list.length;
  ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: Math.max(headerRow, lastRow), column: columns.length } };
  ws.dataValidations.add(`J${headerRow + 1}:J${Math.max(headerRow + list.length, headerRow + 1)}`, { type: 'list', allowBlank: false, formulae: ['"Pending,Pass,Fail,Blocked"'] });
  const widths = [18,24,32,22,42,36,54,54,48,14,14,52,54];
  widths.forEach((width, i) => { ws.getColumn(i + 1).width = width; });
  ws.views = [{ state: 'frozen', ySplit: headerRow, xSplit: 0, topLeftCell: `A${headerRow + 1}` }];
}

for (const sheetName of sheetNames) {
  const ws = workbook.addWorksheet(sheetName);
  ws.getCell('A2').value = 'Grid V2 · Phase 1 · Today';
  ws.getCell('A2').font = { bold: true, size: 16, color: { argb: 'FF233B50' } };
  ws.mergeCells('A2:M2');
  ws.getCell('A3').value = sheetName;
  ws.getCell('A3').font = { italic: true, color: { argb: 'FF336B87' }, size: 10 };
  ws.mergeCells('A3:M3');
  ws.getRow(4).height = 8;
  ws.getColumn(1).width = 18;
  if (sheetName === 'Testing Summary') {
    ws.getCell('A5').value = 'Execution status'; ws.getCell('A5').font = { bold: true, color: { argb: 'FF233B50' } };
    ws.getCell('A6').value = 'Status'; ws.getCell('B6').value = 'Count'; styleHeader(ws.getRow(6));
    ['Pass','Fail','Pending','Blocked'].forEach((status, i) => { const r = 7 + i; ws.getCell(`A${r}`).value = status; ws.getCell(`A${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${statusColors[status]}` } }; ws.getCell(`B${r}`).value = { formula: `COUNTIF(J14:J${13 + cases.length},A${r})`, result: cases.filter(item => item.status === status).length }; });
    ws.getCell('D6').value = 'Total test cases'; ws.getCell('D6').font = { bold: true }; ws.getCell('E6').value = { formula: `COUNTA(A14:A${13 + cases.length})`, result: cases.length };
    ws.getCell('A12').value = 'Change Status using the dropdown after executing the case. Keep all unexecuted manual cases Pending.';
    ws.mergeCells('A12:M12'); ws.getCell('A12').alignment = { wrapText: true };
    addTable(ws, cases, 13);
  } else if (sheetName === 'Bug Tracker') {
    const tracker = cases.filter(item => item.status === 'Fail' || item.status === 'Blocked' || item.bug);
    addTable(ws, tracker.length ? tracker : [
      { id: 'TODAY-BUG-000', category: 'Bug Tracker', feature: 'No confirmed product defect', role: 'All roles', preconditions: 'Current Today verification evidence reviewed.', data: 'Executed unit, build and API checks.', steps: 'Add an entry only when a reproducible defect is found.', expected: 'Confirmed defects are recorded and linked to a regression case.', actual: 'No open product defect is confirmed. Browser automation access is tracked as a verification blocker.', status: 'Pending', severity: '—', bug: '', remarks: 'Do not treat the browser host limitation as a product bug.' },
    ], 5);
  } else {
    const list = cases.filter(item => item.category === categories[sheetName]);
    addTable(ws, list, 5);
  }
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
const csv = [columns, ...cases.map(item => [item.id,item.category,item.feature,item.role,item.preconditions,item.data,item.steps,item.expected,item.actual,item.status,item.severity,item.bug,item.remarks])].map(row => row.map(csvCell).join(',')).join('\r\n');
fs.writeFileSync(path.join(outDir, 'TODAY_TESTING.csv'), `\uFEFF${csv}`);

const results = apiEvidence?.results ?? [];
const getResult = name => results.find(item => item.name === name);
const roleKeys = ['admin','manager-a','member-a','member-c'];
const kpiRows = roleKeys.map(key => {
  const item = getResult(`${key} Today KPI database cross-check`);
  if (!item?.detail) return `| ${key} | Pending | Pending |`;
  const raw = item.detail.match(/DB=(\{.*\})\.$/);
  const values = raw ? JSON.parse(raw[1]) : {};
  return `| ${key} | ${values.openTasks ?? '—'} | ${values.overdueTasks ?? '—'} | ${values.tasksDueToday ?? '—'} | ${values.overdueFollowUps ?? '—'} | ${values.followUpsDueToday ?? '—'} | ${values.siteVisits ?? '—'} |`;
});
const passCount = cases.filter(item => item.status === 'Pass').length;
const pendingCount = cases.filter(item => item.status === 'Pending').length;
const failCount = cases.filter(item => item.status === 'Fail').length;
const blockedCount = cases.filter(item => item.status === 'Blocked').length;
const manual = `# Today module manual testing guide\n\nUpdated 2026-12-11 (Asia/Kolkata). This workbook is not an acceptance claim. Browser automation host discovery returned unavailable, so every unexecuted browser case is Pending. Local HTTP smoke checks returned 200 for /, /login, /today and API health; this is not a visual or interaction pass.\n\n## Local URLs\n\n- Web login: http://localhost:3000/login\n- Today: http://localhost:3000/today\n- API health: http://127.0.0.1:5000/api/v1/health\n- Swagger: http://127.0.0.1:5000/api/docs\n\n## Safe development accounts and data\n\n1. Start the local MySQL service and confirm the target is the development database \`grid_v2\`. Do not run a reset or migration for this test.\n2. Start the backend and frontend with \`npm.cmd run dev:api\` and \`npm.cmd run dev:web\`.\n3. If the synthetic Dashboard/Today data is absent, run \`node docs/testing/seed-dashboard-test-data.cjs\`. It uses existing authenticated APIs for test accounts, tasks, leads and reminders, plus synthetic Attendance/FieldVisit schema rows. It does not target production and is designed to reuse fixture rows on rerun.\n4. Admin login uses only the local \`SEED_ADMIN_EMAIL\` and \`SEED_ADMIN_PASSWORD\` values in ignored \`backend/.env\`. Manager A and Members A/C login details are in ignored \`.tmp/dashboard-test-accounts.json\`; read them only on this machine and do not copy the file into tracked docs or share it. These are synthetic local test accounts, not production credentials.\n5. Keep fixture data isolated to local \`grid_v2\`; do not run the fixture seeder against production.\n\nThe fixture contains eight synthetic leads (Industrial 4, Retail 2, TEaaS 2), multiple lead stages, two Managers and three Members across two teams, four tasks (two open, one in progress, one completed, two overdue, one multi-assignee), pending due-today and overdue follow-ups, one APP task reminder, and three saved Attendance/FieldVisit pairs. Planned visits and GPS routes are not represented by this fixture because those workflows are not implemented.\n\n## Controlled Today KPI values\n\nThese figures are read from the local API test’s underlying MySQL cross-check at the recorded run time. They can change when the IST day changes or when fixture records are updated; rerun the API check and regenerate this workbook to refresh the expected values.\n\n| Role/account | Open tasks | Overdue tasks | Tasks due today | Overdue follow-ups | Follow-ups due today | Saved visits |\n|---|---:|---:|---:|---:|---:|---:|\n${kpiRows.join('\n')}\n\n## Manual browser sequence\n\n1. Sign in as Admin, Manager A, Member A, and Member C in separate browser profiles/sessions. Open \`/today\` for each.\n2. Compare each personal summary and rows to \`GET /api/v1/today\` with that account’s access token. Do not share or record tokens.\n3. Check the sidebar, date and status badge, summary cards, chronological timeline, task/follow-up links, reminder list, attendance and saved visit records. Admin and Manager Today must remain personal.\n4. Use a disposable synthetic task assigned to the current Member to exercise Mark done. Confirm status persisted and it disappears from active Today. Do not complete fixture or client records.\n5. Use only a disposable follow-up owned by the signed-in test account to exercise Mark done; confirm foreign IDs return 404 and do not mutate records.\n6. Resize to desktop, tablet and narrow mobile. Check loading, empty and error/retry states. Inspect browser console and Network requests.\n7. Confirm planned visits, location and GPS tracking are reported unavailable. Do not grant browser location permission for this Today verification.\n\n## Status and evidence\n\n- Current generated cases: ${cases.length}; Pass ${passCount}, Fail ${failCount}, Pending ${pendingCount}, Blocked ${blockedCount}.\n- Change a case to Pass only after executing all stated steps successfully. Record observed values in Actual Result; record defect and severity before marking Fail.\n- API evidence is generated by \`node docs/testing/run-today-api-checks.cjs\` and stored without tokens or passwords in ignored \`.tmp/today-api-results.json\`.\n- Automated checks: backend production build, backend Jest, frontend typecheck, frontend production build, mobile typecheck, Prisma validation and migration status. Only test results actually run for this checkout are recorded in \`docs/TESTING_REPORT.md\`.\n- Browser access host error: unavailable. UI, responsive, visual, console and browser Network cases remain Pending.\n- Native Today is not integrated; the mobile workbook case remains a manual implementation/acceptance boundary, not a Pass.\n`;
fs.writeFileSync(path.join(outDir, 'TODAY_MANUAL_TESTING.md'), manual);

workbook.xlsx.writeFile(path.join(outDir, 'TODAY_TESTING.xlsx')).then(() => {
  console.log(JSON.stringify({ workbook: 'docs/testing/TODAY_TESTING.xlsx', csv: 'docs/testing/TODAY_TESTING.csv', manualGuide: 'docs/testing/TODAY_MANUAL_TESTING.md', cases: cases.length, pass: passCount, fail: failCount, pending: pendingCount, blocked: blockedCount, sheets: sheetNames }));
}).catch(error => { console.error(error.message); process.exitCode = 1; });
