const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });

const databaseName = new URL(process.env.DATABASE_URL).pathname.slice(1);
if (databaseName !== 'grid_v2') throw new Error('Office checks require the local grid_v2 database.');
const base = process.env.OFFICES_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const tokens = {};
const results = [];
function check(name, ok, detail) {
  results.push({ name, status: ok ? 'Pass' : 'Fail', detail });
  if (!ok) throw new Error(`${name}: ${detail}`);
}
async function login(key) {
  const account = key === 'admin' ? { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD } : { email: accounts[key].email, password: accounts[key].password };
  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch(`${base}/auth/web/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account) });
    if (response.status !== 429 || attempt === 1) break;
    await new Promise(resolve => setTimeout(resolve, 61_000));
  }
  const body = await response.json();
  if (!response.ok) throw new Error(`Synthetic ${key} login returned HTTP ${response.status}.`);
  tokens[key] = body.accessToken;
  return body.user;
}
async function request(key, method, route, data) {
  const response = await fetch(`${base}${route}`, { method, headers: { Authorization: `Bearer ${tokens[key]}`, ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
  return { status: response.status, body: await response.json().catch(() => null) };
}
(async () => {
  await login('admin'); await login('manager-a'); const member = await login('member-a');
  const offices = await request('admin', 'GET', '/admin/offices');
  check('Admin office list', offices.status === 200 && Array.isArray(offices.body), `HTTP ${offices.status}`);
  for (const role of ['manager-a', 'member-a']) {
    const denied = await request(role, 'GET', '/admin/offices');
    check(`${role} office list denied`, denied.status === 403, `HTTP ${denied.status}`);
    const deniedSchedule = await request(role, 'GET', '/admin/reporting-schedules');
    check(`${role} schedule list denied`, deniedSchedule.status === 403, `HTTP ${deniedSchedule.status}`);
  }
  const name = `OFFICES-SYNTHETIC-${Date.now()}`;
  const override = await request('admin', 'POST', '/admin/offices', { name, address: 'Synthetic local test office', latitude: 0, longitude: 0, active: true, checkInRadiusMeters: 120 });
  check('Office radius override rejected', override.status === 400, `HTTP ${override.status}`);
  const created = await request('admin', 'POST', '/admin/offices', { name, address: 'Synthetic local test office', latitude: 0, longitude: 0, active: true });
  check('Office create enforces 200 m', created.status === 201 && created.body.checkInRadiusMeters === 200, `HTTP ${created.status}`);
  const id = created.body.id;
  const users = await request('admin', 'GET', '/admin/users');
  check('Admin staff list includes synthetic Member', users.status === 200 && users.body.some(row => row.id === member.id), `HTTP ${users.status}`);
  const priorOfficeId = users.body.find(row => row.id === member.id).officeId;
  const assigned = await request('admin', 'PATCH', `/admin/users/${member.id}`, { officeId: id });
  check('Member office assignment persisted', assigned.status === 200 && assigned.body.officeId === id, `HTTP ${assigned.status}`);
  const searched = await request('admin', 'GET', `/admin/offices?q=${encodeURIComponent(name)}`);
  check('Office name search', searched.status === 200 && searched.body.some(row => row.id === id), `HTTP ${searched.status}`);
  const changed = await request('admin', 'PATCH', `/admin/offices/${id}`, { name, address: 'Synthetic local test office edited', latitude: 0, longitude: 0, active: false });
  check('Office edit and deactivate', changed.status === 200 && changed.body.active === false && changed.body.address.endsWith('edited'), `HTTP ${changed.status}`);
  const inactiveAssignment = await request('admin', 'PATCH', `/admin/users/${member.id}`, { officeId: id });
  check('Inactive office assignment rejected', inactiveAssignment.status === 400, `HTTP ${inactiveAssignment.status}`);
  const restoredOffice = await request('admin', 'PATCH', `/admin/users/${member.id}`, { officeId: priorOfficeId });
  check('Synthetic Member office restored', restoredOffice.status === 200 && restoredOffice.body.officeId === priorOfficeId, `HTTP ${restoredOffice.status}`);
  const deniedWrite = await request('manager-a', 'PATCH', `/admin/offices/${id}`, { name, active: true });
  check('Manager office change denied', deniedWrite.status === 403, `HTTP ${deniedWrite.status}`);
  const invalid = await request('admin', 'PATCH', `/admin/users/${member.id}/reporting-schedule`, { timezone: 'UTC' });
  check('Non-IST schedule rejected', invalid.status === 400, `HTTP ${invalid.status}`);
  const scheduleList = await request('admin', 'GET', '/admin/reporting-schedules');
  check('Admin reporting schedule list', scheduleList.status === 200 && Array.isArray(scheduleList.body), `HTTP ${scheduleList.status}`);
  const priorSchedule = scheduleList.body.find(row => row.userId === member.id);
  const testSchedule = { officeCheckIn: '09:15', reportDue: '10:00', workStart: '09:00', workEnd: '18:00', graceMinutes: 30, activeDaysMask: 31, timezone: 'Asia/Kolkata' };
  const saved = await request('admin', 'PATCH', `/admin/users/${member.id}/reporting-schedule`, testSchedule);
  check('Reporting schedule saved in MySQL', saved.status === 200 && saved.body.officeCheckIn === '09:15' && saved.body.activeDaysMask === 31, `HTTP ${saved.status}`);
  const today = await request('member-a', 'GET', '/today');
  check('Today returns saved schedule', today.status === 200 && today.body.reportingSchedule?.officeCheckIn === '09:15', `HTTP ${today.status}`);
  const session = await request('member-a', 'GET', '/field-activity/session');
  check('Working Session returns saved schedule', session.status === 200 && session.body.reportingSchedule?.officeCheckIn === '09:15', `HTTP ${session.status}`);
  const officeAudit = await request('admin', 'GET', `/admin/system-activity?action=OFFICE_CREATED&q=${encodeURIComponent(id)}`);
  check('Office create appears in System Activity', officeAudit.status === 200 && officeAudit.body.data.some(row => row.entityId === id), `HTTP ${officeAudit.status}`);
  const scheduleAudit = await request('admin', 'GET', '/admin/system-activity?action=REPORTING_SCHEDULE_SAVED');
  check('Schedule save appears in System Activity', scheduleAudit.status === 200 && scheduleAudit.body.data.some(row => row.entityId === saved.body.id), `HTTP ${scheduleAudit.status}`);
  if (priorSchedule) {
    const restored = await request('admin', 'PATCH', `/admin/users/${member.id}/reporting-schedule`, { officeCheckIn: priorSchedule.officeCheckIn, reportDue: priorSchedule.reportDue, workStart: priorSchedule.workStart, workEnd: priorSchedule.workEnd, graceMinutes: priorSchedule.graceMinutes, activeDaysMask: priorSchedule.activeDaysMask, timezone: priorSchedule.timezone });
    check('Synthetic Member schedule restored', restored.status === 200, `HTTP ${restored.status}`);
  }
  const evidence = { finishedAt: new Date().toISOString(), assertions: results.length, passed: results.filter(row => row.status === 'Pass').length, failed: results.filter(row => row.status === 'Fail').length, results };
  fs.writeFileSync('.tmp/offices-settings-api-evidence.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ assertions: evidence.assertions, passed: evidence.passed, failed: evidence.failed, evidenceFile: '.tmp/offices-settings-api-evidence.json' }));
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(async () => {
  for (const token of Object.values(tokens)) await fetch(`${base}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => undefined);
});
