const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
require('dotenv').config({ path: 'backend/.env', quiet: true });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const base = process.env.ROLES_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const results = []; let completed = false;
const stamp = Date.now();
const createdUsers = [], createdRoles = [];
let admin, existingRuns = [], dashboardMemberId, previousDashboardManager, dashboardManagerCaptured = false;
function check(name, ok) { results.push({ name, status: ok ? 'Pass' : 'Fail' }); if (!ok) throw Error(name); }
async function api(token, route, method = 'GET', body) {
  const r = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function login(email, password) { const r = await api(null, '/auth/login', 'POST', { email, password }); if (r.status !== 201) throw Error('Synthetic login failed'); return r.body.accessToken; }
const grants = (scope = 'OWN', actions = ['view']) => [{ moduleKey: 'TASKS', scope, actions }, { moduleKey: 'RETAIL_LEADS', scope, actions: ['view'] }, { moduleKey: 'TODAY', scope: 'OWN', actions: ['view'] }];
(async () => {
  const target = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(target.hostname) || target.pathname !== '/grid_v2') throw Error('Local grid_v2 required');
  await prisma.$queryRawUnsafe('SELECT 1');
  admin = await login(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD);
  check('Unauthenticated role access denied', (await api(null, '/admin/roles')).status === 401);
  const payload = { name: `Roles QA ${stamp}`, description: 'Synthetic dynamic role verification', active: true, grants: grants() };
  const created = await api(admin, '/admin/roles', 'POST', payload);
  check('Admin creates custom role', created.status === 201);
  const role = created.body; createdRoles.push(role.id);
  check('Duplicate role name rejected', (await api(admin, '/admin/roles', 'POST', payload)).status === 409);
  const copy = await api(admin, `/admin/roles/${role.id}/duplicate`, 'POST', { name: payload.name + ' copy' });
  check('Custom role duplicates grants', copy.status === 201 && copy.body.grants.length === 3); createdRoles.push(copy.body.id);
  const users = [];
  for (let i = 0; i < 3; i++) {
    const password = randomBytes(24).toString('base64url');
    const email = `roles-${stamp}-${i}@example.test`;
    const r = await api(admin, '/admin/users', 'POST', { email, password, displayName: `Roles QA ${i}`, roleId: role.id, ...(i === 1 ? { managerId: users[0].id } : {}) });
    check(`Custom role assigned to synthetic user ${i}`, r.status === 201 && r.body.roleId === role.id);
    createdUsers.push(r.body.id); users.push({ id: r.body.id, token: await login(email, password) });
  }
  const token = users[0].token;
  check('Custom role cannot manage roles', (await api(token, '/admin/roles')).status === 403);
  check('Custom role cannot assign itself Admin', (await api(token, `/admin/users/${users[0].id}`, 'PATCH', { roleId: (await prisma.role.findUnique({ where: { key: 'ADMIN' } })).id })).status === 403);
  check('View-only create denied', (await api(token, '/tasks', 'POST', { title: 'Unauthorized task' })).status === 403);
  check('Assignment selector requires Assign', (await api(token, '/auth/assignment-options?module=TASKS')).status === 403);
  const tasks = [], leads = [];
  for (let i = 0; i < 3; i++) {
    tasks.push(await prisma.task.create({ data: { title: `Roles scope QA ${stamp} ${i}`, createdBy: users[i].id, dueAt: new Date(), assignments: { create: { userId: users[i].id } } } }));
    leads.push(await prisma.lead.create({ data: { companyName: `Roles scope QA ${stamp} ${i}`, leadType: 'RETAIL', ownerId: users[i].id } }));
  }
  for (const [scope, expected] of [['OWN', 1], ['TEAM', 2], ['ALL', 3]]) {
    check(`Save ${scope} scope`, (await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: grants(scope) })).status === 200);
    const list = await api(token, `/tasks?search=${encodeURIComponent('Roles scope QA ' + stamp)}`);
    check(`${scope} task list visibility`, list.status === 200 && list.body.total === expected);
    const leadList = await api(token, `/leads/retail?search=${encodeURIComponent('Roles scope QA ' + stamp)}`);
    check(`${scope} lead list visibility`, leadList.status === 200 && leadList.body.total === expected);
    const kanban = await api(token, '/tasks/kanban');
    check(`${scope} kanban visibility`, kanban.status === 200 && Object.values(kanban.body).flat().filter(t => tasks.some(x => x.id === t.id)).length === expected);
    const today = new Date().toISOString().slice(0, 10);
    const calendar = await api(token, `/tasks/calendar?from=${today}T00:00:00Z&to=${today}T23:59:59Z`);
    check(`${scope} calendar visibility`, calendar.status === 200 && calendar.body.filter(t => tasks.some(x => x.id === t.id)).length === expected);
    check(`${scope} direct record access`, (await api(token, `/tasks/${tasks[2].id}`)).status === (scope === 'ALL' ? 200 : 404));
  }
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: grants('OWN', ['view', 'edit', 'assign']) });
  const options = await api(token, '/auth/assignment-options?module=TASKS');
  check('Assignment selector returns only own ID and name', options.status === 200 && options.body.data.length === 1 && options.body.data[0].id === users[0].id && Object.keys(options.body.data[0]).sort().join(',') === 'displayName,id');
  check('Out-of-scope task mutation denied', (await api(token, `/tasks/${tasks[2].id}`, 'PATCH', { title: 'Must not change' })).status === 404);
  check('Out-of-scope assignment denied', (await api(token, `/tasks/${tasks[0].id}/assign`, 'POST', { userId: users[2].id })).status === 403);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: grants('OWN', ['view', 'create', 'reminder', 'assign']) });
  check('Out-of-scope reminder recipient denied', (await api(token, `/tasks/${tasks[0].id}/reminders`, 'POST', { recipientId: users[2].id, remindAt: new Date(Date.now() + 86400000).toISOString() })).status === 403);
  check('Linking inaccessible lead denied', (await api(token, '/tasks', 'POST', { title: 'Must not create', leadId: leads[2].id })).status === 404);
  const validTask = await api(token, '/tasks', 'POST', { title: `Roles permitted QA ${stamp}` });
  check('Granted create succeeds with default self assignment', validTask.status === 201 && validTask.body.assignments.some(a => a.userId === users[0].id));
  const followUp = await prisma.leadFollowUp.create({ data: { leadId: leads[2].id, taskId: tasks[2].id, dueAt: new Date() } });
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: [{ moduleKey: 'RETAIL_LEADS', scope: 'ALL', actions: ['view'] }, { moduleKey: 'FOLLOW_UPS', scope: 'OWN', actions: ['view', 'complete'] }, { moduleKey: 'TASKS', scope: 'ALL', actions: ['view', 'status'] }] });
  check('Follow-up completion cannot exceed own visibility', (await api(token, `/leads/follow-ups/${followUp.id}/complete`, 'POST')).status === 404);
  check('Task completion cannot bypass follow-up visibility', (await api(token, `/tasks/${tasks[2].id}/status`, 'POST', { status: 'COMPLETED' })).status === 404);
  const dashboardGrants = [{ moduleKey: 'DASHBOARD', scope: 'ALL', actions: ['view'] }, { moduleKey: 'RETAIL_LEADS', scope: 'OWN', actions: ['view'] }];
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: dashboardGrants });
  check('Dashboard export requires separate permission', (await api(token, '/dashboard/export?range=6')).status === 403);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: dashboardGrants.map(g => g.moduleKey === 'DASHBOARD' ? { ...g, actions: ['view', 'export'] } : g) });
  const dashboardExport = await api(token, '/dashboard/export?range=6');
  check('Granted Dashboard export succeeds without follow-up or field leakage', dashboardExport.status === 200 && dashboardExport.body.followUps.pending === 0 && dashboardExport.body.fieldActivity.visitsInPeriod === 0);
  check('Protected configuration grant rejected', (await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: [{ moduleKey: 'ADMIN_USERS', scope: 'ALL', actions: ['view'] }] })).status === 400);
  check('Unknown action rejected', (await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: grants('OWN', ['view', 'invented']) })).status === 400);
  const system = await prisma.role.findUnique({ where: { key: 'ADMIN' } });
  check('System Admin cannot be deactivated or edited', (await api(admin, `/admin/roles/${system.id}`, 'PATCH', { ...payload, active: false })).status === 400);
  for (const route of ['/leads/pricing-parameters', '/field-activity/admin/report.xlsx', '/admin/offices', '/admin/system-activity', '/trash']) check(`Protected endpoint ${route}`, (await api(token, route)).status === 403);
  const trashPayload = { ...payload, grants: [{ moduleKey: 'TASKS', scope: 'OWN', actions: ['view', 'delete'] }, { moduleKey: 'TRASH', scope: 'OWN', actions: ['view', 'restore'] }] };
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', trashPayload);
  const softDelete = await api(token, `/tasks/${validTask.body.id}`, 'DELETE');
  check('Custom role with Delete can soft-delete its task', softDelete.status === 200);
  const ownTrash = await api(token, `/trash?q=${encodeURIComponent(validTask.body.title)}`);
  const customEntry = ownTrash.body?.data?.find(row => row.entityId === validTask.body.id);
  check('Custom TRASH View lists its own deleted record', ownTrash.status === 200 && !!customEntry);
  if (customEntry) check('Cross-user custom Trash restore is hidden', (await api(users[1].token, `/trash/${customEntry.id}/restore`, 'POST')).status === 404);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...trashPayload, grants: trashPayload.grants.map(g => g.moduleKey === 'TRASH' ? { ...g, actions: ['view'] } : g) });
  if (customEntry) check('Custom Trash Restore is independently denied', (await api(token, `/trash/${customEntry.id}/restore`, 'POST')).status === 403);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', trashPayload);
  if (customEntry) check('Custom role restores its permitted own record', (await api(token, `/trash/${customEntry.id}/restore`, 'POST')).status === 201);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: [] });
  check('Grant revocation affects existing access token', (await api(token, '/tasks')).status === 403);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, active: false });
  check('Role deactivation affects existing session', (await api(token, '/auth/me')).status === 401);
  check('Inactive role assignment rejected', (await api(admin, `/admin/users/${users[0].id}`, 'PATCH', { roleId: role.id })).status === 400);
  await api(admin, `/admin/roles/${role.id}`, 'PATCH', payload);
  check('Role reactivation restores current grants', (await api(token, '/tasks')).status === 200);
  check('Role mutations have audit evidence', await prisma.auditEvent.count({ where: { entityType: 'Role', entityId: role.id } }) >= 7);
  const dashboardScope = await api(admin, `/admin/roles/${role.id}`, 'PATCH', { ...payload, grants: [
    { moduleKey: 'DASHBOARD', scope: 'TEAM', actions: ['view'] },
    { moduleKey: 'RETAIL_LEADS', scope: 'OWN', actions: ['view'] },
  ] });
  check('Dashboard Team scope saved independently', dashboardScope.status === 200);
  const dashboardView = await api(token, '/dashboard/summary?range=6');
  check('Dashboard team rows respect custom Dashboard scope', dashboardView.status === 200 && dashboardView.body.scope === 'TEAM' && dashboardView.body.teamPerformance.length === 2);
  check('Retail margin excluded from custom Dashboard response', dashboardView.status === 200 && dashboardView.body.leads.byType.RETAIL.pipelineMarginPerMonth === undefined);
  check('Inaccessible follow-ups excluded from Dashboard KPIs', dashboardView.status === 200 && dashboardView.body.followUps.pending === 0);
  const dashboardUsers = await prisma.user.findMany({ where: { managerId: users[0].id, status: 'ACTIVE' }, select: { id: true } });
  if (dashboardUsers[0]) { dashboardMemberId = dashboardUsers[0].id; previousDashboardManager = (await prisma.user.findUnique({ where: { id: dashboardMemberId }, select: { managerId: true } }))?.managerId; dashboardManagerCaptured = true; await api(admin, `/admin/users/${dashboardMemberId}`, 'PATCH', { managerId: users[2].id }); }
  if (dashboardUsers[0]) {
    const adjusted = await api(token, '/dashboard/summary?range=6');
    check('Dashboard Team rows shrink when hierarchy changes', adjusted.status === 200 && adjusted.body.teamPerformance.length === 1);
  }
  completed = true;
})().catch(e => { results.push({ name: 'Runner stopped: ' + e.message, status: 'Fail' }); process.exitCode = 1; }).finally(async () => {
  // Retain synthetic rows for inspection; disable accounts and roles without deleting data.
  if (dashboardMemberId && dashboardManagerCaptured && admin) {
    const restored = await api(admin, `/admin/users/${dashboardMemberId}`, 'PATCH', { managerId: previousDashboardManager });
    if (restored.status !== 200) results.push({ name: 'Restore synthetic dashboard Manager assignment', status: 'Fail' });
  }
  for (const id of createdUsers) if (admin) await api(admin, `/admin/users/${id}/status`, 'PATCH', { status: 'INACTIVE' });
  for (const id of createdRoles) await prisma.role.update({ where: { id }, data: { active: false } }).catch(() => {});
  await prisma.$disconnect();
  fs.writeFileSync('docs/testing/roles-api-results.json', JSON.stringify({ base, executedAt: new Date().toISOString(), results: completed ? results : [...existingRuns.filter(r => !/^Runner stopped:/.test(r.name)), ...results], passed: (completed ? results : [...existingRuns.filter(r => !/^Runner stopped:/.test(r.name)), ...results]).filter(r => r.status === 'Pass').length, failed: (completed ? results : [...existingRuns.filter(r => !/^Runner stopped:/.test(r.name)), ...results]).filter(r => r.status === 'Fail').length }, null, 2));
  console.log(JSON.stringify({ passed: results.filter(r => r.status === 'Pass').length, failed: results.filter(r => r.status === 'Fail').length, failures: results.filter(r => r.status === 'Fail') }));
});
