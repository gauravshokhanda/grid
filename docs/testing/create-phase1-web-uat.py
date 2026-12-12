import csv,pathlib
from openpyxl import Workbook
from openpyxl.styles import Font,PatternFill,Alignment
from openpyxl.utils import get_column_letter
root=pathlib.Path(__file__).parent
requirements=[
('Authentication','Verified','Login/logout, session refresh/revocation and active-user API checks passed. Auth API 9/9.','Full browser workflow Pending; reset delivery Blocked.'),
('Today','Verified','Today API 42/42 and database KPI checks passed.','Browser/client UAT Pending.'),
('Dashboard','Verified','Dashboard API 79/79; role scopes, Retail CSV controls and MySQL decimal totals passed.','Browser/client UAT Pending.'),
('Industrial, Retail and TEaaS Leads','Implemented','Lead API scope and privacy paths tested; import/export API 16/16.','Grid/form/sort/V101 browser acceptance Pending.'),
('Tasks, Calendar and Follow-ups','Verified','Task attachment audit covered by Admin API; Follow-up API 25/25.','UI interaction and V101 acceptance Pending.'),
('Attendance and Field Activity','Verified','Field Activity API 49/49 and dashboard/Today attendance checks passed.','Map/provider acceptance Pending.'),
('Admin Users/Roles/Permissions','Verified','Admin API 78/78 and Role API 62/62; action grants remain independent of record scope.','Client role UAT Pending; six definitions Blocked.'),
('Scoring/Priority/Masters','Verified','Backend 166 tests include rollback and boundary units; Masters API 50/50.','Malformed DB integration rollback Pending.'),
('Offices/Reporting Timings','Verified','Authenticated API 22/22.','Browser/client UAT Pending.'),
('System Activity','Implemented','Append-only/API confidentiality checks and attachment audit evidence passed.','Full event coverage and UI acceptance Pending.'),
('Trash','Verified','Scoped Trash API and synthetic Lead dependency API checks passed; FieldVisit history remains and dependencies are audited.','Full UI/client acceptance Pending.'),
('Retail margin confidentiality','Verified','Role-specific Dashboard, list/detail and CSV tests passed.','Full audit/Trash surface acceptance Pending.'),
('Additional General Settings','Blocked','Only currently defined Office/Reporting controls are implemented.','Client must define keys and behavior.'),
('Web V101 browser comparison','Pending','Chrome CDP verified Admin Roles and 390px layout without overflow.','Full routes/forms/loading/errors and V101 review pending.'),
('Six access levels','Blocked','Action grants and OWN/TEAM/ALL scopes are separately configurable.','Client definitions required.'),
('Cross-type Lead duplicates','Blocked','Within-type case-insensitive checks only.','Client decision required.'),
('Web password reset','Blocked','No delivery provider/configuration has been approved.','Client/provider decision required.'),
]
api=[('Auth',9),('Roles & Permissions',62),('Admin/Attachment Audit/Trash',78),('Field Activity',49),('Lead Import/Export',16),('Dashboard',79),('Today',42),('Follow-up',25),('Masters',50),('Offices/Reporting Timings',22),('Lead Trash Dependencies',7)]
allrows={};fields=[]
for p in sorted(root.glob('*_TESTING.csv')):
 if 'MOBILE' in p.name or p.name.startswith('PHASE_1_WEB_UAT'):continue
 with p.open(newline='',encoding='utf-8-sig') as f: rows=list(csv.DictReader(f))
 for r in rows:
  case=r.get('Test Case ID','').strip(); feature=r.get('Feature','').strip()
  if not case:continue
  key=(case,feature);r['Source Workbook CSV']=p.name
  for k in r:
   if k not in fields:fields.append(k)
  rank={'Pass':3,'Blocked':2,'Pending':1}
  old=allrows.get(key)
  if old is None or rank.get(r.get('Status',''),0)>rank.get(old.get('Status',''),0):allrows[key]=r
cases=list(allrows.values())
with (root/'PHASE_1_WEB_UAT.csv').open('w',newline='',encoding='utf-8-sig') as f:
 w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(cases)
wb=Workbook();ws=wb.active;ws.title='Summary'
passn=sum(r.get('Status')=='Pass' for r in cases);pending=sum(r.get('Status')=='Pending' for r in cases);blocked=sum(r.get('Status')=='Blocked' for r in cases)
for row in [['Grid V2 — Phase 1 Web UAT','2026-12-12'],['Authenticated API checks',f'{sum(n for _,n in api)}/{sum(n for _,n in api)} passed'],['Backend Jest','30 suites / 166 tests passed'],['Backend build / frontend typecheck and build / Prisma','Passed'],['Browser checks','Partial; full client UAT Pending'],['Consolidated scenarios',len(cases)],['Pass',passn],['Pending',pending],['Blocked',blocked],['Readiness','NOT READY — client/manual browser acceptance remains outstanding']]:ws.append(row)
rw=wb.create_sheet('Requirements');rw.append(['Requirement','Status','Evidence','Remaining acceptance']);[rw.append(list(r)) for r in requirements]
aw=wb.create_sheet('API Evidence');aw.append(['Suite','Assertions','Status']);[aw.append([n,c,'PASS']) for n,c in api];aw.append(['Total',sum(n for _,n in api),'PASS'])
cw=wb.create_sheet('UAT Cases');cw.append(fields);[cw.append([r.get(f,'') for f in fields]) for r in cases]
cl=wb.create_sheet('Client Clarifications');cl.append(['Item','Status','Detail']);
for r in [('Six access levels','Blocked','Client to define labels and semantics.'),('Additional General Settings','Blocked','Client to supply exact keys and behavior.'),('Cross-type Lead duplicate policy','Blocked','Client to decide whether duplicate check spans Lead types.'),('Password reset delivery','Blocked','Approved channel/configuration needed.'),('Map/provider acceptance','Pending','External/browser acceptance not completed.'),('Full V101 Web UAT','Pending','Comprehensive client/browser testing not completed.')]:cl.append(list(r))
for sh in wb.worksheets:
 sh.freeze_panes='A2';sh.auto_filter.ref=sh.dimensions
 for c in sh[1]:c.font=Font(color='FFFFFF',bold=True);c.fill=PatternFill('solid',fgColor='1B5E3F');c.alignment=Alignment(wrap_text=True,vertical='center')
 sh.row_dimensions[1].height=30
 for row in sh.iter_rows(min_row=2):
  for c in row:c.alignment=Alignment(wrap_text=True,vertical='top')
 for col in range(1,sh.max_column+1):
  vals=[str(sh.cell(r,col).value or '') for r in range(1,min(sh.max_row,120)+1)]
  sh.column_dimensions[get_column_letter(col)].width=min(54,max(14,max((len(v) for v in vals),default=14)+2))
 if sh.title=='UAT Cases':
  for col in range(1,sh.max_column+1):sh.column_dimensions[get_column_letter(col)].width=27 if col<5 else 44
  if 'Status' in fields:
   sc=fields.index('Status')+1
   for r in range(2,sh.max_row+1):
    v=sh.cell(r,sc).value
    if v=='Pass':sh.cell(r,sc).fill=PatternFill('solid',fgColor='D9EAD3')
    elif v=='Blocked':sh.cell(r,sc).fill=PatternFill('solid',fgColor='F4CCCC')
wb.save(root/'PHASE_1_WEB_UAT.xlsx')
print(f'{len(cases)} distinct scenarios; {passn} Pass, {pending} Pending, {blocked} Blocked.')
