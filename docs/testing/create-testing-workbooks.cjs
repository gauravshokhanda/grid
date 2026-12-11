/**
 * Generates DASHBOARD_TESTING.xlsx and TODAY_TESTING.xlsx
 * Run: node docs/testing/create-testing-workbooks.cjs
 */
const ExcelJS = require('../../node_modules/exceljs');
const path = require('path');

const STATUS_OPTS = ['Pending', 'Pass', 'Fail', 'Blocked'];
const SEVERITY_OPTS = ['Critical', 'High', 'Medium', 'Low'];

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3F' } };
const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
const ALT_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5FAF7' } };
const FAIL_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE8E8' } };
const PASS_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F5E9' } };

const COLUMNS = [
  { header: 'ID', key: 'id', width: 10 },
  { header: 'Module', key: 'module', width: 16 },
  { header: 'Feature', key: 'feature', width: 22 },
  { header: 'User Role', key: 'role', width: 12 },
  { header: 'Preconditions', key: 'precond', width: 28 },
  { header: 'Test Data', key: 'data', width: 24 },
  { header: 'Test Steps', key: 'steps', width: 36 },
  { header: 'Expected Result', key: 'expected', width: 32 },
  { header: 'Actual Result', key: 'actual', width: 28 },
  { header: 'Status', key: 'status', width: 12 },
  { header: 'Severity', key: 'severity', width: 12 },
  { header: 'Bug Description', key: 'bug', width: 28 },
  { header: 'Developer Remarks', key: 'remarks', width: 28 },
];

function addSheet(wb, sheetName, cases) {
  const ws = wb.addWorksheet(sheetName);
  ws.columns = COLUMNS;

  // Header row
  const headerRow = ws.getRow(1);
  headerRow.eachCell(cell => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF0D3D27' } } };
  });
  headerRow.height = 30;

  cases.forEach((tc, idx) => {
    const row = ws.addRow({
      id: tc.id,
      module: tc.module,
      feature: tc.feature,
      role: tc.role,
      precond: tc.precond,
      data: tc.data,
      steps: tc.steps,
      expected: tc.expected,
      actual: '',
      status: 'Pending',
      severity: tc.severity || 'Medium',
      bug: '',
      remarks: '',
    });

    // Alternate row fill
    if (idx % 2 === 1) {
      row.eachCell(cell => { if (!cell.fill || cell.fill.fgColor?.argb === undefined) cell.fill = ALT_FILL; });
    }

    row.height = 42;
    row.eachCell(cell => {
      cell.alignment = { vertical: 'top', wrapText: true };
      cell.border = { bottom: { style: 'hair', color: { argb: 'FFD0C8B8' } } };
    });

    // Status dropdown
    const statusCell = row.getCell('status');
    ws.dataValidations.add(`${statusCell.address}`, {
      type: 'list', allowBlank: false,
      formulae: [`"${STATUS_OPTS.join(',')}"`],
    });

    // Severity dropdown
    const sevCell = row.getCell('severity');
    ws.dataValidations.add(`${sevCell.address}`, {
      type: 'list', allowBlank: false,
      formulae: [`"${SEVERITY_OPTS.join(',')}"`],
    });
  });

  // Freeze top row
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + COLUMNS.length)}1` };
  return ws;
}

// ─── DASHBOARD TEST CASES ────────────────────────────────────────────
const DASHBOARD_CASES = [
  // UI
  { id: 'D-UI-01', module: 'Dashboard', feature: 'Page load', role: 'Admin', precond: 'Logged in as Admin', data: 'Default state', steps: '1. Navigate to /dashboard', expected: 'Dashboard loads with current month KPIs', severity: 'Critical' },
  { id: 'D-UI-02', module: 'Dashboard', feature: 'Date range filter', role: 'Admin', precond: 'Dashboard loaded', data: 'Range=This week', steps: '1. Select "This week" from dropdown\n2. Observe KPI cards update', expected: 'All KPIs update to this week data', severity: 'High' },
  { id: 'D-UI-03', module: 'Dashboard', feature: 'Date range — prev month', role: 'Admin', precond: 'Dashboard loaded', data: 'Range=Previous month', steps: '1. Select "Previous month"', expected: 'Cards show previous calendar month data', severity: 'Medium' },
  { id: 'D-UI-04', module: 'Dashboard', feature: 'Date range — FY', role: 'Admin', precond: 'Dashboard loaded', data: 'Range=Current FY', steps: '1. Select "Current FY"', expected: 'Cards show Apr 1 – Mar 31 current FY data', severity: 'Medium' },
  { id: 'D-UI-05', module: 'Dashboard', feature: 'Operations row', role: 'Admin', precond: 'At least 1 overdue task exists', data: 'Overdue task', steps: '1. Load dashboard\n2. Check Operations section', expected: 'Overdue Tasks count matches overdue tasks in DB', severity: 'Critical' },
  { id: 'D-UI-06', module: 'Dashboard', feature: 'Drill-down — overdue tasks', role: 'Admin', precond: 'Overdue Tasks card visible', data: '', steps: '1. Click overdue tasks card', expected: 'Navigates to /tasks filtered by overdue', severity: 'High' },
  { id: 'D-UI-07', module: 'Dashboard', feature: 'Drill-down — follow-ups', role: 'Admin', precond: 'Follow-ups due card visible', data: '', steps: '1. Click follow-ups due card', expected: 'Navigates to /leads/follow-ups?status=pending', severity: 'High' },
  { id: 'D-UI-08', module: 'Dashboard', feature: 'Pipeline chart — Industrial', role: 'Admin', precond: 'At least 1 industrial lead', data: '', steps: '1. View Pipeline by Stage section', expected: 'Stage bars show correct counts per stage', severity: 'High' },
  { id: 'D-UI-09', module: 'Dashboard', feature: 'Team performance table', role: 'Admin', precond: 'At least 1 team member', data: '', steps: '1. View Team Performance section', expected: 'Table shows all team members with correct stats', severity: 'High' },
  { id: 'D-UI-10', module: 'Dashboard', feature: 'Team table hidden for Member', role: 'Member', precond: 'Logged in as Member', data: '', steps: '1. Load /dashboard as Member', expected: 'Team Performance section is NOT shown', severity: 'Critical' },
  // API
  { id: 'D-API-01', module: 'Dashboard API', feature: 'GET /dashboard/summary', role: 'Admin', precond: 'Valid admin token', data: 'range=month', steps: '1. GET /api/v1/dashboard/summary?range=month with Bearer token', expected: 'HTTP 200 with dateRange, operations, leads, tasks, followUps, team fields', severity: 'Critical' },
  { id: 'D-API-02', module: 'Dashboard API', feature: 'GET /dashboard/operations', role: 'Admin', precond: 'Valid admin token', data: '', steps: '1. GET /api/v1/dashboard/operations', expected: 'HTTP 200 with overdueTasks, followUpsDueToday, overdueFollowUps, checkedInToday', severity: 'High' },
  { id: 'D-API-03', module: 'Dashboard API', feature: 'Auth required', role: 'None', precond: 'No auth token', data: '', steps: '1. GET /api/v1/dashboard/summary without token', expected: 'HTTP 401 Unauthorized', severity: 'Critical' },
  { id: 'D-API-04', module: 'Dashboard API', feature: 'Member scope', role: 'Member', precond: 'Valid member token', data: '', steps: '1. GET /api/v1/dashboard/summary as Member', expected: 'Only own leads/tasks returned, team is null', severity: 'Critical' },
  // Calculation
  { id: 'D-CALC-01', module: 'Dashboard Calc', feature: 'Industrial kg/mo sum', role: 'Admin', precond: '2 industrial leads with calculations', data: 'Lead A: 10000 kg/mo, Lead B: 5000 kg/mo', steps: '1. Load dashboard\n2. Check Industrial pipeline kg/mo', expected: 'Shows 15,000 kg/mo', severity: 'High' },
  { id: 'D-CALC-02', module: 'Dashboard Calc', feature: 'Won in period uses stage history', role: 'Admin', precond: 'Lead moved to WON this month', data: '', steps: '1. Set range=month\n2. Check "Won this period" KPI', expected: 'Count matches leads with WON stage history in period', severity: 'High' },
  { id: 'D-CALC-03', module: 'Dashboard Calc', feature: 'No cross-period data bleed', role: 'Admin', precond: 'Lead created last month, range=this month', data: '', steps: '1. Set range=month\n2. Check createdInPeriod', expected: 'Last month lead NOT counted in this month', severity: 'High' },
  { id: 'D-CALC-04', module: 'Dashboard Calc', feature: 'Empty DB returns zeros', role: 'Admin', precond: 'No leads in DB', data: '', steps: '1. Load dashboard with no data', expected: 'All counts show 0, no errors', severity: 'Medium' },
  // Permission
  { id: 'D-PERM-01', module: 'Dashboard Perm', feature: 'Retail margin hidden from Manager', role: 'Manager', precond: 'Valid manager token', data: '', steps: '1. GET /dashboard/summary as Manager', expected: 'pipelineMarginPerMonth field absent or undefined', severity: 'Critical' },
  { id: 'D-PERM-02', module: 'Dashboard Perm', feature: 'Retail margin visible to Admin', role: 'Admin', precond: 'At least 1 retail lead with calculation', data: '', steps: '1. GET /dashboard/summary as Admin', expected: 'pipelineMarginPerMonth present with correct value', severity: 'Critical' },
  { id: 'D-PERM-03', module: 'Dashboard Perm', feature: 'Manager sees only team data', role: 'Manager', precond: 'Manager with 2 direct reports', data: '', steps: '1. Load dashboard as Manager', expected: 'Only own and direct report leads shown', severity: 'Critical' },
  // DB
  { id: 'D-DB-01', module: 'Dashboard DB', feature: 'Soft-deleted leads excluded', role: 'Admin', precond: '1 lead soft-deleted (deletedAt set)', data: '', steps: '1. Load dashboard', expected: 'Deleted lead not counted in any metric', severity: 'High' },
  { id: 'D-DB-02', module: 'Dashboard DB', feature: 'Soft-deleted tasks excluded', role: 'Admin', precond: '1 task soft-deleted', data: '', steps: '1. Load dashboard', expected: 'Deleted task not counted', severity: 'High' },
  // Regression
  { id: 'D-REG-01', module: 'Dashboard Reg', feature: 'Dashboard does not break leads pages', role: 'Admin', precond: '', data: '', steps: '1. Load /leads/industrial after viewing dashboard', expected: 'Industrial leads page works normally', severity: 'Medium' },
];

// ─── TODAY TEST CASES ────────────────────────────────────────────────
const TODAY_CASES = [
  // UI
  { id: 'T-UI-01', module: 'Today', feature: 'Page load', role: 'Member', precond: 'Logged in', data: '', steps: '1. Navigate to /today', expected: 'Page loads with today\'s date, task counts, follow-up counts', severity: 'Critical' },
  { id: 'T-UI-02', module: 'Today', feature: 'Check-in status', role: 'Member', precond: 'Attendance record for today exists', data: '', steps: '1. Load /today', expected: '"Checked in HH:MM" badge shown', severity: 'High' },
  { id: 'T-UI-03', module: 'Today', feature: 'Not checked in', role: 'Member', precond: 'No attendance record today', data: '', steps: '1. Load /today', expected: '"Not checked in" badge shown (grey)', severity: 'Medium' },
  { id: 'T-UI-04', module: 'Today', feature: 'Upcoming tasks shown', role: 'Member', precond: 'At least 1 open task assigned to member', data: '', steps: '1. Load /today\n2. View "Your tasks" section', expected: 'Task row visible with title, priority, due date', severity: 'High' },
  { id: 'T-UI-05', module: 'Today', feature: 'Task row links to task detail', role: 'Member', precond: 'Task visible in list', data: '', steps: '1. Click task row', expected: 'Navigates to /tasks/[id]', severity: 'High' },
  { id: 'T-UI-06', module: 'Today', feature: 'Follow-ups due list shown', role: 'Member', precond: 'At least 1 pending follow-up due today', data: '', steps: '1. Load /today\n2. View "Follow-ups due today" section', expected: 'Follow-up row visible with lead name', severity: 'High' },
  { id: 'T-UI-07', module: 'Today', feature: 'Follow-up row links to lead', role: 'Member', precond: 'Follow-up visible', data: '', steps: '1. Click lead name in follow-up row', expected: 'Navigates to correct lead detail page', severity: 'High' },
  { id: 'T-UI-08', module: 'Today', feature: 'Overdue tasks count alert', role: 'Member', precond: '2 overdue tasks', data: '', steps: '1. Load /today', expected: 'Overdue tasks stat card shows 2 in red/danger color', severity: 'Medium' },
  { id: 'T-UI-09', module: 'Today', feature: 'Empty state — no tasks', role: 'Member', precond: 'No tasks assigned', data: '', steps: '1. Load /today', expected: '"No open tasks assigned to you." shown', severity: 'Medium' },
  { id: 'T-UI-10', module: 'Today', feature: 'Refresh button', role: 'Member', precond: '', data: '', steps: '1. Click Refresh button', expected: 'Page data reloads', severity: 'Low' },
  { id: 'T-UI-11', module: 'Today', feature: 'Quick links visible', role: 'Member', precond: '', data: '', steps: '1. Load /today', expected: 'Quick Links panel shows follow-ups, calendar, dashboard links', severity: 'Low' },
  { id: 'T-UI-12', module: 'Today', feature: 'Dashboard quick link', role: 'Member', precond: '', data: '', steps: '1. Click "Dashboard" in quick links', expected: 'Navigates to /dashboard', severity: 'Low' },
  // API
  { id: 'T-API-01', module: 'Today API', feature: 'GET /today returns all fields', role: 'Member', precond: 'Valid token', data: '', steps: '1. GET /api/v1/today', expected: 'HTTP 200 with openTasks, overdueTasks, tasksDueToday, followUpsDue, checkedIn, upcomingTasks, followUpsDueList', severity: 'Critical' },
  { id: 'T-API-02', module: 'Today API', feature: 'Auth required', role: 'None', precond: '', data: '', steps: '1. GET /api/v1/today without token', expected: 'HTTP 401', severity: 'Critical' },
  { id: 'T-API-03', module: 'Today API', feature: 'Tasks scoped to logged-in user', role: 'Member', precond: 'Task assigned to other user only', data: '', steps: '1. GET /api/v1/today as Member B', expected: 'Other user\'s tasks not in upcomingTasks', severity: 'Critical' },
  // Integration
  { id: 'T-INT-01', module: 'Today Integration', feature: 'Task completion updates today', role: 'Member', precond: 'Task assigned to member, today page loaded', data: '', steps: '1. Mark task as COMPLETED via /tasks/:id/status\n2. Reload /today', expected: 'openTasks count decreases by 1', severity: 'High' },
  { id: 'T-INT-02', module: 'Today Integration', feature: 'Follow-up completion updates count', role: 'Member', precond: 'Pending follow-up due today', data: '', steps: '1. POST /leads/follow-ups/:id/complete\n2. Reload /today', expected: 'followUpsDue count decreases', severity: 'High' },
  { id: 'T-INT-03', module: 'Today Integration', feature: 'New task appears in today', role: 'Member', precond: 'No tasks assigned', data: '', steps: '1. Create task due today assigned to member\n2. Reload /today', expected: 'Task appears in upcomingTasks', severity: 'High' },
  // DB
  { id: 'T-DB-01', module: 'Today DB', feature: 'Deleted tasks not shown', role: 'Member', precond: 'Task soft-deleted', data: '', steps: '1. Load /today', expected: 'Deleted task not in upcomingTasks', severity: 'High' },
  { id: 'T-DB-02', module: 'Today DB', feature: 'IST day boundaries used', role: 'Member', precond: 'Task due at 23:30 IST today', data: '', steps: '1. Load /today', expected: 'Task counted in today\'s due tasks', severity: 'Medium' },
];

async function run() {
  const outDir = path.join(__dirname);

  // Dashboard workbook
  const wb1 = new ExcelJS.Workbook();
  wb1.creator = 'Grid V2 Test Framework';
  wb1.created = new Date();

  addSheet(wb1, 'UI Testing', DASHBOARD_CASES.filter(c => c.id.startsWith('D-UI')));
  addSheet(wb1, 'API Testing', DASHBOARD_CASES.filter(c => c.id.startsWith('D-API')));
  addSheet(wb1, 'Calculation Testing', DASHBOARD_CASES.filter(c => c.id.startsWith('D-CALC')));
  addSheet(wb1, 'Permission Testing', DASHBOARD_CASES.filter(c => c.id.startsWith('D-PERM')));
  addSheet(wb1, 'Database Testing', DASHBOARD_CASES.filter(c => c.id.startsWith('D-DB')));
  addSheet(wb1, 'Regression Testing', DASHBOARD_CASES.filter(c => c.id.startsWith('D-REG')));
  addSheet(wb1, 'All Test Cases', DASHBOARD_CASES);

  await wb1.xlsx.writeFile(path.join(outDir, 'DASHBOARD_TESTING.xlsx'));
  console.log('Created DASHBOARD_TESTING.xlsx');

  // Today workbook
  const wb2 = new ExcelJS.Workbook();
  wb2.creator = 'Grid V2 Test Framework';
  wb2.created = new Date();

  addSheet(wb2, 'UI Testing', TODAY_CASES.filter(c => c.id.startsWith('T-UI')));
  addSheet(wb2, 'API Testing', TODAY_CASES.filter(c => c.id.startsWith('T-API')));
  addSheet(wb2, 'Integration Testing', TODAY_CASES.filter(c => c.id.startsWith('T-INT')));
  addSheet(wb2, 'Database Testing', TODAY_CASES.filter(c => c.id.startsWith('T-DB')));
  addSheet(wb2, 'All Test Cases', TODAY_CASES);

  await wb2.xlsx.writeFile(path.join(outDir, 'TODAY_TESTING.xlsx'));
  console.log('Created TODAY_TESTING.xlsx');
}

run().catch(e => { console.error(e); process.exit(1); });
