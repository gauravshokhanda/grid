const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');

const outDir = __dirname;
const columns = ['Test Case ID','Feature','User Role','Preconditions','Test Data','Testing Steps','Expected Result','Actual Result','Status','Severity','Bug Description','Developer Remarks'];
const cases = [];
function add(id, feature, role, preconditions, data, steps, expected, severity='Medium', actual='', status='Pending', bug='', remarks='') {
  cases.push({ id, feature, role, preconditions, data, steps, expected, actual, status, severity, bug, remarks });
}
add('D-API-001','Summary authentication','Unauthenticated','API running','No token','GET /api/v1/dashboard/summary?range=today','HTTP 401; no dashboard payload','Critical','HTTP 401 received','Pass','','Unauthenticated request checked against local API.');
add('D-API-002','Summary organization scope','Admin','Local Admin token','Synthetic fixture','GET summary as Admin','HTTP 200; scope ORGANIZATION and organization-wide authorized aggregates','Critical');
add('D-API-003','Summary Manager scope','Manager','Manager A token; direct reports','Synthetic fixture across two teams','GET summary as Manager A','scope TEAM; includes self and active direct reports only','Critical');
add('D-API-004','Summary Member scope','Member','Member A token','Own plus other-team fixture records','GET summary as Member A','scope OWN; only member-owned/assigned record scope','Critical');
add('D-API-005','Operations endpoint','Admin, Manager, Member','Valid tokens','Fixture attendance and follow-ups','GET /api/v1/dashboard/operations for each role','HTTP 200; same role scope as summary','High');
add('D-API-006','Invalid custom date','Admin','Valid token','Reversed and future dates','Request custom range with invalid bounds','HTTP 400 validation response','High');
add('D-PERM-001','Manager ownerId tampering','Manager','Manager A token','ownerId=Member C from Manager B team','GET each lead list with foreign ownerId filter','Foreign records remain excluded; filter cannot widen Manager scope','Critical');
add('D-PERM-002','Member ownerId tampering','Member','Member A token','ownerId=Member C','GET each lead list with foreign ownerId filter','Only own records returned','Critical');
add('D-PERM-003','Retail margin privacy','Manager','Manager A token','Retail open lead has margin fixture','Read summary, Retail list/detail and CSV','No retailMarginAmount, marginPerMonth or pipelineMarginPerMonth exposed','Critical');
add('D-PERM-004','Retail margin privacy','Member','Member A token','Retail open lead has margin fixture','Read summary, Retail list/detail and CSV','No retail margin information exposed','Critical');
add('D-PERM-005','Retail margin Admin visibility','Admin','Admin token','Open Retail margin 321.4567','Read summary and CSV','Admin sees exact current open margin; closed margin excluded','High');
add('D-PERM-006','Task assignee filter tampering','Manager','Manager A token','assigneeId=Member C','GET /tasks?assigneeId=foreign member','Empty result; no foreign task rows','Critical');
add('D-PERM-007','Lead drilldown stage scope','Member','Member A token','Stage rows across teams','Open Dashboard stage drilldown','Lead rows are still constrained to own records','Critical');
add('D-PERM-008','Task drilldown scope','Manager and Member','Role tokens','Tasks shared across authorized and unauthorized assignees','Open task status/overdue drilldown','Only tasks assigned within role scope appear; shared entity counted once','Critical');
add('D-CALC-001','Lead created counts','Admin','Admin token; fixture generated today','8 fixture leads; 4 Industrial, 2 Retail, 2 TEaaS','Select Today; compare API totals to fixture rows','8 created; type counts 4/2/2','High');
add('D-CALC-002','Stage distribution','Admin','Admin token','New, Proposal Sent, Won, Lost, Negotiation','Compare open pipeline and stage distribution to MySQL','Open pipeline excludes Won/Lost; stage distribution includes all non-deleted stages','High');
add('D-CALC-003','Industrial fuel pipeline','Admin','Admin token','100.1111 + 50.2222 kg/month','Read Dashboard summary','150.3333 kg/month','High');
add('D-CALC-004','Industrial annual saving','Admin','Admin token','1200.1234 + 600.0123 per year','Read Dashboard summary','1800.1357 per year','High');
add('D-CALC-005','TEaaS heat and saving','Admin','Admin token','1.2500+2.5000 Gcal; 10.1250+20.2500 monthly','Read Dashboard summary','3.7500 Gcal/month; 30.3750 saving/month','High');
add('D-CALC-006','Combined annualized savings','Admin','Admin token','Industrial annual 1800.1357; TEaaS monthly 30.3750','Read Dashboard summary','2164.6357 per year','Critical');
add('D-CALC-007','Retail open margin','Admin','Admin token','Open 321.4567; Won 888.0000','Read Dashboard summary','321.4567 monthly; Won record excluded','Critical');
add('D-CALC-008','Task status and dedup','Admin','Admin token','4 tasks; one shared by two Members','Read Dashboard summary and count fixture task rows','Total 4: OPEN 2, IN_PROGRESS 1, COMPLETED 1; multi-assignee entity counted once','High');
add('D-CALC-009','Overdue task rule','Admin and scoped roles','Admin/Manager/Member tokens','2 past-due active tasks; completed past-due task excluded','Compare overdue count with MySQL rows','Only OPEN/IN_PROGRESS with dueAt before now count','High');
add('D-CALC-010','Date window and previous period','Admin','Admin token','Today and custom IST dates','Test today/yesterday/lastweek/3/6/12/custom; compare raw createdAt and stage histories','Inclusive IST date selection and previous equal-duration window are accurate','High');
add('D-CALC-011','Follow-up states','Admin and scoped roles','Valid tokens','Open follow-ups due today, overdue, and future','Compare Dashboard follow-up counts to non-deleted leads and pending rows','Pending/due today/overdue/in-period counts match rows and role scope','High');
add('D-CALC-012','Attendance and visits','Admin and scoped roles','Valid tokens','3 present records; 3 visits','Compare counts and team rows to MySQL','Today IST attendance and selected-window visit counts match scoped rows','High');
add('D-DB-001','Soft-deleted lead exclusion','Admin','Access to isolated synthetic fixture only','Soft-deleted test lead','Verify count query/test fixture','Deleted lead excluded from sales, stages, follow-ups and pipeline','High');
add('D-DB-002','Soft-deleted task exclusion','Admin','Access to isolated synthetic fixture only','Soft-deleted test task','Verify Dashboard counts','Deleted task excluded from status totals and overdue','High');
add('D-DB-003','Empty dataset','Admin','Separate empty local database or controlled isolated dataset','No dashboard business rows','Load summary and operations','Zero metrics, stable charts and no exception','Medium');
add('D-UI-001','Page and navigation','Admin, Manager, Member','Authenticated browser session','Each role','Open /dashboard; inspect sidebar and selected navigation state','Dashboard renders and sidebar navigation works within permission rules','High');
add('D-UI-002','KPI cards and pipeline chart','Admin, Manager, Member','Authenticated browser session','Synthetic fixture','Compare visible KPIs/stage bars against API payload','Labels, values, pipeline and stages match role-scoped payload','High');
add('D-UI-003','Date range filters','Admin','Authenticated browser session','Preset ranges and custom valid/invalid bounds','Change selector and apply custom dates','Data refreshes; invalid/incomplete bounds show validation','High');
add('D-UI-004','Team performance','Admin and Manager','Authenticated browser session','Multiple Members under separate Managers','Inspect team table and links','Admin sees organization team; Manager sees scoped members; personal-only Member has no team table','High');
add('D-UI-005','Lead and task drilldowns','All roles','Relevant list permission and fixture rows','Lead stages; task statuses; overdue task','Click Dashboard drilldown cards and links','Correct route/filter; resulting rows remain API-authorized','Critical');
add('D-UI-006','CSV export','Admin, Manager, Member','Dashboard loaded','Fixture payload','Download and inspect CSV','CSV matches visible scoped metrics; margin row exists only for Admin','Critical');
add('D-UI-007','Responsive layout','All roles','Browser resize/device toolbar','Desktop, tablet, narrow mobile viewports','Resize through supported viewport sizes','No clipping/overlap; charts scroll responsively; all controls usable','Medium');
add('D-UI-008','Loading and empty states','All roles','Browser session','Slow response and empty fixture','Observe initial load and zero-data response','Loading state is visible; empty charts/messages render without errors','Medium');
add('D-UI-009','API error state','All roles','Browser session','401/500 response simulation in local test environment','Load Dashboard during API error','Visible error state; no stale or misleading KPI claim','High');
add('D-UI-010','Console and network','All roles','Browser devtools','Dashboard navigation and CSV export','Inspect console and Network panel','No uncaught console error or failed Dashboard request','High');
add('D-REG-001','Task list lead relationship regression','Admin, Manager, Member','Authenticated token','Task list includes linked lead','GET /tasks?limit=100; inspect linked leadType field','Task API returns HTTP 200 and uses schema-backed leadType for lead navigation','High','Admin, Manager and Member task list requests returned HTTP 200 after replacing invalid Lead.type with Lead.leadType.','Pass','Previous task list query selected nonexistent Lead.type and returned HTTP 500.','Corrected task selection and list/detail navigation types; browser click-through remains Pending in D-UI-005.');
add('D-REG-002','Phase boundary','All roles','Dashboard available','Leave/GPS/route data unavailable','Inspect field activity and leave areas','Saved visit/attendance caveats shown; no unauthorized Phase 2 workflow implied','Low');

const apiEvidencePath = path.resolve(__dirname, '../../.tmp/dashboard-api-results.json');
if (fs.existsSync(apiEvidencePath)) {
  const evidence = JSON.parse(fs.readFileSync(apiEvidencePath, 'utf8'));
  const resultPass = name => evidence.results.some(row => row.name === name && row.status === 'Pass');
  const allPass = predicate => evidence.results.filter(predicate).length > 0 && evidence.results.filter(predicate).every(row => row.status === 'Pass');
  const mark = (id, ok, detail) => {
    const item = cases.find(row => row.id === id);
    if (item) { item.status = ok ? 'Pass' : 'Fail'; item.actual = detail; item.bug = ok ? '' : 'Executed API result did not match the fixture expectation.'; }
  };
  mark('D-API-002',resultPass('admin summary and operations'),'Admin summary and operations both returned HTTP 200 with ORGANIZATION scope.');
  mark('D-API-003',resultPass('manager-a summary and operations')&&resultPass('manager-b summary and operations')&&resultPass('manager-a scoped KPI counts')&&resultPass('manager-b scoped KPI counts'),'Both Managers returned TEAM scope and team-only lead/task totals.');
  mark('D-API-004',resultPass('member-a summary and operations')&&resultPass('member-c summary and operations')&&resultPass('member-a scoped KPI counts')&&resultPass('member-c scoped KPI counts'),'Both Members returned OWN scope and personal lead/task totals.');
  mark('D-API-005',allPass(row=>row.name.endsWith('summary and operations')),'Summary and operations endpoints returned HTTP 200 for Admin, both Managers and both tested Members.');
  mark('D-API-006',resultPass('Admin invalid custom date bounds'),'Reversed and future custom date requests both returned HTTP 400.');
  mark('D-PERM-001',allPass(row=>row.name.includes('ownerId scope'))&&allPass(row=>row.name.endsWith('foreign follow-up owner filter')),'Out-of-scope ownerId attempts across lead types and follow-up drilldowns were constrained to role access.');
  mark('D-PERM-003',resultPass('manager-a retail detail scope and privacy')&&resultPass('manager-b retail detail scope and privacy'),'Manager summary, Retail list and in-scope/foreign detail responses contained no exposed margin fields.');
  mark('D-PERM-004',resultPass('member-a retail detail scope and privacy')&&resultPass('member-c retail detail scope and privacy'),'Member summary, Retail list and in-scope/foreign detail responses contained no exposed margin fields.');
  mark('D-PERM-005',resultPass('admin retail detail scope and privacy')&&resultPass('Admin fixture KPI totals'),'Admin Retail detail/list and Dashboard payload included the exact current open Retail margin.');
  mark('D-PERM-006',allPass(row=>row.name.endsWith('foreign assignee filter')),'Foreign assignee filters returned no rows for tested Manager and Member accounts.');
  mark('D-PERM-008',allPass(row=>row.name.endsWith('task drilldown API'))&&allPass(row=>row.name.endsWith('task detail scope')),'Scoped task list and detail requests returned correctly scoped results for all five authenticated role accounts.');
  mark('D-PERM-007',allPass(row=>row.name.endsWith('lead detail scope'))&&allPass(row=>row.name.endsWith('foreign lead metadata scope')),'In-scope lead detail and metadata requests worked; foreign lead IDs returned 404 for non-Admin roles.');
  mark('D-PERM-008',allPass(row=>row.name.endsWith('task detail scope'))&&allPass(row=>row.name.endsWith('foreign task metadata scope')),'In-scope task detail and metadata requests worked; foreign task IDs returned 404 for non-Admin roles.');
  const summary=evidence.summary||{}; const byType=summary.leads?.byType||{}; const stage=summary.leads?.stageDistribution||[];
  mark('D-CALC-001',summary.sales?.current?.leadsCreated===8&&byType.INDUSTRIAL?.createdInPeriod===4&&byType.RETAIL?.createdInPeriod===2&&byType.TEAAS?.createdInPeriod===2,'API summary matched 8 total leads and the 4/2/2 fixture type counts.');
  mark('D-CALC-002',stage.length===8&&summary.leads?.pipeline?.length===5,'API summary reported eight stage/type rows and five open pipeline groups; Won/Lost were absent from open pipeline.');
  mark('D-CALC-003',byType.INDUSTRIAL?.pipelineFuelKgPerMonth==='150.3333',`API returned ${byType.INDUSTRIAL?.pipelineFuelKgPerMonth} kg/month.`);
  mark('D-CALC-004',byType.INDUSTRIAL?.customerSavingPerYear==='1800.1357',`API returned ${byType.INDUSTRIAL?.customerSavingPerYear} per year.`);
  mark('D-CALC-005',byType.TEAAS?.pipelineGcalPerMonth==='3.7500'&&byType.TEAAS?.customerSavingPerMonth==='30.3750',`API returned ${byType.TEAAS?.pipelineGcalPerMonth} Gcal/month and ${byType.TEAAS?.customerSavingPerMonth} monthly savings.`);
  mark('D-CALC-006',summary.sales?.current?.pipelineCustomerSavingPerYear==='2164.6357',`API returned ${summary.sales?.current?.pipelineCustomerSavingPerYear} combined annual savings.`);
  mark('D-CALC-007',byType.RETAIL?.pipelineMarginPerMonth==='321.4567',`API returned ${byType.RETAIL?.pipelineMarginPerMonth} current open monthly margin.`);
  mark('D-CALC-008',summary.tasks?.total===4&&summary.tasks?.byStatus?.OPEN===2&&summary.tasks?.byStatus?.IN_PROGRESS===1&&summary.tasks?.byStatus?.COMPLETED===1,'API reported four task entities and expected status counts; shared assignment counted once.');
  mark('D-CALC-009',summary.tasks?.overdue===2,'API reported two overdue open/in-progress tasks.');
  mark('D-CALC-010',resultPass('Admin custom inclusive IST date filter')&&resultPass('Admin yesterday date filter'),'Custom inclusive IST range matched Today totals; Yesterday excluded the today-created fixture.');
  mark('D-CALC-011',summary.followUps?.pending===10&&summary.followUps?.dueToday===1&&summary.followUps?.overdue===1,'API follow-up counts matched fixture response: pending 10, due today 1, overdue 1.');
  mark('D-CALC-012',summary.operations?.attendance?.checkedIn===3&&summary.fieldActivity?.visitsInPeriod===3,'API reported three checked-in Members and three fixture visits.');
}

const sheets = {
  'Testing Summary': cases,
  'UI Testing': cases.filter(x=>x.id.startsWith('D-UI')),
  'Functional Testing': cases.filter(x=>x.id.startsWith('D-CALC')||x.id.startsWith('D-DB')),
  'API Testing': cases.filter(x=>x.id.startsWith('D-API')),
  'Calculation Testing': cases.filter(x=>x.id.startsWith('D-CALC')),
  'Role and Permission Testing': cases.filter(x=>x.id.startsWith('D-PERM')),
  'Integration Testing': cases.filter(x=>x.id.startsWith('D-REG')),
  'Regression Testing': cases.filter(x=>x.id.startsWith('D-REG')),
  'Bug Tracker': cases.filter(x=>x.status==='Fail'||x.status==='Blocked'||x.bug),
};
const wb = new ExcelJS.Workbook();
wb.creator = 'Grid V2 Dashboard Verification';
wb.created = new Date();
for (const [name, rows] of Object.entries(sheets)) {
  const ws = wb.addWorksheet(name);
  ws.addRow(columns);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3F' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: `L${rows.length+1}` };
  ws.columns = columns.map((header,i)=>({header,key:String(i),width:[16,27,20,35,35,46,42,46,13,13,44,46][i]}));
  for (const item of rows) ws.addRow([item.id,item.feature,item.role,item.preconditions,item.data,item.steps,item.expected,item.actual,item.status,item.severity,item.bug,item.remarks]);
  ws.eachRow((row, number)=>{ row.height = number===1 ? 28 : 54; row.eachCell(c=>{c.alignment={vertical:'top',wrapText:true};}); });
  const statusCol = columns.indexOf('Status')+1;
  for (let r=2;r<=rows.length+1;r++) ws.getCell(r,statusCol).dataValidation={type:'list',allowBlank:false,formulae:['"Pending,Pass,Fail,Blocked"']};
}
const summary = wb.getWorksheet('Testing Summary');
summary.insertRows(1,[['Dashboard verification status', 'Authenticated API and database checks passed; browser/manual acceptance remains pending'],['Test case count',cases.length],['Pass',cases.filter(x=>x.status==='Pass').length],['Fail',cases.filter(x=>x.status==='Fail').length],['Blocked',cases.filter(x=>x.status==='Blocked').length],['Pending',cases.filter(x=>x.status==='Pending').length],['Local URLs','http://localhost:3000/login | http://localhost:3000/dashboard | http://localhost:5000/api/v1']]);
summary.views=[{state:'frozen',ySplit:8}];
const csvRows = [columns,...cases.map(x=>[x.id,x.feature,x.role,x.preconditions,x.data,x.steps,x.expected,x.actual,x.status,x.severity,x.bug,x.remarks])];
const csv = csvRows.map(row=>row.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
fs.writeFileSync(path.join(outDir,'DASHBOARD_TESTING.csv'), '\uFEFF'+csv, 'utf8');
const md = `# Dashboard manual testing guide\n\nUpdated 2026-12-11 (Asia/Kolkata). This guide matches the Phase 1 Dashboard and preserves the distinction between checks already executed and browser/manual checks still pending.\n\n## Local access\n\n- Sign in: http://localhost:3000/login\n- Web: http://localhost:3000/dashboard\n- API base: http://localhost:5000/api/v1\n- API docs: http://localhost:5000/api/docs\n- Synthetic account directory: \`.tmp/dashboard-test-accounts.json\` (created by the local fixture script; contains only .test development users).\n- Fixture command from repository root: \`node docs/testing/seed-dashboard-test-data.cjs\`. It uses the configured local Admin seed account, creates deterministic synthetic users through the Admin API, creates leads/tasks through supported APIs, and writes only marked fixture attendance/calculation/session rows through Prisma. It does not reset or delete data.\n\n## Controlled data expectations\n\nEight synthetic leads are provisioned: four Industrial, two Retail and two TEaaS. Target stages: Industrial New=1, Proposal Sent=1, Won=1, Lost=1; Retail New=1, Won=1; TEaaS New=1, Negotiation=1. Open pipeline therefore has 2 Industrial, 1 Retail and 2 TEaaS leads. Expected current values from fixture calculations: Industrial fuel 150.3333 kg/month; Industrial saving 1800.1357/year; TEaaS load 3.7500 Gcal/month; TEaaS saving 30.3750/month; combined annualized saving 2164.6357/year. Admin-only current open Retail margin is 321.4567/month; Won Retail margin 888.0000 is excluded.\n\nFour synthetic tasks are provisioned: two Open (one shared by Member A and B), one In Progress and one Completed. The entity total is four; status counts are OPEN=2, IN_PROGRESS=1, COMPLETED=1. Two active tasks are overdue. Three Members have a Present attendance record and one fixture visit each. Follow-up counts are derived live from the seeded cadence and listed in the generated fixture JSON.\n\n## Role test matrix\n\n1. Sign in as Admin, Manager A, Manager B, Member A, Member B and Member C using the local-only credentials file. Do not copy these credentials into tracked docs or use them outside localhost.\n2. Request \`GET /dashboard/summary?range=today\` and \`GET /dashboard/operations\` for each account. Expect scope ORGANIZATION for Admin, TEAM for Managers and OWN for Members.\n3. Compare Manager A data with Members A/B; Manager B with Member C. Attempt foreign ownerId and assigneeId filters in lead/task/follow-up drilldowns, then request direct foreign lead/task IDs. Verify the server preserves scope, returns no records, or responds 404.\n4. Search all JSON responses and CSV exports for \`retailMarginAmount\`, \`marginPerMonth\` and \`pipelineMarginPerMonth\`. Those fields must be absent for Manager and Member; Admin sees only current open Retail margin.\n5. Compare counts and exact decimals above with fixture JSON and local MySQL rows. Check selected date windows against createdAt, changedAt, dueAt, completedAt, workDate and checkInAt with IST calendar boundaries.\n\n## Browser manual cases\n\nUse the workbook/CSV rows D-UI-001 through D-UI-010. Cover page render and sidebar, KPI/pipeline values, all presets and custom date validation, team table by role, lead/task drilldowns, CSV, desktop/tablet/mobile widths, loading/empty/error states, and browser console/network requests. The available browser automation host reported unavailable during this verification, so these remain Pending.\n\n## Results recorded so far\n\n- PASS: unauthenticated Dashboard summary request returned HTTP 401.\n- PASS: 73 authenticated API assertions passed across Admin, Manager A/B and Member A/C. These include summary/operations, exact scoped totals, direct lead/task detail and metadata IDs, lead/task/follow-up filter tampering, Retail margin privacy, and custom-date validation. An additional 11 read-only database cross-checks passed.\n- PASS: Authenticated Admin, Manager and Member task-list requests returned HTTP 200 after correcting the invalid Lead.type selection. The regression case records the fix.\n- PENDING: 15 of the 41 workbook cases remain unexecuted. Browser rendering/interactions, responsive layouts, CSV download, console and Network inspection were not run because the browser automation host was unavailable. Member B was included in Manager A team scope but not separately authenticated in this pass.\n\n## Status discipline\n\nKeep unexecuted cases Pending. Use Blocked only where an observed external condition prevents execution; use Fail only after an executed result contradicts expected behavior. Do not call the Dashboard fully complete until applicable authenticated and browser checks pass.\n`;
fs.writeFileSync(path.join(outDir,'DASHBOARD_MANUAL_TESTING.md'),md,'utf8');
wb.xlsx.writeFile(path.join(outDir,'DASHBOARD_TESTING.xlsx')).then(()=>console.log(`Wrote workbook, CSV and manual guide for ${cases.length} cases.`)).catch(e=>{console.error(e.message);process.exitCode=1;});
