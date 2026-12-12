const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });
const { PrismaClient } = require('../../node_modules/@prisma/client');
const jwt = require('../../node_modules/jsonwebtoken');
const ExcelJS = require('../../node_modules/exceljs');

const prisma = new PrismaClient();
const api = process.env.LEAD_IMPORT_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const results = [];
let token;
let userId;
let roleId;
let sessionId;
let leadId;
const importedLeads = [];
const record = (name, passed, details) => results.push({ name, result: passed ? 'PASS' : 'FAIL', ...(details ? { details } : {}) });

async function request(url, options = {}) {
  return fetch(`${api}${url}`, { ...options, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) } });
}

async function fileRequest(url, buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  const companyCol = sheet.getRow(1).values.indexOf('Company name');
  const cityCol = sheet.getRow(1).values.indexOf('City');
  sheet.getCell(2, companyCol).value = `GRIDV2 SYNTHETIC IMPORT ${Date.now()}`;
  sheet.getCell(2, cityCol).value = 'Synthetic City';
  const leadName = sheet.getCell(2, companyCol).value;
  const xlsx = Buffer.from(await workbook.xlsx.writeBuffer());
  const form = new FormData();
  form.append('file', new Blob([xlsx]), 'synthetic-industrial.xlsx');
  const response = await request(url, { method: 'POST', body: form });
  return { response, leadName };
}

(async () => {
  try {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured.');
    const role = await prisma.role.create({ data: {
      key: `LEAD_IMPORT_SMOKE_${Date.now()}`, name: `Lead import smoke ${Date.now()}`,
      description: 'Temporary automated API verification role.',
      grants: { create: [
        { moduleKey: 'INDUSTRIAL_LEADS', actions: ['view', 'import', 'export', 'delete'], scope: 'OWN' },
        { moduleKey: 'RETAIL_LEADS', actions: ['view', 'import', 'export', 'delete'], scope: 'OWN' },
        { moduleKey: 'TEAAS_LEADS', actions: ['view', 'import', 'export', 'delete'], scope: 'OWN' },
      ] },
    } });
    roleId = role.id;
    const user = await prisma.user.create({ data: {
      displayName: 'Synthetic Lead Import Checker', email: `lead-import-${Date.now()}@example.test`, status: 'ACTIVE', roleId: role.id,
    } });
    userId = user.id;
    const session = await prisma.userSession.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + 10 * 60_000), userAgent: 'synthetic-lead-import-check' } });
    sessionId = session.id;
    token = jwt.sign({ sub: user.id, sid: session.id }, process.env.JWT_SECRET, { expiresIn: '10m' });

    const template = await request('/leads/industrial/import/template');
    const templateBytes = Buffer.from(await template.arrayBuffer());
    record('Authorized industrial XLSX template download', template.status === 200 && template.headers.get('content-type')?.includes('spreadsheetml') && templateBytes.length > 1000);

    const invalid = new FormData(); invalid.append('file', new Blob(['not an xlsx']), 'invalid.xlsx');
    const invalidResponse = await request('/leads/industrial/import/preview', { method: 'POST', body: invalid });
    record('Invalid Excel workbook rejected', invalidResponse.status === 400);

    const valid = await fileRequest('/leads/industrial/import/preview', templateBytes);
    const preview = await valid.response.json();
    record('Synthetic valid workbook previewed', valid.response.status === 201 || valid.response.status === 200 ? preview.validRows === 1 : false);

    const importResponse = await request('/leads/industrial/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: preview.rows }) });
    const imported = await importResponse.json();
    leadId = imported.successful?.[0]?.id;
    if(leadId) importedLeads.push({kind:'industrial',id:leadId,name:valid.leadName});
    record('Synthetic Industrial Lead imported and calculated', importResponse.ok && imported.summary?.imported === 1 && !!leadId, importResponse.ok ? imported.rejected?.[0]?.errors?.join(' ') : imported.message);

    const search = encodeURIComponent(valid.leadName);
    const gridResponse = await request(`/leads/industrial?search=${search}&sortBy=companyName&sortOrder=asc&page=1&limit=20`);
    const grid = await gridResponse.json();
    record('Search, sort and pagination return the synthetic lead', gridResponse.ok && grid.total === 1 && grid.data?.[0]?.companyName === valid.leadName, `HTTP ${gridResponse.status}; rows ${grid.data?.length ?? 0}; total ${grid.total ?? 'n/a'}`);

    const duplicateBook = new ExcelJS.Workbook(); await duplicateBook.xlsx.load(templateBytes);
    const duplicateSheet = duplicateBook.worksheets[0]; const companyCol = duplicateSheet.getRow(1).values.indexOf('Company name');
    duplicateSheet.getCell(2, companyCol).value = valid.leadName.toLowerCase();
    const duplicateForm = new FormData(); duplicateForm.append('file', new Blob([Buffer.from(await duplicateBook.xlsx.writeBuffer())]), 'duplicate.xlsx');
    const duplicateResponse = await request('/leads/industrial/import/preview', { method: 'POST', body: duplicateForm });
    const duplicate = await duplicateResponse.json();
    record('Case-insensitive duplicate is rejected with an existing lead link', duplicateResponse.ok && duplicate.validRows === 0 && duplicate.errors?.[0]?.existingLeadId === leadId, duplicate.errors?.[0]?.errors?.join(' ') ?? `HTTP ${duplicateResponse.status}`);

    const csvResponse = await request(`/leads/industrial/export?search=${search}&sortBy=companyName&sortOrder=asc`);
    const csv = await csvResponse.text();
    record('Filtered CSV contains only the synthetic authorized lead', csvResponse.ok && csv.includes(valid.leadName) && !csv.includes('Retail margin'), `HTTP ${csvResponse.status}; synthetic match ${csv.includes(valid.leadName)}`);

    const retailCsvResponse = await request('/leads/retail/export?search=GRIDV2_SYNTHETIC_NO_MATCH');
    const retailCsv = await retailCsvResponse.text();
    record('Non-Admin Retail export excludes all margin columns', retailCsvResponse.ok && !/margin/i.test(retailCsv));

    for(const kind of ['retail','teaas']){
      const typeTemplate=await request(`/leads/${kind}/import/template`);const bytes=Buffer.from(await typeTemplate.arrayBuffer());
      const typeValid=await fileRequest(`/leads/${kind}/import/preview`,bytes);const typePreview=await typeValid.response.json();
      const typeImport=await request(`/leads/${kind}/import`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:typePreview.rows})});
      const typeResult=await typeImport.json();const id=typeResult.successful?.[0]?.id;
      if(id)importedLeads.push({kind,id,name:typeValid.leadName});
      record(`${kind} template, preview, import and calculation`,typeTemplate.ok&&typePreview.validRows===1&&typeImport.ok&&typeResult.summary?.imported===1&&!!id,typeImport.ok?typeResult.rejected?.[0]?.errors?.join(' '):typeResult.message);
      const typeCsv=await request(`/leads/${kind}/export?search=${encodeURIComponent(typeValid.leadName)}`);
      const typeCsvText=await typeCsv.text();
      record(`${kind} filtered CSV is scoped to its synthetic record`,typeCsv.ok&&typeCsvText.includes(typeValid.leadName)&&!typeCsvText.includes('Retail margin'));
      if(kind==='retail')record('Retail CSV omits margin for a non-Admin custom role',!/^.*margin.*$/im.test(typeCsvText));
    }

    await prisma.roleGrant.updateMany({ where: { roleId, moduleKey: { in: ['INDUSTRIAL_LEADS', 'RETAIL_LEADS', 'TEAAS_LEADS'] } }, data: { actions: ['view'] } });
    const revocations=await Promise.all(['industrial','retail','teaas'].flatMap(kind=>[
      request(`/leads/${kind}/export?search=GRIDV2_SYNTHETIC_NO_MATCH`),
      request(`/leads/${kind}/import/preview`,{method:'POST',body:new FormData()}),
    ]));
    record('Import and Export revocation takes effect on the current session for all Lead types', revocations.every(response=>response.status===403));

    if (importedLeads.length) {
      await prisma.roleGrant.updateMany({ where: { roleId, moduleKey: { in: ['INDUSTRIAL_LEADS', 'RETAIL_LEADS', 'TEAAS_LEADS'] } }, data: { actions: ['view', 'import', 'export', 'delete'] } });
      let deletedAll=true;
      for(const item of importedLeads){const deleted=await request(`/leads/${item.kind}/${item.id}`,{method:'DELETE'});deletedAll=deletedAll&&deleted.ok;}
      record('Synthetic imported leads soft-deleted after verification', deletedAll);
      const event = await prisma.auditEvent.findFirst({ where: { actorId: userId, action: 'INDUSTRIAL_LEAD_CREATED', entityId: leadId }, select: { id: true } });
      const batchEvent = await prisma.auditEvent.findFirst({ where: { actorId: userId, action: 'INDUSTRIAL_LEADS_IMPORTED' }, select: { id: true } });
      record('Lead creation and import batch are audited', !!event && !!batchEvent);
    }
  } catch (error) {
    results.push({ name: 'API smoke execution', result: 'FAIL' });
  } finally {
    if (importedLeads.length && token) {
      if(roleId)await prisma.roleGrant.updateMany({where:{roleId},data:{actions:['view','import','export','delete']}}).catch(()=>undefined);
      for(const item of importedLeads){try{await request(`/leads/${item.kind}/${item.id}`,{method:'DELETE'});}catch{} await prisma.lead.updateMany({where:{id:item.id,deletedAt:null},data:{deletedAt:new Date()}}).catch(()=>undefined);}
    }
    if (sessionId) await prisma.userSession.deleteMany({ where: { id: sessionId } }).catch(() => undefined);
    if (userId) await prisma.user.deleteMany({ where: { id: userId } }).catch(() => undefined);
    if (roleId) await prisma.role.deleteMany({ where: { id: roleId } }).catch(() => undefined);
    await prisma.$disconnect();
    console.log(JSON.stringify({ checks: results, passed: results.filter(x => x.result === 'PASS').length, failed: results.filter(x => x.result === 'FAIL').length }, null, 2));
    if (results.some(x => x.result === 'FAIL')) process.exitCode = 1;
  }
})();
