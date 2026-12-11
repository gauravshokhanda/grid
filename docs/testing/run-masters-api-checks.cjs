const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });

const base = process.env.ADMIN_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
if (!['localhost', '127.0.0.1', '::1'].includes(new URL(base).hostname)) throw new Error('Masters verification is restricted to a local API host.');
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const tokens = {};
const results = [];
const tag = `Local Masters verification ${Date.now()}`;
const created = { plant: null, equipment: null, fuel: null, plantMapping: null, industryMapping: null, industrialLead: null, teaasLead: null };
const record = (name, ok, detail) => { results.push({ name, status: ok ? 'Pass' : 'Fail', detail }); };

async function login(key) {
  const user = key === 'admin' ? { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD } : accounts[key];
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user?.email, password: user?.password }) });
  if (!response.ok) throw new Error(`Local ${key} login returned HTTP ${response.status}.`);
  tokens[key] = (await response.json()).accessToken;
}
async function request(role, route, method = 'GET', body) {
  const response = await fetch(`${base}${route}`, { method, headers: { ...(tokens[role] ? { Authorization: `Bearer ${tokens[role]}` } : {}), 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json().catch(() => null) };
}

(async () => {
  try {
    for (const role of ['admin', 'manager-a', 'member-a']) await login(role);
    for (const route of ['/admin/masters/plant-types', '/admin/masters/equipment', '/admin/masters/fuels', '/admin/masters/plant-equipment', '/admin/masters/industry-types', '/admin/masters/industry-equipment']) {
      record(`Admin can list ${route}`, (await request('admin', route)).status === 200, 'Authenticated Admin receives HTTP 200.');
      for (const role of ['manager-a', 'member-a']) record(`${role} denied ${route}`, (await request(role, route)).status === 403, 'Non-Admin receives HTTP 403.');
    }
    for (const route of ['/admin/masters/plant-types', '/admin/masters/equipment', '/admin/masters/fuels', '/admin/masters/plant-equipment', '/admin/masters/industry-equipment']) {
      const body = route.endsWith('plant-equipment') ? { plantTypeId: 'synthetic-plant', equipmentId: 'synthetic-equipment' } : route.endsWith('industry-equipment') ? { industryTypeId: 'synthetic-industry', equipmentId: 'synthetic-equipment' } : route.endsWith('/fuels') ? { name: `${tag} denied`, group: 'LIQUID', unit: 'L' } : { name: `${tag} denied` };
      for (const role of ['manager-a', 'member-a']) record(`${role} cannot write ${route}`, (await request(role, route, 'POST', body)).status === 403, 'Non-Admin write returns HTTP 403 before persistence.');
    }
    const plant = await request('admin', '/admin/masters/plant-types', 'POST', { name: `${tag} plant` }); created.plant = plant.body?.id;
    const equipment = await request('admin', '/admin/masters/equipment', 'POST', { name: `${tag} equipment` }); created.equipment = equipment.body?.id;
    const fuel = await request('admin', '/admin/masters/fuels', 'POST', { name: `${tag} fuel`, group: 'LIQUID', unit: 'L', kgLpgPerUnit: '0.12345678' }); created.fuel = fuel.body?.id;
    record('Synthetic Plant Type, Equipment and Fuel create', plant.status === 201 && equipment.status === 201 && fuel.status === 201, 'All three unique local synthetic records are persisted.');
    const plantEdit = await request('admin', `/admin/masters/plant-types/${plant.body.id}`, 'PATCH', { name: `${tag} plant edited` });
    const equipmentEdit = await request('admin', `/admin/masters/equipment/${equipment.body.id}`, 'PATCH', { category: 'Synthetic verification' });
    const fuelEdit = await request('admin', `/admin/masters/fuels/${fuel.body.id}`, 'PATCH', { description: 'Synthetic verification edit' });
    record('Admin edits Plant Type, Equipment and Fuel', plantEdit.status === 200 && equipmentEdit.status === 200 && fuelEdit.status === 200, 'All three master edit endpoints persist changes.');
    record('Master search returns edited synthetic values', (await request('admin', `/admin/masters/plant-types?q=${encodeURIComponent('plant edited')}`)).body.some(row => row.id === plant.body.id), 'Search by substring returns the matching record.');
    record('Fuel Decimal factor preserved', fuel.body?.kgLpgPerUnit === '0.12345678', 'Eight decimal places are returned exactly.');
    const duplicate = await request('admin', '/admin/masters/plant-types', 'POST', { name: `${tag} plant edited` });
    record('Duplicate Plant Type rejected', duplicate.status === 409, 'Unique name constraint maps to HTTP 409.');
    const mapping = await request('admin', '/admin/masters/plant-equipment', 'POST', { plantTypeId: plant.body.id, equipmentId: equipment.body.id, sortOrder: 1 }); created.plantMapping = mapping.body?.id;
    record('Plant-to-Equipment create', mapping.status === 201 && mapping.body.active === true, 'New mapping is active and persisted.');
    const duplicateMapping = await request('admin', '/admin/masters/plant-equipment', 'POST', { plantTypeId: plant.body.id, equipmentId: equipment.body.id });
    record('Duplicate Plant-to-Equipment rejected', duplicateMapping.status === 409, 'Composite unique constraint maps to HTTP 409.');
    const invalidMapping = await request('admin', '/admin/masters/plant-equipment', 'POST', { plantTypeId: plant.body.id, equipmentId: 'missing-equipment' });
    record('Invalid mapping relationship rejected', invalidMapping.status === 404, 'Missing equipment returns HTTP 404.');
    const reordered = await request('admin', `/admin/masters/plant-equipment/${mapping.body.id}`, 'PATCH', { sortOrder: 7 });
    record('Plant mapping display order edit', reordered.status === 200 && reordered.body.sortOrder === 7, 'Mapping sort order is editable.');
    const indOptions = await request('member-a', `/leads/industrial/master-options?plantTypeId=${plant.body.id}`);
    record('Industrial lookup includes mapped active equipment', indOptions.status === 200 && indOptions.body.equipment?.some(row => row.id === equipment.body.id), `HTTP ${indOptions.status}; target equipment present=${Boolean(indOptions.body?.equipment?.some(row => row.id === equipment.body.id))}.`);
    const industrialLead = await request('admin', '/leads/industrial', 'POST', { companyName: `${tag} industrial lead`, plantTypeId: plant.body.id, fuelId: fuel.body.id, equipmentJson: [equipment.body.name] });
    created.industrialLead = industrialLead.body?.id;
    record('Industrial lead accepts a mapped equipment selection', industrialLead.status === 201 && industrialLead.body?.industrial?.equipmentJson?.includes(equipment.body.name), 'Valid mapped equipment persists on the lead.');
    const tamperedIndustrial = await request('admin', '/leads/industrial', 'POST', { companyName: `${tag} invalid industrial lead`, plantTypeId: plant.body.id, equipmentJson: ['unmapped equipment'] });
    record('Industrial lead rejects an unmapped equipment value', tamperedIndustrial.status === 400, 'Mismatched equipment selection returns HTTP 400.');
    const inactivePlantMapping = await request('admin', `/admin/masters/plant-equipment/${mapping.body.id}`, 'PATCH', { active: false });
    const inactiveIndustrialOptions = await request('member-a', `/leads/industrial/master-options?plantTypeId=${plant.body.id}`);
    record('Inactive plant mapping is excluded from choices', inactivePlantMapping.status === 200 && inactiveIndustrialOptions.status === 200 && !inactiveIndustrialOptions.body.equipment.some(row => row.id === equipment.body.id), 'Mapping is retained but omitted from new Industrial options.');
    const activePlantMapping = await request('admin', `/admin/masters/plant-equipment/${mapping.body.id}`, 'PATCH', { active: true });
    record('Plant mapping can be reactivated', activePlantMapping.status === 200 && activePlantMapping.body.active === true, 'Active mapping is restored without recreating its row.');
    const industries = await request('admin', '/admin/masters/industry-types');
    const activeIndustry = industries.body.find(row => row.active);
    if (activeIndustry) {
      const industryMapping = await request('admin', '/admin/masters/industry-equipment', 'POST', { industryTypeId: activeIndustry.id, equipmentId: equipment.body.id }); created.industryMapping = industryMapping.body?.id;
      record('Industry-to-Equipment create', industryMapping.status === 201, 'Existing active IndustryType links to the synthetic equipment.');
      const teaasLead = await request('admin', '/leads/teaas', 'POST', { companyName: `${tag} TEaaS lead`, industryTypeId: activeIndustry.id, equipment: [{ type: 'Boiler', equipmentId: equipment.body.id, equipmentName: equipment.body.name, steam: 100, hrsPerDay: 8, dpm: 20 }], tariffSteam: 2 });
      created.teaasLead = teaasLead.body?.id;
      record('TEaaS lead accepts mapped equipment and runs with boiler classification', teaasLead.status === 201 && teaasLead.body?.teaas?.equipmentJson?.[0]?.type === 'Boiler' && teaasLead.body?.teaas?.equipmentJson?.[0]?.equipmentName === equipment.body.name, 'Mapped label is preserved while the existing calculator receives Boiler type.');
      const tamperedTeaas = await request('admin', '/leads/teaas', 'POST', { companyName: `${tag} invalid TEaaS lead`, industryTypeId: activeIndustry.id, equipment: [{ type: 'Boiler', equipmentId: 'unmapped-equipment', steam: 100, hrsPerDay: 8, dpm: 20 }] });
      record('TEaaS lead rejects equipment without an industry mapping', tamperedTeaas.status === 400, 'Invalid equipment relationship returns HTTP 400.');
      const duplicateIndustryMapping = await request('admin', '/admin/masters/industry-equipment', 'POST', { industryTypeId: activeIndustry.id, equipmentId: equipment.body.id });
      record('Duplicate Industry-to-Equipment rejected', duplicateIndustryMapping.status === 409, 'Composite unique constraint maps to HTTP 409.');
      const industryOrder = await request('admin', `/admin/masters/industry-equipment/${industryMapping.body.id}`, 'PATCH', { sortOrder: 3 });
      record('Industry mapping display order edit', industryOrder.status === 200 && industryOrder.body.sortOrder === 3, 'Mapping sort order is editable.');
      const teaOptions = await request('member-a', `/leads/teaas/industry-types?industryTypeId=${activeIndustry.id}`);
      record('TEaaS lookup returns mapped equipment', teaOptions.status === 200 && teaOptions.body.some(row => row.id === equipment.body.id), 'Authenticated Member receives active mapped equipment.');
      await request('admin', `/admin/masters/industry-equipment/${industryMapping.body.id}`, 'PATCH', { active: false });
      const inactiveTeaas = await request('member-a', `/leads/teaas/industry-types?industryTypeId=${activeIndustry.id}`);
      record('Inactive TEaaS mapping is excluded from choices', inactiveTeaas.status === 200 && !inactiveTeaas.body.some(row => row.id === equipment.body.id), 'Inactive mapping is retained but not returned for new selections.');
      await request('admin', `/admin/masters/industry-equipment/${industryMapping.body.id}`, 'PATCH', { active: true });
    } else record('Industry mapping API', false, 'No active IndustryType available in local database.');
    const deactivationResults = await Promise.all([
      request('admin', `/admin/masters/plant-equipment/${mapping.body.id}`, 'PATCH', { active: false }),
      request('admin', `/admin/masters/plant-types/${plant.body.id}`, 'PATCH', { enabled: false }),
      request('admin', `/admin/masters/equipment/${equipment.body.id}`, 'PATCH', { active: false }),
      request('admin', `/admin/masters/fuels/${fuel.body.id}`, 'PATCH', { active: false }),
    ]);
    record('Synthetic verification rows deactivated', deactivationResults.every(result => result.status === 200), 'Synthetic rows remain available for audit/history and are inactive.');
    const failed = results.filter(row => row.status === 'Fail').length;
    console.log(JSON.stringify({ base, assertions: results.length, passed: results.filter(row => row.status === 'Pass').length, failed, results }, null, 2));
    if (failed) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ assertions: results.length, failed: results.filter(row => row.status === 'Fail').length + 1, results, error: error.message }, null, 2));
    process.exitCode = 1;
  } finally {
    if (tokens.admin) {
      for (const [route, id] of [['/leads/industrial', created.industrialLead], ['/leads/teaas', created.teaasLead]]) if (id) await request('admin', `${route}/${id}`, 'DELETE').catch(() => {});
      for (const [route, id, body] of [
        ['/admin/masters/plant-equipment', created.plantMapping, { active: false }],
        ['/admin/masters/industry-equipment', created.industryMapping, { active: false }],
        ['/admin/masters/plant-types', created.plant, { enabled: false }],
        ['/admin/masters/equipment', created.equipment, { active: false }],
        ['/admin/masters/fuels', created.fuel, { active: false }],
      ]) if (id) await request('admin', `${route}/${id}`, 'PATCH', body).catch(() => {});
    }
  }
})();
