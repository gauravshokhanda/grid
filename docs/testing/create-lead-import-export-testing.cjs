const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('../../node_modules/exceljs');

const dir = __dirname;
const cases = [
  ['LEAD-01','Industrial','Download XLSX template','Authenticated custom role with Industrial Import','Download template and open with Excel.','Template opens with Industrial columns and instructions.','PASS','Authenticated API smoke: template response and XLSX bytes verified.'],
  ['LEAD-02','Retail','Download XLSX template','Authenticated custom role with Retail Import','Download template and open with Excel.','Template opens with Retail fields and cylinder JSON instructions.','PASS','Authenticated API smoke: template response verified.'],
  ['LEAD-03','TEaaS','Download XLSX template','Authenticated custom role with TEaaS Import','Download template and open with Excel.','Template opens with TEaaS fields and equipment JSON instructions.','PASS','Authenticated API smoke: template response verified.'],
  ['LEAD-04','Import validation','Reject invalid workbook','Authenticated custom role with Import','Upload a non-XLSX file in preview.','HTTP 400; no record is created.','PASS','Authenticated API smoke: malformed workbook rejected.'],
  ['LEAD-05','Import validation','Row-level required-field errors','Synthetic workbook with one valid and one blank-company row','Preview the workbook.','Valid row stays eligible; invalid row shows its spreadsheet row and error.','PASS','Backend unit test: XLSX parser and preview.'],
  ['LEAD-06','Duplicates','Case-insensitive same-type match','Existing synthetic Industrial lead','Preview a workbook using different company-name casing.','Row rejected and existing Lead link shown only to an actor allowed to view it.','PASS','Authenticated API smoke: duplicate row rejected with existing lead link.'],
  ['LEAD-07','Duplicates','Repeated company within one workbook','Two rows with same company name but different casing','Preview the workbook.','First row remains eligible; later matching row is rejected.','PENDING','Manual workbook case not executed.'],
  ['LEAD-08','Duplicates','Cross-type same-company behavior','Same synthetic company in two different Lead types','Try one import for each type.','Confirm the client-approved cross-type rule before acceptance.','PENDING','V101 defines case-insensitive duplicate check in Lead form but does not specify cross-type matching.'],
  ['LEAD-09','Calculations','Import uses existing calculations and scoring','Synthetic valid Industrial, Retail and TEaaS rows','Import through preview and confirm each Lead detail/grid calculation.','Lead is created through existing service and calculated values/priority are available.','PASS','Authenticated API smoke: all three synthetic imports completed through calculation paths.'],
  ['LEAD-10','Grid','Search, sort, pagination','Synthetic imported Industrial Lead','Search by unique synthetic company, sort by company, request page 1.','One visible matching row with accurate total and page values.','PASS','Authenticated API smoke: search/sort/page returned the synthetic row.'],
  ['LEAD-11','Grid','Sort every applicable displayed column','Synthetic rows with varied values','Click each sortable grid header in ascending and descending order.','All applicable values sort correctly across pages; Retail margin sort is Admin-only.','PENDING','All headers are wired and typechecked; browser/API per-column checks not run.'],
  ['LEAD-12','Export','Filtered Industrial CSV visibility','Custom role with own scope and synthetic Industrial Lead','Export using search and stage filters.','CSV contains only authorized matching records and fields.','PASS','Authenticated API smoke: filtered CSV contained only the synthetic row.'],
  ['LEAD-13','Export','Non-Admin Retail margin confidentiality','Custom non-Admin role with Retail view/export','Export a unique filtered Retail CSV.','No margin column or margin value appears.','PASS','Authenticated API smoke and backend export test.'],
  ['LEAD-14','Export','Admin Retail margin columns','Admin role with Retail export','Export filtered Retail CSV.','Admin export includes the authorized monthly margin column.','PASS','Backend unit test confirms Admin-only margin header/value.'],
  ['LEAD-15','Permissions','Import/Export grant revocation','Current custom session with Import and Export grants','Revoke both grants, then call template/preview/export endpoints for all Lead types.','All direct requests return 403 without a new login.','PASS','Authenticated API smoke: revocation passed across all three modules in same session.'],
  ['LEAD-16','Audit','Import records and batch summary','Synthetic imports in all three Lead types','Inspect System Activity/audit records after import.','Per-record creation and import batch summary identify actor/action/record; no sensitive margin data.','PASS','Authenticated API smoke verified Industrial row and batch audit events.'],
  ['LEAD-17','CSV security','Formula-like text values','Unit fixture with formula-like CSV value and negative numeric value','Export/inspect CSV cells.','Formula-like strings are neutralized while negative numeric values remain accurate.','PASS','Backend unit test covers CSV serialization.'],
  ['LEAD-18','Authorization','Own/team/all scope and cross-user export','Synthetic Admin, Manager, Member and scoped custom roles','Export matching synthetic records while varying scope and owner.','Exports never include records outside the actor’s granted visibility.','PENDING','Full multi-role export scope matrix not executed.'],
  ['LEAD-19','Validation','Invalid nested values and master references','Synthetic invalid Retail cylinder and inactive Industrial/TEaaS master ids','Preview invalid workbook rows and inspect row errors.','Invalid rows are rejected without persisting records.','PENDING','Manual/API matrix not executed.'],
  ['LEAD-20','Limits','File size and row count limits','XLSX larger than 10 MB and workbook above 500 rows','Upload each workbook to preview.','Server rejects files outside the configured limits.','PENDING','Limit boundary tests not executed.'],
  ['LEAD-21','V101','Lead grid layout and interactions','Admin, Manager and Member local accounts','Compare Industrial, Retail and TEaaS grids with V101 at desktop size.','Labels, columns, priority display, filter interactions and layout match the reference.','PENDING','Browser visual acceptance not run.'],
];

async function main() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Lead Import Export');
  sheet.addRow(['Test ID','Module','Scenario','Setup','Steps','Expected result','Status','Evidence']);
  cases.forEach(row => sheet.addRow(row));
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: `H${cases.length + 1}` };
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF184D3B' } };
  [15,18,28,34,62,76,14,72].forEach((width,index) => sheet.getColumn(index + 1).width = width);
  sheet.eachRow((row,index) => { if(index>1) row.alignment = { vertical: 'top', wrapText: true }; });
  await workbook.xlsx.writeFile(path.join(dir,'LEAD_IMPORT_EXPORT_TESTING.xlsx'));
  const quote = value => `"${String(value).replace(/"/g,'""')}"`;
  const csv = [cases[0] && ['Test ID','Module','Scenario','Setup','Steps','Expected result','Status','Evidence'],...cases].map(row => row.map(quote).join(',')).join('\r\n')+'\r\n';
  fs.writeFileSync(path.join(dir,'LEAD_IMPORT_EXPORT_TESTING.csv'),csv,'utf8');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
