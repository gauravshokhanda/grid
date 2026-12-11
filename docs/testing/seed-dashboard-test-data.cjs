/*
 * Adds repeatable synthetic Dashboard fixtures to the LOCAL Grid V2 database.
 * Users and business records are created through the existing local API.
 * Exact calculation snapshots and schema-only Attendance/FieldVisit rows are
 * written through Prisma because no calculation or Field Activity endpoints
 * currently exist. This script never updates or deletes non-fixture records.
 * Run from the repository root: node docs/testing/seed-dashboard-test-data.cjs
 */
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });
const { PrismaClient, LeadStage, AttendanceStatus, FieldSessionStatus } = require('@prisma/client');

const prisma = new PrismaClient();
const API = process.env.DASHBOARD_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const RUN = 'GRIDV2-DASHBOARD-UAT-20261211';
const PASSWORD = 'GridV2-Dashboard-Local-2026!';
const DAY_MS = 86_400_000;
const ids = {};
const accounts = {};

async function request(route, token, { method = 'GET', body } = {}) {
  const response = await fetch(`${API}${route}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${route} returned ${response.status}: ${payload?.message || 'request failed'}`);
  return payload;
}

async function login(email, password) {
  const response = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Local login returned ${response.status}.`);
  return data;
}

async function ensureAccount(adminToken, roles, { key, displayName, roleKey, managerId = null }) {
  const email = `dashboard.${key.toLowerCase().replace(/-/g, '.') }@example.test`;
  const matches = await request(`/admin/users?q=${encodeURIComponent(email)}`, adminToken);
  const existing = matches.find((user) => user.email === email);
  const payload = {
    email, password: PASSWORD, displayName, roleId: roles[roleKey].id,
    ...(managerId ? { managerId } : {}),
    ...(key === 'member-a' ? { isFieldBased: true, officeId: ids.fieldOffice } : {}),
  };
  const user = existing
    ? await request(`/admin/users/${existing.id}`, adminToken, { method: 'PATCH', body: { ...payload, status: 'ACTIVE' } })
    : await request('/admin/users', adminToken, { method: 'POST', body: payload });
  accounts[key] = { email, password: PASSWORD, role: roleKey, id: user.id };
  return user;
}

async function ensureLead(adminToken, type, suffix, ownerId, stage, payload = {}) {
  const companyName = `${RUN} ${suffix}`;
  const route = `/leads/${type}?search=${encodeURIComponent(companyName)}`;
  const existing = await request(route, adminToken);
  let lead = existing.data.find((item) => item.companyName === companyName);
  if (!lead) {
    lead = await request(`/leads/${type}`, adminToken, {
      method: 'POST', body: { companyName, ownerId, city: 'Test City', state: 'Test State', ...payload },
    });
  }
  ids[suffix] = lead.id;
  if (lead.stage !== stage) {
    lead = await request(`/leads/${type}/${lead.id}/stage`, adminToken, { method: 'POST', body: { stage } });
  }
  // Only these explicitly marked fixture leads are refreshed into today's window.
  await prisma.lead.update({ where: { id: lead.id }, data: { createdAt: new Date() } });
  return lead;
}

async function ensureTask(adminToken, title, assigneeIds, dueAt, status) {
  let task = await prisma.task.findFirst({ where: { title, description: `Synthetic local Dashboard fixture ${RUN}`, deletedAt: null }, select: { id: true, status: true } });
  if (!task) {
    task = await request('/tasks', adminToken, {
      method: 'POST', body: { title, description: `Synthetic local Dashboard fixture ${RUN}`, dueAt: dueAt.toISOString(), assigneeIds },
    });
  } else {
    task = await request(`/tasks/${task.id}`, adminToken, { method: 'PATCH', body: { dueAt: dueAt.toISOString() } });
  }
  if (task.status !== status) task = await request(`/tasks/${task.id}/status`, adminToken, { method: 'POST', body: { status } });
  ids[title] = task.id;
  return task;
}

async function setLatestCalculation(leadId, values) {
  let row = await prisma.leadCalculation.findFirst({ where: { leadId }, orderBy: { calculatedAt: 'desc' }, select: { id: true } });
  const data = {
    leadId,
    fuelKgPerMonth: values.fuelKgPerMonth ?? null,
    savingPerMonth: values.savingPerMonth ?? null,
    savingPerYear: values.savingPerYear ?? null,
    retailMarginAmount: values.retailMarginAmount ?? null,
    score: 80,
    priority: 'HIGH',
  };
  if (row) await prisma.leadCalculation.update({ where: { id: row.id }, data });
  else row = await prisma.leadCalculation.create({ data, select: { id: true } });
  return row.id;
}

async function main() {
  if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD) throw new Error('Local SEED_ADMIN credentials are not configured.');
  const adminLogin = await login(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD);
  if (adminLogin.user.role.key !== 'ADMIN') throw new Error('Configured local seed account is not Admin.');
  const adminToken = adminLogin.accessToken;
  const options = await request('/admin/users/options', adminToken);
  const roles = Object.fromEntries(options.roles.map((role) => [role.key, role]));
  const fieldOffice = await prisma.office.upsert({
    where: { name: `${RUN} Field Office` },
    create: { name: `${RUN} Field Office`, address: 'Synthetic local test location', latitude: '17.0000000', longitude: '78.0000000', checkInRadiusMeters: 200, active: true },
    update: { address: 'Synthetic local test location', latitude: '17.0000000', longitude: '78.0000000', checkInRadiusMeters: 200, active: true },
    select: { id: true },
  });
  ids.fieldOffice = fieldOffice.id;
  const managerA = await ensureAccount(adminToken, roles, { key: 'manager-a', displayName: `${RUN} Manager A`, roleKey: 'MANAGER' });
  const managerB = await ensureAccount(adminToken, roles, { key: 'manager-b', displayName: `${RUN} Manager B`, roleKey: 'MANAGER' });
  const memberA = await ensureAccount(adminToken, roles, { key: 'member-a', displayName: `${RUN} Member A`, roleKey: 'MEMBER', managerId: managerA.id });
  const memberB = await ensureAccount(adminToken, roles, { key: 'member-b', displayName: `${RUN} Member B`, roleKey: 'MEMBER', managerId: managerA.id });
  const memberC = await ensureAccount(adminToken, roles, { key: 'member-c', displayName: `${RUN} Member C`, roleKey: 'MEMBER', managerId: managerB.id });

  const industrialNew = await ensureLead(adminToken, 'industrial', 'Industrial New', memberA.id, LeadStage.NEW, { dailyMin: 10, dailyMax: 12, dailyUnit: 'tonnes', hoursPerDay: 8, workingDays: 25, currentFuelPrice: 50 });
  await prisma.lead.update({ where: { id: industrialNew.id }, data: { latitude: '17.0005000', longitude: '78.0005000' } });
  await ensureLead(adminToken, 'industrial', 'Industrial Proposal', memberA.id, LeadStage.PROPOSAL_SENT, { dailyMin: 8, dailyMax: 10, dailyUnit: 'tonnes', hoursPerDay: 8, workingDays: 25, currentFuelPrice: 45 });
  await ensureLead(adminToken, 'industrial', 'Industrial Won', memberB.id, LeadStage.WON);
  await ensureLead(adminToken, 'industrial', 'Industrial Lost', memberC.id, LeadStage.LOST);
  const retailNew = await ensureLead(adminToken, 'retail', 'Retail New', memberA.id, LeadStage.NEW, { businessType: 'Local synthetic test', cylinders: [] });
  await ensureLead(adminToken, 'retail', 'Retail Won', memberB.id, LeadStage.WON, { businessType: 'Local synthetic test', cylinders: [] });
  const teaasNew = await ensureLead(adminToken, 'teaas', 'TEaaS New', memberB.id, LeadStage.NEW, { currentFuelType: 'Synthetic test' });
  const teaasNegotiation = await ensureLead(adminToken, 'teaas', 'TEaaS Negotiation', memberC.id, LeadStage.NEGOTIATION, { currentFuelType: 'Synthetic test' });

  await Promise.all([
    setLatestCalculation(industrialNew.id, { fuelKgPerMonth: '100.1111', savingPerMonth: '100.0103', savingPerYear: '1200.1234' }),
    setLatestCalculation(ids['Industrial Proposal'], { fuelKgPerMonth: '50.2222', savingPerMonth: '50.0010', savingPerYear: '600.0123' }),
    setLatestCalculation(retailNew.id, { retailMarginAmount: '321.4567' }),
    setLatestCalculation(ids['Retail Won'], { retailMarginAmount: '888.0000' }),
    setLatestCalculation(teaasNew.id, { savingPerMonth: '10.1250' }),
    setLatestCalculation(teaasNegotiation.id, { savingPerMonth: '20.2500' }),
  ]);
  await prisma.teaasLead.update({ where: { leadId: teaasNew.id }, data: { estimateJson: { gcalPerMonth: '1.2500', savingPerMonth: '10.1250' } } });
  await prisma.teaasLead.update({ where: { leadId: teaasNegotiation.id }, data: { estimateJson: { gcalPerMonth: '2.5000', savingPerMonth: '20.2500' } } });

  const now = new Date();
  await prisma.leadStageHistory.updateMany({
    where: { leadId: { in: Object.values(ids).filter((id) => typeof id === 'string') } },
    data: { changedAt: now },
  });
  const overdue = new Date(now.getTime() - DAY_MS);
  const future = new Date(now.getTime() + 3 * DAY_MS);
  const taskTitles = [
    [`${RUN} shared overdue`, [memberA.id, memberB.id], overdue, 'OPEN'],
    [`${RUN} completed`, [memberA.id], future, 'COMPLETED'],
    [`${RUN} pending`, [memberA.id], future, 'OPEN'],
    [`${RUN} other team overdue`, [memberC.id], overdue, 'IN_PROGRESS'],
  ];
  const fixtureTasks = {};
  for (const [title, owners, dueAt, status] of taskTitles) fixtureTasks[title] = await ensureTask(adminToken, title, owners, dueAt, status);
  const reminderTask = fixtureTasks[`${RUN} pending`];
  const existingReminder = await prisma.taskReminder.findFirst({
    where: { taskId: reminderTask.id, recipientId: memberA.id }, select: { id: true },
  });
  const reminderData = { remindAt: new Date(now.getTime() + 60 * 60_000).toISOString(), recipientId: memberA.id, channel: 'APP' };
  if (existingReminder) {
    await prisma.taskReminder.update({ where: { id: existingReminder.id }, data: { ...reminderData, sentAt: null, claimedAt: null, retryCount: 0, errorMsg: null } });
  } else {
    await request(`/tasks/${reminderTask.id}/reminders`, adminToken, { method: 'POST', body: reminderData });
  }

  const workDateIst = new Date(now.getTime() + 330 * 60_000);
  const workDate = new Date(Date.UTC(workDateIst.getUTCFullYear(), workDateIst.getUTCMonth(), workDateIst.getUTCDate()));
  for (const member of [memberA, memberB, memberC]) {
    await prisma.attendance.upsert({
      where: { userId_workDate: { userId: member.id, workDate } },
      create: { userId: member.id, workDate, status: AttendanceStatus.PRESENT, checkInAt: now },
      update: { status: AttendanceStatus.PRESENT, checkInAt: now, checkOutAt: null },
    });
    const sessionId = `dvu-s-${member.id.slice(-24)}`;
    await prisma.fieldSession.upsert({
      where: { id: sessionId },
      create: { id: sessionId, userId: member.id, status: FieldSessionStatus.ACTIVE, startedAt: now },
      update: { status: FieldSessionStatus.ACTIVE, startedAt: now, endedAt: null },
    });
    const visitId = `dvu-v-${member.id.slice(-24)}`;
    await prisma.fieldVisit.upsert({
      where: { id: visitId },
      create: { id: visitId, sessionId, memberId: member.id, leadId: null, checkInAt: now, checkOutAt: now, notes: `Synthetic local fixture ${RUN}` },
      update: { sessionId, checkInAt: now, checkOutAt: now, notes: `Synthetic local fixture ${RUN}` },
    });
  }

  const openFollowUp = await prisma.leadFollowUp.findFirst({ where: { leadId: industrialNew.id, completedAt: null }, select: { id: true } });
  if (openFollowUp) await prisma.leadFollowUp.update({ where: { id: openFollowUp.id }, data: { dueAt: now } });
  const overdueFollowUp = await prisma.leadFollowUp.findFirst({ where: { leadId: ids['Industrial Proposal'], completedAt: null }, select: { id: true } });
  if (overdueFollowUp) await prisma.leadFollowUp.update({ where: { id: overdueFollowUp.id }, data: { dueAt: overdue } });

  const summaryByRole = { admin: await request('/dashboard/summary?range=today', adminToken) };

  const outputDir = path.resolve('.tmp');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'dashboard-test-accounts.json'), JSON.stringify({ run: RUN, password: PASSWORD, accounts }, null, 2));
  fs.writeFileSync(path.join(outputDir, 'dashboard-test-fixture.json'), JSON.stringify({ run: RUN, generatedAt: now.toISOString(), workDateIst: workDate.toISOString().slice(0, 10), ids, summaryByRole }, null, 2));
  console.log(JSON.stringify({
    result: 'seeded_local_synthetic_dashboard_fixture',
    run: RUN,
    accountCount: Object.keys(accounts).length,
    leads: { industrial: 4, retail: 2, teaas: 2 },
    tasks: { total: 4, open: 2, inProgress: 1, completed: 1, overdue: 2, multiAssignee: 1 },
    attendance: 3,
    visits: 3,
    adminSummary: summaryByRole.admin,
    adminScope: summaryByRole.admin.scope,
    accountsFile: '.tmp/dashboard-test-accounts.json',
  }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Dashboard test data setup failed.');
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
