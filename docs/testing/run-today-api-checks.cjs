const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const api = process.env.TODAY_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const DAY = 86_400_000;
const IST = 330 * 60_000;
const check = (name, ok, detail) => ({ name, status: ok ? 'Pass' : 'Fail', detail });
async function call(route, token, init = {}) {
  const response = await fetch(api + route, { ...init, headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  return { status: response.status, body: await response.json().catch(() => null) };
}
async function login(credentials) {
  const response = await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: credentials.email, password: credentials.password }) });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Local login returned HTTP ${response.status}: ${Array.isArray(body?.message) ? body.message.join('; ') : body?.message ?? 'request rejected'}.`);
  return body;
}
function istBounds(now) {
  const local = new Date(now.getTime() + IST); local.setUTCHours(0, 0, 0, 0);
  const from = new Date(local.getTime() - IST); return { from, to: new Date(from.getTime() + DAY) };
}
function hasMargin(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => key.toLowerCase().includes('margin') || hasMargin(child));
}

async function main() {
  if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD) throw new Error('Local Admin test login is not configured.');
  const anonymous = await call('/today');
  const results = [check('unauthenticated Today denied', anonymous.status === 401, `HTTP ${anonymous.status}; no access token was supplied.`)];
  const identities = [
    ['admin', { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }, 'ADMIN'],
    ['manager-a', accounts['manager-a'], 'MANAGER'],
    ['member-a', accounts['member-a'], 'MEMBER'],
    ['member-c', accounts['member-c'], 'MEMBER'],
  ];
  const actors = {};
  const tokenByKey = {};
  const bodyByKey = {};
  for (const [key, credentials, role] of identities) {
    const session = await login(credentials);
    tokenByKey[key] = session.accessToken;
    actors[key] = session.user;
    results.push(check(`${key} authenticated login`, session.user?.role?.key === role, `HTTP 200; role=${session.user?.role?.key ?? 'missing'}.`));
    const response = await call('/today', session.accessToken);
    bodyByKey[key] = response.body;
    results.push(check(`${key} Today response`, response.status === 200 && response.body?.timezone === 'Asia/Kolkata' && response.body?.summary, `HTTP ${response.status}; date=${response.body?.date ?? 'missing'}; summary=${response.body?.summary ? 'present' : 'missing'}.`));
    results.push(check(`${key} Retail margin privacy`, !hasMargin(response.body), hasMargin(response.body) ? 'A margin-named field was present.' : 'No margin-named field in Today payload.'));
    const otherId = actors['member-c']?.id ?? '';
    const tampered = await call(`/today?userId=${encodeURIComponent(otherId)}&ownerId=${encodeURIComponent(otherId)}&assigneeId=${encodeURIComponent(otherId)}&leadId=foreign-lead`, session.accessToken);
    results.push(check(`${key} query filter tampering`, tampered.status === 200 && JSON.stringify(tampered.body) === JSON.stringify(response.body), `HTTP ${tampered.status}; userId/ownerId/assigneeId/leadId queries did not change the personal response.`));
    const now = new Date(); const { from, to } = istBounds(now);
    const assigned = { deletedAt: null, assignments: { some: { userId: session.user.id } } };
    const ownedLead = { deletedAt: null, ownerId: session.user.id };
    const [openTasks, overdueTasks, tasksDueToday, overdueFollowUps, followUpsDueToday, siteVisits, attendance] = await Promise.all([
      prisma.task.count({ where: { ...assigned, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.task.count({ where: { ...assigned, status: { in: ['OPEN', 'IN_PROGRESS'] }, dueAt: { lt: now } } }),
      prisma.task.count({ where: { ...assigned, status: { in: ['OPEN', 'IN_PROGRESS'] }, dueAt: { gte: from, lt: to } } }),
      prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { lt: from }, lead: ownedLead } }),
      prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { gte: from, lt: to }, lead: ownedLead } }),
      prisma.fieldVisit.count({ where: { memberId: session.user.id, checkInAt: { gte: from, lt: to } } }),
      prisma.attendance.findFirst({ where: { userId: session.user.id, workDate: { gte: from, lt: to } }, orderBy: { checkInAt: 'desc' }, select: { status: true, checkInAt: true, checkOutAt: true, office: { select: { name: true } } } }),
    ]);
    const summary = response.body?.summary;
    const expected = { openTasks, overdueTasks, tasksDueToday, overdueFollowUps, followUpsDueToday, siteVisits };
    results.push(check(`${key} Today KPI database cross-check`, !!summary && Object.entries(expected).every(([name, value]) => summary[name] === value), `API=${JSON.stringify(summary ?? null)}; DB=${JSON.stringify(expected)}.`));
    const apiAttendance = response.body?.attendance;
    const sameTimestamp = (left, right) => (left ? new Date(left).getTime() : null) === (right ? new Date(right).getTime() : null);
    const attendanceMatches = apiAttendance?.checkedIn === Boolean(attendance?.checkInAt)
      && apiAttendance?.status === (attendance?.status ?? null)
      && sameTimestamp(apiAttendance?.checkInAt, attendance?.checkInAt)
      && sameTimestamp(apiAttendance?.checkOutAt, attendance?.checkOutAt)
      && apiAttendance?.officeName === (attendance?.office?.name ?? null);
    results.push(check(`${key} attendance database cross-check`, attendanceMatches, `API attendance matches ${attendance ? 'the saved work-date row' : 'no saved work-date row'}.`));
    const taskRows = response.body?.tasks ?? [];
    const followUpRows = response.body?.followUps ?? [];
    const reminderRows = response.body?.reminders ?? [];
    const visitRows = response.body?.visits ?? [];
    const [scopedTasks, scopedFollowUps, scopedReminders, scopedVisits] = await Promise.all([
      taskRows.length ? prisma.task.count({ where: { id: { in: taskRows.map(task => task.id) }, ...assigned } }) : 0,
      followUpRows.length ? prisma.leadFollowUp.count({ where: { id: { in: followUpRows.map(item => item.id) }, completedAt: null, dueAt: { lt: to }, lead: ownedLead } }) : 0,
      reminderRows.length ? prisma.taskReminder.count({ where: { id: { in: reminderRows.map(item => item.id) }, recipientId: session.user.id, task: { deletedAt: null, assignments: { some: { userId: session.user.id } } } } }) : 0,
      visitRows.length ? prisma.fieldVisit.count({ where: { id: { in: visitRows.map(item => item.id) }, memberId: session.user.id, checkInAt: { gte: from, lt: to } } }) : 0,
    ]);
    const roleListsScoped = scopedTasks === taskRows.length && scopedFollowUps === followUpRows.length && scopedReminders === reminderRows.length && scopedVisits === visitRows.length;
    results.push(check(`${key} personal record lists`, roleListsScoped, `tasks=${taskRows.length}; followUps=${followUpRows.length}; visits=${visitRows.length}; reminders=${reminderRows.length}; all IDs matched personal database scope.`));
    const taskIds = (response.body?.tasks ?? []).map(task => task.id);
    const taskDrilldowns = await Promise.all(taskIds.map(id => call(`/tasks/${id}`, session.accessToken)));
    results.push(check(`${key} task drilldowns`, taskDrilldowns.every(row => row.status === 200), `${taskDrilldowns.filter(row => row.status === 200).length}/${taskDrilldowns.length} visible task links returned HTTP 200.`));
    const leadIds = [...new Map((response.body?.followUps ?? []).filter(item => item.lead?.id).map(item => [item.lead.id, item.lead])).values()];
    const leadDrilldowns = await Promise.all(leadIds.map(lead => call(`/leads/${({ INDUSTRIAL: 'industrial', RETAIL: 'retail', TEAAS: 'teaas' })[lead.leadType]}/${lead.id}`, session.accessToken)));
    results.push(check(`${key} follow-up lead drilldowns`, leadDrilldowns.every(row => row.status === 200), `${leadDrilldowns.filter(row => row.status === 200).length}/${leadDrilldowns.length} visible follow-up lead links returned HTTP 200.`));
  }

  const memberToken = tokenByKey['member-a'];
  const temporaryTitle = `GRIDV2-TODAY-API-CHECK-${Date.now()}`;
  const createdTask = await call('/tasks', memberToken, { method: 'POST', body: JSON.stringify({ title: temporaryTitle, priority: 'LOW', dueAt: new Date().toISOString() }) });
  if (createdTask.status === 201 && createdTask.body?.id) {
    const taskId = createdTask.body.id;
    const appears = await call('/today', memberToken);
    const visibleBeforeCompletion = appears.status === 200 && appears.body?.tasks?.some(task => task.id === taskId);
    const completed = await call(`/tasks/${taskId}/status`, memberToken, { method: 'POST', body: JSON.stringify({ status: 'COMPLETED' }) });
    const afterCompletion = await call('/today', memberToken);
    const hiddenAfterCompletion = afterCompletion.status === 200 && !afterCompletion.body?.tasks?.some(task => task.id === taskId);
    const cleanup = await call(`/tasks/${taskId}`, memberToken, { method: 'DELETE' });
    results.push(check('personal task completion action', visibleBeforeCompletion && completed.status === 201 && hiddenAfterCompletion && cleanup.status === 200, `Created synthetic task; visible before completion=${visibleBeforeCompletion}; status action HTTP ${completed.status}; absent after completion=${hiddenAfterCompletion}; new test row soft-deleted HTTP ${cleanup.status}.`));
  } else {
    results.push(check('personal task completion action', false, `Synthetic task create returned HTTP ${createdTask.status}.`));
  }

  const actorA = actors['member-a']; const actorC = actors['member-c'];
  const [foreignTask, foreignFollowUp] = await Promise.all([
    prisma.task.findFirst({ where: { deletedAt: null, status: { in: ['OPEN', 'IN_PROGRESS'] }, assignments: { some: { userId: actorC.id }, none: { userId: actorA.id } } }, select: { id: true, status: true } }),
    prisma.leadFollowUp.findFirst({ where: { completedAt: null, lead: { ownerId: actorC.id, deletedAt: null } }, select: { id: true, completedAt: true, lead: { select: { id: true, leadType: true } } } }),
  ]);
  if (foreignTask) {
    const detail = await call(`/tasks/${foreignTask.id}`, tokenByKey['member-a']);
    results.push(check('Member foreign task detail scope', detail.status === 404, `HTTP ${detail.status} for a task assigned only to the other synthetic Member.`));
    const attempt = await call(`/tasks/${foreignTask.id}/status`, tokenByKey['member-a'], { method: 'POST', body: JSON.stringify({ status: 'COMPLETED' }) });
    const after = await prisma.task.findUnique({ where: { id: foreignTask.id }, select: { status: true } });
    results.push(check('Member foreign task mutation blocked', attempt.status === 404 && after?.status === foreignTask.status, `HTTP ${attempt.status}; record status unchanged=${after?.status === foreignTask.status}.`));
  } else results.push(check('Member foreign task mutation blocked', false, 'No non-shared foreign task exists in the local synthetic fixture.'));
  if (foreignFollowUp) {
    const typePath = { INDUSTRIAL: 'industrial', RETAIL: 'retail', TEAAS: 'teaas' }[foreignFollowUp.lead.leadType];
    const detail = await call(`/leads/${typePath}/${foreignFollowUp.lead.id}`, tokenByKey['member-a']);
    results.push(check('Member foreign follow-up lead detail scope', detail.status === 404, `HTTP ${detail.status} for a lead owned by the other synthetic team.`));
    const attempt = await call(`/leads/follow-ups/${foreignFollowUp.id}/complete`, tokenByKey['member-a'], { method: 'POST' });
    const after = await prisma.leadFollowUp.findUnique({ where: { id: foreignFollowUp.id }, select: { completedAt: true } });
    results.push(check('Member foreign follow-up mutation blocked', attempt.status === 404 && after?.completedAt === foreignFollowUp.completedAt, `HTTP ${attempt.status}; record completion state unchanged=${after?.completedAt === foreignFollowUp.completedAt}.`));
  } else results.push(check('Member foreign follow-up mutation blocked', false, 'No pending follow-up for the other synthetic team exists.'));

  const output = { generatedAt: new Date().toISOString(), api, rolesTested: identities.map(([key]) => key), results, summary: { assertions: results.length, passed: results.filter(row => row.status === 'Pass').length, failed: results.filter(row => row.status === 'Fail').length } };
  fs.mkdirSync('.tmp', { recursive: true });
  fs.writeFileSync('.tmp/today-api-results.json', JSON.stringify(output, null, 2));
  console.log(JSON.stringify({ summary: output.summary, rolesTested: output.rolesTested, results: results.map(({ name, status }) => ({ name, status })) }, null, 2));
}

main().catch(error => { console.error(error?.message ?? 'Today API checks failed.'); process.exitCode = 1; }).finally(() => prisma.$disconnect());
