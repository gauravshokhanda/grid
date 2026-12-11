const ExcelJS = require('../../node_modules/exceljs');
const fs = require('node:fs');
const path = require('node:path');
const out = __dirname;
const cols = ['Test Case ID','Module','Feature','User Role','Preconditions','Test Data','Step-by-step Testing Instructions','Expected Result','Actual Result','Status','Severity','Bug Description','Developer Remarks'];
const modules = [
  ['ADMIN_BUSINESS_PARAMETERS','Admin Business Parameters',[
    ['AP-01','Industrial scoring configuration','Admin','Admin signed in; synthetic leads exist.','Approved rubric values from seed rules.','Open scoring settings; change one confirmed point band; save and reload.','Saved value persists and is consumed by backend scoring; audit has before/after.'],
    ['AP-02','Automatic re-scoring','Admin','Multiple synthetic Industrial leads cover different score bands.','Synthetic leads with saved calculations.','Change an applicable rubric value, then inspect each affected lead and Dashboard.','All in-scope leads recalculate atomically; prior calculation snapshots and activity remain.'],
    ['AP-03','Failed recalculation rollback','Admin','Synthetic lead has incomplete calculation inputs.','Invalid/unscorable affected lead.','Attempt a configuration change that triggers re-score.','Failure is visible; configuration and lead scores cannot be left partially updated.'],
    ['AP-04','Role protection','Manager / Member','Valid Manager and Member sessions.','Requests to Admin parameter routes.','GET and attempt mutation on each parameter API.','Both roles are denied; no pricing or margin configuration is returned.'],
    ['AP-05','System Activity audit','Admin','Admin can open activity feed.','Synthetic configuration update.','Update a parameter and filter System Activity by entity/action.','Actor, action, identifier, time and safe previous/updated values are visible.'],
    ['AP-06','Admin page rendering','Admin','Web app running; browser available.','Desktop and mobile widths.','Open each parameter route; inspect loading, empty, error and validation states.','Page follows V101 and remains usable without console/network errors.'],
  ]],
  ['PRIORITY_PARAMETERS','Priority Parameters',[
    ['PP-01','Industrial score boundaries','Admin','Scoring engine available.','Volume: 9,999; 10,000; 25,000; 50,000; 75,000 kg/month.','Calculate a lead at each boundary.','Points are 4, 10, 18, 25, 30 respectively; 0/unknown yields 0.'],
    ['PP-02','Saving score boundaries','Admin','Scoring engine available.','Monthly savings: 0; 1; 50,000; 150,000; 300,000; 500,000.','Calculate each fixture.','Points are 0, 3, 7, 12, 16, 20 respectively.'],
    ['PP-03','Priority thresholds','Admin','Industrial score can be controlled by fixture.','Scores 44, 45, 69, 70.','Calculate all four fixtures.','44 Low; 45 Medium; 69 Medium; 70 High.'],
    ['PP-04','Contact cap','Admin','Synthetic contact records.','Decision maker with phone and email.','Calculate contact factor.','Contact score is capped at 15.'],
    ['PP-05','Config update affects scoring','Admin','Parameter editor exists.','One approved scoring parameter.','Edit and save, then create/edit a lead.','Calculation uses the persisted setting and records a new snapshot.'],
  ]],
  ['PRICE_BASIS','Price Basis',[
    ['PB-01','Effective date inclusive boundaries','Admin','Rows available for adjacent dates.','From 2026-01-01 through 2026-01-31 inclusive.','Query calculation on both boundary dates and next date.','From/to dates are inclusive; next period selected after end.'],
    ['PB-02','Overlap latest start wins','Admin','Overlapping synthetic records in isolated DB.','Two dates with overlapping ranges.','Request effective price during overlap.','Record with latest effective-from date wins.'],
    ['PB-03','Gap fallback','Admin','Prior row and a gap exist in isolated DB.','A date after prior period and before next.','Request effective price within gap.','Latest record before gap is selected, per V101.'],
    ['PB-04','Decimal accuracy','Admin','Admin price API available.','Decimal amounts with four fractional digits.','Save and read values, then run calculation.','Prisma Decimal precision is preserved; no binary-float drift.'],
    ['PB-05','Invalid interval rejection','Admin','Admin price API available.','effectiveTo earlier than effectiveFrom.','Submit invalid date range.','Request rejected; no row or audit event is created.'],
    ['PB-06','Admin only','Manager / Member','Valid non-Admin sessions.','GET and POST price configuration.','Call endpoints as Manager and Member.','403/denied; no pricing configuration payload.'],
  ]],
  ['FOLLOWUP_PARAMETERS','Follow-up Parameters',[
    ['FU-01','Stage cadence configuration','Admin','Admin cadence page/API available.','New 2d; Contacted 3d; Qualified 7d; Site Survey 7d; Proposal 3d; Negotiation 2d; On Hold 30d.','Read, edit one cadence and reload.','Persisted stage interval is shown and audit logged.'],
    ['FU-02','New lead due date','Member','Synthetic lead creation enabled.','New stage with configured cadence.','Create a lead; inspect follow-up due date.','Due date reflects configured offset and appears in Today.'],
    ['FU-03','Stage change scheduling','Member','Lead exists with no active duplicate follow-up.','Move to configured stage.','Change stage and inspect follow-up/task/reminder.','Correct schedule created; no duplicate active task/reminder.'],
    ['FU-04','Existing schedule on cadence edit','Admin','Pending follow-up exists.','Update cadence for its stage.','Edit parameter and inspect existing due date/history.','Behavior follows confirmed policy; until confirmed, no silent reschedule.'],
    ['FU-05','Terminal stages','Admin','Admin cadence page/API available.','Won and Lost.','Inspect cadence choices and scheduling after terminal transition.','Only approved behavior is applied; no inferred schedule.'],
  ]],
  ['RETAIL_PRICE_LIST','Retail Price List',[
    ['RP-01','Retail price entry CRUD','Admin','Admin Retail price-list route/API available.','Synthetic cylinder type and approved price/margin.','Create/edit entry and reload history.','Price, discount, margin and effective dates persist with audit.'],
    ['RP-02','Monthly margin formula','Admin','Retail calculation fixture available.','10 cylinders/month; margin ₹150/cylinder; offered discount ₹20.','Calculate the Retail lead.','Margin is ₹1,300/month: 10 × (150 − 20).'],
    ['RP-03','Margin confidentiality','Manager / Member','Non-Admin Retail lead and sessions.','Synthetic retail line with margin.','Call list/detail/dashboard/Today/export/audit/trash surfaces.','Margin values and derived margin fields are absent everywhere.'],
    ['RP-04','Effective price lookup','Admin','Two synthetic effective rows.','Same cylinder, different dates.','Calculate on dates on either side of change.','Applicable row selected by agreed effective-date policy.'],
    ['RP-05','No approved defaults','Admin','Empty isolated price list.','V101 sample rows only.','Open configuration with no approved local entries.','No illustrative V101 sample values are presented as persisted defaults.'],
  ]],
  ['TEAAS_PARAMETERS','TEaaS Parameters',[
    ['TP-01','Heat load boundaries','Admin','TEaaS scoring available.','299,999; 300,000; 750,000; 1,500,000; 3,000,000 kcal/month.','Calculate each fixture.','Points are 4, 10, 18, 25, 30 respectively; zero/missing = 0.'],
    ['TP-02','TEaaS saving/fuel/contact/stage','Admin','TEaaS synthetic lead and contacts.','Known saving bands, fuel types, contacts, stages.','Calculate and inspect breakdown.','Remaining categories follow confirmed Industrial rubric.'],
    ['TP-03','Priority thresholds','Admin','TEaaS score fixture.','Scores 44, 45, 69, 70.','Calculate fixtures.','44 Low; 45 Medium; 69 Medium; 70 High.'],
    ['TP-04','TEaaS parameter update and rescore','Admin','Admin TEaaS rubric editor available.','Multiple synthetic leads.','Edit confirmed rule, save and compare lead list/detail/Dashboard.','Affected leads recalculate and prior snapshots remain.'],
    ['TP-05','Admin-only configuration','Manager / Member','Non-Admin sessions.','Configuration GET and mutation requests.','Call endpoint as Manager and Member.','Both denied.'],
  ]],
];
const all = modules.flatMap(([prefix,module,rows])=>rows.map(([id,feature,role,pre,data,steps,expected])=>({id:`${prefix.slice(0,2)}-${id}`,module,feature,role,pre,data,steps,expected,actual:'',status:'Pending',severity:/confidential|rollback|permission|margin|rescore/i.test(feature)?'High':'Medium',bug:'',remarks:'Not executed in this checkout; retain Pending until verified.'})));
const sheetNames=['UI Testing','Functional Testing','API Testing','Calculation Testing','Database Testing','Role and Permission Testing','Integration Testing','Regression Testing','Bug Tracker'];
function addCases(ws, cases) {
  ws.addRow(cols); ws.getRow(1).height=36;
  ws.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'},size:10};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1B5E3F'}};c.alignment={vertical:'middle',horizontal:'center',wrapText:true};});
  for(const t of cases){const r=ws.addRow([t.id,t.module,t.feature,t.role,t.pre,t.data,t.steps,t.expected,t.actual,t.status,t.severity,t.bug,t.remarks]);r.height=58;r.eachCell(c=>{c.alignment={vertical:'top',wrapText:true};});}
  ws.columns=[18,24,34,20,40,36,58,48,42,14,14,36,42].map(width=>({width})); ws.views=[{state:'frozen',ySplit:1}];
  ws.autoFilter={from:'A1',to:`M${Math.max(1,cases.length+1)}`};
  if(cases.length){
    ws.dataValidations.add(`J2:J${cases.length+1}`,{type:'list',allowBlank:false,formulae:['"Pending,Pass,Fail,Blocked"']});
    ws.addConditionalFormatting({ref:`J2:J${cases.length+1}`,rules:['Pass','Fail','Pending','Blocked'].map((s,i)=>({type:'containsText',operator:'containsText',text:s,style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:['FFE8F5E9','FFFDE8E8','FFFFF4CC','FFFFE0B2'][i]}}}}))});
  }
}
function csvEscape(x){return `"${String(x??'').replace(/"/g,'""')}"`;}
async function main(){
  for(const [prefix,module,rows] of modules){
    const cases=all.filter(c=>c.module===module); const wb=new ExcelJS.Workbook();wb.creator='Grid V2 QA';wb.calcProperties.fullCalcOnLoad=true;
    const summary=wb.addWorksheet('Testing Summary');summary.addRows([['Grid V2 | '+module],['Metric','Count'],['Total cases',{formula:`COUNTA('All Test Cases'!A2:A${cases.length+1})`}],['Passed',{formula:`COUNTIF('All Test Cases'!J2:J${cases.length+1},"Pass")`}],['Failed',{formula:`COUNTIF('All Test Cases'!J2:J${cases.length+1},"Fail")`}],['Pending',{formula:`COUNTIF('All Test Cases'!J2:J${cases.length+1},"Pending")`}],['Blocked',{formula:`COUNTIF('All Test Cases'!J2:J${cases.length+1},"Blocked")`}],['Pass percentage',{formula:'IF(B3=0,0,B4/B3)',result:0}],[],['Status note','Only executed successful cases may be marked Pass. Unexecuted manual cases remain Pending.']]);summary.getCell('B8').numFmt='0.0%';summary.columns=[{width:34},{width:95}];
    const categories=['UI','Functional','API','Calculation','Database','Role and Permission','Integration','Regression'];
    for(let i=0;i<sheetNames.length;i++){const ws=wb.addWorksheet(sheetNames[i]);const selected=cases.filter((_,idx)=>categories[idx%categories.length]===sheetNames[i].replace(' Testing',''));addCases(ws,selected);}
    const allWs=wb.addWorksheet('All Test Cases');addCases(allWs,cases);
    const base=path.join(out,`${prefix}_TESTING`);await wb.xlsx.writeFile(`${base}.xlsx`);
    fs.writeFileSync(`${base}.csv`,[cols.map(csvEscape).join(','),...cases.map(c=>[c.id,c.module,c.feature,c.role,c.pre,c.data,c.steps,c.expected,c.actual,c.status,c.severity,c.bug,c.remarks].map(csvEscape).join(','))].join('\r\n'));
    const md=['# '+module+' manual testing', '',`**Web:** http://localhost:3000  `,'**API:** http://127.0.0.1:5000/api/v1','','Use isolated synthetic development records only. Do not reset the database or use V101 sample price rows as approved configuration. Tests below are Pending until run.','',...cases.map(c=>`## ${c.id} — ${c.feature}\n\n- Role: ${c.role}\n- Preconditions: ${c.pre}\n- Test data: ${c.data}\n- Steps: ${c.steps}\n- Expected: ${c.expected}\n- Actual: Not executed\n- Status: Pending\n- Severity: ${c.severity}\n- Bug: None recorded\n- Developer remarks: ${c.remarks}`)].join('\n');
    fs.writeFileSync(`${base}_MANUAL_TESTING.md`,md);
    const check=new ExcelJS.Workbook();await check.xlsx.readFile(`${base}.xlsx`);if(check.getWorksheet('All Test Cases').rowCount!==cases.length+1||check.getWorksheet('Testing Summary').getCell('B3').value.formula===undefined)throw new Error(`Workbook validation failed: ${prefix}`);
    console.log(`${prefix}: ${cases.length} pending cases; workbook reopened successfully`);
  }
  // Append the new parameter cases to the existing Admin workbook without changing its existing evidence.
  const adminFile=path.join(out,'ADMIN_TESTING.xlsx'); if(fs.existsSync(adminFile)){
    const wb=new ExcelJS.Workbook();await wb.xlsx.readFile(adminFile);const ws=wb.getWorksheet('All Test Cases');if(ws){for(const c of all){ws.addRow([c.id,c.module,c.feature,c.role,c.pre,c.data,c.steps,c.expected,c.actual,c.status,c.severity,c.bug,c.remarks]);}await wb.xlsx.writeFile(adminFile);}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
