const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const base = process.env.ADMIN_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const dbUrl = new URL(process.env.DATABASE_URL || '');
const apiUrl = new URL(base);
if (!['localhost', '127.0.0.1'].includes(dbUrl.hostname) || dbUrl.pathname.replace(/^\//, '') !== 'grid_v2'
  || !['localhost', '127.0.0.1'].includes(apiUrl.hostname)) {
  throw new Error('Refusing follow-up API checks: DATABASE_URL must target local grid_v2.');
}
const evidence = [];
const tokens = {};
const syntheticLeadIds = [];
const syntheticTaskIds = [];
let originalParameters = null;
let parametersChanged = false;
function check(name, ok, detail) {
  evidence.push({ name, status: ok ? 'Pass' : 'Fail', detail });
  if (!ok) throw new Error(`${name}: ${detail}`);
}
async function login(key) {
  const credentials = key === 'admin'
    ? { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }
    : accounts[key];
  if (!credentials?.email || !credentials?.password) throw new Error(`Local synthetic ${key} account is not configured.`);
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: credentials.email, password: credentials.password }) });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Synthetic ${key} login returned HTTP ${response.status}.`);
  tokens[key] = body.accessToken;
}
async function api(key, route, method = 'GET', payload) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { ...(key ? { Authorization: `Bearer ${tokens[key]}` } : {}), 'Content-Type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
function expectedDueAt(days) { const date = new Date(); date.setDate(date.getDate() + days); date.setHours(0, 0, 0, 0); return date; }
async function softDeleteSyntheticRecords() {
  for (const id of syntheticTaskIds) await api('member-a', `/tasks/${id}`, 'DELETE');
  for (const id of syntheticLeadIds) await api('member-a', `/leads/industrial/${id}`, 'DELETE');
}
async function main() {
  try {
    for (const key of ['admin', 'manager-a', 'member-a']) await login(key);
    const original = await api('admin', '/leads/follow-up-parameters');
    check('Admin reads full cadence matrix', original.status === 200 && Array.isArray(original.body) && original.body.length === 27,
      `HTTP ${original.status}; rows=${Array.isArray(original.body) ? original.body.length : 0}.`);
    originalParameters = original.body.map(({ leadType, stage, offsetDays, enabled }) => ({ leadType, stage, offsetDays, enabled }));
    for (const role of ['manager-a', 'member-a']) {
      const read = await api(role, '/leads/follow-up-parameters');
      check(`${role} cadence read denied`, read.status === 403, `HTTP ${read.status}.`);
      const write = await api(role, '/leads/follow-up-parameters', 'PUT', { items: originalParameters });
      check(`${role} cadence write denied`, write.status === 403, `HTTP ${write.status}.`);
    }
    const invalid = await api('admin', '/leads/follow-up-parameters', 'PUT', { items: originalParameters.slice(0, -1) });
    check('Incomplete matrix rejected', invalid.status === 400, `HTTP ${invalid.status}.`);

    const pendingBefore = await prisma.leadFollowUp.findMany({ where: { completedAt: null }, select: { id: true, dueAt: true }, orderBy: { id: 'asc' } });
    const adjusted = originalParameters.map(item => item.leadType === 'INDUSTRIAL' && item.stage === 'NEW'
      ? { ...item, enabled: true, offsetDays: 1 }
      : item.leadType === 'INDUSTRIAL' && item.stage === 'CONTACTED'
        ? { ...item, enabled: true, offsetDays: 4 }
        : item);
    const saved = await api('admin', '/leads/follow-up-parameters', 'PUT', { items: adjusted });
    check('Admin saves cadence with audit result', saved.status === 200 && saved.body?.changed >= 1 && saved.body?.pendingFollowUpsRescheduled === 0,
      `HTTP ${saved.status}; changed=${saved.body?.changed ?? 'n/a'}; pendingRescheduled=${saved.body?.pendingFollowUpsRescheduled ?? 'n/a'}.`);
    parametersChanged = saved.status === 200;
    const effective = await api('admin', '/leads/follow-up-parameters');
    check('Saved intervals persist', effective.status === 200 && effective.body?.some(row => row.leadType === 'INDUSTRIAL' && row.stage === 'CONTACTED' && row.enabled && row.offsetDays === 4), `HTTP ${effective.status}.`);
    const pendingAfter = await prisma.leadFollowUp.findMany({ where: { completedAt: null }, select: { id: true, dueAt: true }, orderBy: { id: 'asc' } });
    check('Existing pending follow-ups unchanged', JSON.stringify(pendingAfter) === JSON.stringify(pendingBefore), `Before=${pendingBefore.length}; after=${pendingAfter.length}.`);
    const audit = await prisma.auditEvent.findFirst({ where: { actorId: (await prisma.user.findUnique({ where: { email: process.env.SEED_ADMIN_EMAIL }, select: { id: true } }))?.id, action: 'FOLLOW_UP_PARAMETERS_UPDATED' }, orderBy: { createdAt: 'desc' } });
    check('System Activity audit record exists', Boolean(audit), audit ? 'Cadence change recorded.' : 'No matching audit event found.');

    const leadWithNewCadence = await api('member-a', '/leads/industrial', 'POST', { companyName: `Synthetic New cadence ${Date.now()}` });
    check('Member creates synthetic lead with New cadence', leadWithNewCadence.status === 201 && Boolean(leadWithNewCadence.body?.id), `HTTP ${leadWithNewCadence.status}.`);
    if (!leadWithNewCadence.body?.id) throw new Error('Synthetic New-cadence lead was not created.');
    const newLeadId = leadWithNewCadence.body.id;
    syntheticLeadIds.push(newLeadId);
    const newFollowUps = await prisma.leadFollowUp.findMany({ where: { leadId: newLeadId }, orderBy: { createdAt: 'asc' } });
    check('New lead uses configured New interval', newFollowUps.length === 1 && newFollowUps[0].dueAt.getTime() === expectedDueAt(1).getTime(), `Rows=${newFollowUps.length}.`);

    const disableNew = adjusted.map(item => item.leadType === 'INDUSTRIAL' && item.stage === 'NEW' ? { ...item, enabled: false, offsetDays: null } : item);
    const pendingBeforeSecondSave = await prisma.leadFollowUp.findMany({ where: { completedAt: null }, select: { id: true, dueAt: true }, orderBy: { id: 'asc' } });
    const secondSave = await api('admin', '/leads/follow-up-parameters', 'PUT', { items: disableNew });
    check('Disable New cadence without moving existing pending item', secondSave.status === 200 && secondSave.body?.pendingFollowUpsRescheduled === 0, `HTTP ${secondSave.status}.`);
    const pendingAfterSecondSave = await prisma.leadFollowUp.findMany({ where: { completedAt: null }, select: { id: true, dueAt: true }, orderBy: { id: 'asc' } });
    check('Existing New follow-up date remains unchanged', JSON.stringify(pendingAfterSecondSave) === JSON.stringify(pendingBeforeSecondSave), `Before=${pendingBeforeSecondSave.length}; after=${pendingAfterSecondSave.length}.`);

    const secondLead = await api('member-a', '/leads/industrial', 'POST', { companyName: `Synthetic stage cadence ${Date.now()}` });
    check('Member creates lead with disabled New cadence', secondLead.status === 201 && Boolean(secondLead.body?.id), `HTTP ${secondLead.status}.`);
    if (!secondLead.body?.id) throw new Error('Synthetic stage-cadence lead was not created.');
    const leadId = secondLead.body.id;
    syntheticLeadIds.push(leadId);
    const initialFollowUps = await prisma.leadFollowUp.findMany({ where: { leadId }, select: { id: true } });
    check('Disabled New cadence creates no follow-up', initialFollowUps.length === 0, `Rows=${initialFollowUps.length}.`);
    const moved = await api('member-a', `/leads/industrial/${leadId}/stage`, 'POST', { stage: 'CONTACTED' });
    check('Stage change uses configured interval', moved.status === 201 || moved.status === 200, `HTTP ${moved.status}.`);
    const contactFollowUps = await prisma.leadFollowUp.findMany({ where: { leadId }, orderBy: { createdAt: 'asc' } });
    check('Stage change stores expected due date', contactFollowUps.length === 1 && contactFollowUps[0].dueAt.getTime() === expectedDueAt(4).getTime(), `Rows=${contactFollowUps.length}; due=${contactFollowUps[0]?.dueAt?.toISOString() ?? 'none'}.`);
    const firstDue = contactFollowUps[0]?.dueAt?.getTime();
    const nextStage = await api('member-a', `/leads/industrial/${leadId}/stage`, 'POST', { stage: 'QUALIFIED' });
    const afterNextStage = await prisma.leadFollowUp.findMany({ where: { leadId }, orderBy: { createdAt: 'asc' } });
    check('Pending due date is not moved and no duplicate is created', (nextStage.status === 200 || nextStage.status === 201) && afterNextStage.length === 1 && afterNextStage[0].dueAt.getTime() === firstDue,
      `HTTP ${nextStage.status}; rows=${afterNextStage.length}.`);

    const memberRow = await prisma.user.findUnique({ where: { email: accounts['member-a'].email }, select: { id: true } });
    const [dashboard, today, memberPending, memberOverdue, memberDueToday] = await Promise.all([
      api('member-a', '/dashboard/summary?range=3'),
      api('member-a', '/today'),
      prisma.leadFollowUp.count({ where: { completedAt: null, lead: { deletedAt: null, ownerId: memberRow.id } } }),
      prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { lt: (() => { const x = new Date(); x.setTime(x.getTime() + 5.5 * 60 * 60 * 1000); x.setUTCHours(0, 0, 0, 0); return new Date(x.getTime() - 5.5 * 60 * 60 * 1000); })() }, lead: { deletedAt: null, ownerId: memberRow.id } } }),
      prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { gte: (() => { const x = new Date(); x.setTime(x.getTime() + 5.5 * 60 * 60 * 1000); x.setUTCHours(0, 0, 0, 0); return new Date(x.getTime() - 5.5 * 60 * 60 * 1000); })(), lt: (() => { const x = new Date(); x.setTime(x.getTime() + 5.5 * 60 * 60 * 1000); x.setUTCHours(0, 0, 0, 0); return new Date(x.getTime() - 5.5 * 60 * 60 * 1000 + 86_400_000); })() }, lead: { deletedAt: null, ownerId: memberRow.id } } }),
    ]);
    check('Dashboard pending count reflects the created follow-up', dashboard.status === 200 && dashboard.body?.followUps?.pending === memberPending,
      `HTTP ${dashboard.status}; dashboard=${dashboard.body?.followUps?.pending ?? 'n/a'}; MySQL=${memberPending}.`);
    check('Today follow-up counts match the scoped MySQL rows', today.status === 200 && today.body?.summary?.overdueFollowUps === memberOverdue && today.body?.summary?.followUpsDueToday === memberDueToday,
      `HTTP ${today.status}; dueToday=${today.body?.summary?.followUpsDueToday ?? 'n/a'}/${memberDueToday}; overdue=${today.body?.summary?.overdueFollowUps ?? 'n/a'}/${memberOverdue}.`);

    const taskResult = await api('member-a', '/tasks', 'POST', { title: `Synthetic reminder check ${Date.now()}` });
    check('Member creates synthetic task', taskResult.status === 201 && Boolean(taskResult.body?.id), `HTTP ${taskResult.status}.`);
    if (taskResult.body?.id) {
      const taskId = taskResult.body.id;
      syntheticTaskIds.push(taskId);
      const reminderDate = new Date(Date.now() + 86_400_000); reminderDate.setMilliseconds(0);
      const remindAt = reminderDate.toISOString();
      const reminderPayload = { remindAt, channel: 'APP', recipientId: memberRow.id };
      const one = await api('member-a', `/tasks/${taskId}/reminders`, 'POST', reminderPayload);
      const two = await api('member-a', `/tasks/${taskId}/reminders`, 'POST', reminderPayload);
      check('Duplicate reminder request reuses existing reminder', one.status === 201 && two.status === 201 && one.body?.id === two.body?.id,
        `HTTP ${one.status}/${two.status}; sameId=${one.body?.id === two.body?.id}.`);
      const count = await prisma.taskReminder.count({ where: { taskId, remindAt: new Date(remindAt), channel: 'APP', recipientId: memberRow.id } });
      check('Only one matching reminder is persisted', count === 1, `Rows=${count}.`);
    }
  } finally {
    try { await softDeleteSyntheticRecords(); } catch {}
    if (parametersChanged && originalParameters) {
      const restore = await api('admin', '/leads/follow-up-parameters', 'PUT', { items: originalParameters });
      check('Original development cadence restored', restore.status === 200, `HTTP ${restore.status}.`);
    }
    await prisma.$disconnect();
  }
  const failed = evidence.filter(row => row.status === 'Fail');
  console.log(JSON.stringify({ assertions: evidence.length, passed: evidence.length - failed.length, failed: failed.length, evidence }, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

