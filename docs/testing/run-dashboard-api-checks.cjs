const fs=require('node:fs');
require('dotenv').config({path:'backend/.env'});
const {PrismaClient}=require('@prisma/client');
const prisma=new PrismaClient();
const accounts=JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json','utf8')).accounts;
const fixture=JSON.parse(fs.readFileSync('.tmp/dashboard-test-fixture.json','utf8'));
const api=process.env.DASHBOARD_TEST_API_URL||'http://127.0.0.1:5000/api/v1';
async function call(route,token){const r=await fetch(api+route,{headers:token?{Authorization:`Bearer ${token}`}:{}});const body=await r.json().catch(()=>null);return{status:r.status,body};}
async function login(email,password){const r=await fetch(`${api}/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password})});const b=await r.json().catch(()=>null);if(!r.ok)throw Error(`Login HTTP ${r.status}`);return b.accessToken;}
const check=(name,ok,detail)=>({name,status:ok?'Pass':'Fail',detail});
async function main(){
  const identities=[
    ['admin',{email:process.env.SEED_ADMIN_EMAIL,password:process.env.SEED_ADMIN_PASSWORD},'ADMIN'],
    ['manager-a',accounts['manager-a'],'MANAGER'],['manager-b',accounts['manager-b'],'MANAGER'],
    ['member-a',accounts['member-a'],'MEMBER'],['member-c',accounts['member-c'],'MEMBER'],
  ];
  const results=[];let adminSummary;
  for(const [key,cred,role] of identities){
    const token=await login(cred.email,cred.password);
    const [summary,operations,tasks]=await Promise.all([
      call('/dashboard/summary?range=today',token),call('/dashboard/operations',token),call('/tasks?limit=100',token),
    ]);
    results.push(check(`${key} summary and operations`,summary.status===200&&operations.status===200&&summary.body.scope===(role==='ADMIN'?'ORGANIZATION':role==='MANAGER'?'TEAM':'OWN'),`summary=${summary.status}/${summary.body?.scope}; operations=${operations.status}`));
    const expectedLeads={admin:8,'manager-a':6,'manager-b':2,'member-a':3,'member-c':2}[key];
    const expectedTasks={admin:4,'manager-a':3,'manager-b':1,'member-a':3,'member-c':1}[key];
    const scopedCounts=summary.body?.sales?.current?.leadsCreated===expectedLeads&&summary.body?.tasks?.total===expectedTasks;
    results.push(check(`${key} scoped KPI counts`,scopedCounts,`leads=${summary.body?.sales?.current?.leadsCreated}; tasks=${summary.body?.tasks?.total}; expected leads=${expectedLeads}, tasks=${expectedTasks}`));
    const marginAbsent=role==='ADMIN'||!JSON.stringify(summary.body?.leads?.byType?.RETAIL||{}).includes('pipelineMarginPerMonth');
    results.push(check(`${key} retail margin response`,marginAbsent,role==='ADMIN'?'Admin-only field is available to Admin':`margin field ${marginAbsent?'absent':'present'}`));
    results.push(check(`${key} task drilldown API`,tasks.status===200,`HTTP ${tasks.status}; task rows=${tasks.body?.total??'n/a'}`));
    const retailDetail=await call(`/leads/retail/${fixture.ids['Retail New']}`,token);
    const retailList=await call('/leads/retail?limit=100',token);
    const retailText=JSON.stringify({detail:retailDetail.body,list:retailList.body});
    const allowedRetail=key==='admin'||key==='manager-a'||key==='member-a';
    const retailDetailSafe=allowedRetail
      ? retailDetail.status===200&&(role==='ADMIN'?retailText.includes('321.4567'):!/(retailMarginAmount|marginPerMonth|pipelineMarginPerMonth)/.test(retailText))
      : retailDetail.status===404;
    results.push(check(`${key} retail detail scope and privacy`,retailDetailSafe&&retailList.status===200,`detail=${retailDetail.status}; list=${retailList.status}; non-admin margin keys ${/(retailMarginAmount|marginPerMonth|pipelineMarginPerMonth)/.test(retailText)?'present':'absent'}`));
    const ownLeadId=key==='admin'||key==='manager-a'||key==='member-a'?fixture.ids['Industrial New']:fixture.ids['TEaaS Negotiation'];
    const foreignLeadId=key==='manager-a'?fixture.ids['TEaaS Negotiation']:key==='manager-b'||key==='member-c'?fixture.ids['Industrial New']:fixture.ids['Industrial Won'];
    const ownLeadRoute=ownLeadId===fixture.ids['Industrial New']?`/leads/industrial/${ownLeadId}`:`/leads/teaas/${ownLeadId}`;
    const foreignLeadRoute=foreignLeadId===fixture.ids['Industrial Won']||foreignLeadId===fixture.ids['Industrial New']?`/leads/industrial/${foreignLeadId}`:`/leads/teaas/${foreignLeadId}`;
    const [ownLead,foreignLead]=await Promise.all([call(ownLeadRoute,token),call(foreignLeadRoute,token)]);
    results.push(check(`${key} lead detail scope`,ownLead.status===200&&foreignLead.status===(role==='ADMIN'?200:404),`in-scope=${ownLead.status}; other-scope=${foreignLead.status}`));
    const leadMetadata=await Promise.all(['notes','activities'].map(kind=>call(`${foreignLeadRoute}/${kind}`,token)));
    results.push(check(`${key} foreign lead metadata scope`,leadMetadata.every(response=>response.status===(role==='ADMIN'?200:404)),`notes=${leadMetadata[0].status}; activities=${leadMetadata[1].status}`));
    const ownTaskId=key==='admin'||key==='manager-a'||key==='member-a'?fixture.ids[`${fixture.run} shared overdue`]:fixture.ids[`${fixture.run} other team overdue`];
    const foreignTaskId=key==='manager-a'||key==='member-a'?fixture.ids[`${fixture.run} other team overdue`]:fixture.ids[`${fixture.run} shared overdue`];
    const [ownTask,foreignTask]=await Promise.all([call(`/tasks/${ownTaskId}`,token),call(`/tasks/${foreignTaskId}`,token)]);
    results.push(check(`${key} task detail scope`,ownTask.status===200&&foreignTask.status===(role==='ADMIN'?200:404),`in-scope=${ownTask.status}; other-scope=${foreignTask.status}`));
    const taskMetadata=await Promise.all(['comments','reminders','attachments'].map(kind=>call(`/tasks/${foreignTaskId}/${kind}`,token)));
    results.push(check(`${key} foreign task metadata scope`,taskMetadata.every(response=>response.status===(role==='ADMIN'?200:404)),`comments=${taskMetadata[0].status}; reminders=${taskMetadata[1].status}; attachments=${taskMetadata[2].status}`));
    if(key==='admin')adminSummary=summary.body;
    if(key==='admin'){
      const date=fixture.workDateIst;
      const custom=await call(`/dashboard/summary?range=custom&from=${date}&to=${date}`,token);
      const yesterday=await call('/dashboard/summary?range=yesterday',token);
      const nowIst=new Date(Date.now()+330*60000);const tomorrow=new Date(Date.UTC(nowIst.getUTCFullYear(),nowIst.getUTCMonth(),nowIst.getUTCDate()+1)).toISOString().slice(0,10);
      const reversed=await call(`/dashboard/summary?range=custom&from=${tomorrow}&to=${date}`,token);
      const future=await call(`/dashboard/summary?range=custom&from=${tomorrow}&to=${tomorrow}`,token);
      results.push(check('Admin custom inclusive IST date filter',custom.status===200&&custom.body.sales.current.leadsCreated===8&&custom.body.dateRange.from===summary.body.dateRange.from&&custom.body.dateRange.to===summary.body.dateRange.to,`custom=${custom.status}; leads=${custom.body?.sales?.current?.leadsCreated}; date=${date}`));
      results.push(check('Admin yesterday date filter',yesterday.status===200&&yesterday.body.sales.current.leadsCreated===0,`yesterday=${yesterday.status}; leads=${yesterday.body?.sales?.current?.leadsCreated}`));
      results.push(check('Admin invalid custom date bounds',reversed.status===400&&future.status===400,`reversed=${reversed.status}; future=${future.status}`));
    }
    if(role==='MANAGER'||role==='MEMBER'){
      const foreign=key==='manager-a'?accounts['member-c'].id:key==='manager-b'||key==='member-c'?accounts['member-a'].id:accounts['member-c'].id;
      const scopedManager=role==='MANAGER';
      for(const type of ['industrial','retail','teaas']){
        const response=await call(`/leads/${type}?ownerId=${encodeURIComponent(foreign)}&limit=100`,token);
        const rows=Array.isArray(response.body?.data)?response.body.data:[];
        const noForeign=rows.every(row=>row.owner?.id!==foreign&&row.ownerId!==foreign);
        results.push(check(`${key} ${type} ownerId scope`,response.status===200&&noForeign,`HTTP ${response.status}; returned ${rows.length}; requested out-of-scope owner is excluded`));
      }
      const taskFilter=await call(`/tasks?assigneeId=${encodeURIComponent(foreign)}&limit=100`,token);
      const expectedEmpty=true;
      results.push(check(`${key} foreign assignee filter`,taskFilter.status===200&&(!expectedEmpty||taskFilter.body?.total===0),`HTTP ${taskFilter.status}; total=${taskFilter.body?.total??'n/a'}`));
      const followUps=await call(`/leads/follow-ups?status=pending&ownerId=${encodeURIComponent(foreign)}`,token);
      const safeFollowUps=Array.isArray(followUps.body?.data)&&followUps.body.data.every(row=>row.lead?.ownerId!==foreign);
      results.push(check(`${key} foreign follow-up owner filter`,followUps.status===200&&safeFollowUps,`HTTP ${followUps.status}; returned=${followUps.body?.total??'n/a'}; out-of-scope lead IDs excluded`));
      if(role==='MANAGER'){
        const teamIds=(summary.body.teamPerformance||[]).map(x=>x.userId);
        const target=key==='manager-a'?[accounts['member-a'].id,accounts['member-b'].id]:[accounts['member-c'].id];
        results.push(check(`${key} team member scope`,target.every(id=>teamIds.includes(id))&&(key!=='manager-a'||!teamIds.includes(accounts['member-c'].id)),`Visible Member IDs=${teamIds.length}; expected team membership checked`));
      } else {
        const ownOnly=(summary.body.teamPerformance||[]).length===1&&(summary.body.teamPerformance||[])[0].userId===accounts[key].id;
        results.push(check(`${key} personal team metrics`,ownOnly,`Visible performance rows=${summary.body.teamPerformance?.length??0}`));
      }
    }
  }
  const shiftedNow=new Date(Date.now()+330*60*1000);
  const dayStart=new Date(Date.UTC(shiftedNow.getUTCFullYear(),shiftedNow.getUTCMonth(),shiftedNow.getUTCDate())-330*60*1000);
  const dayEnd=new Date(dayStart.getTime()+24*60*60*1000);
  const activeUserRows=await prisma.user.findMany({where:{status:'ACTIVE'},select:{id:true}});
  const activeIds=activeUserRows.map(row=>row.id);
  const [pendingRows,visitRows,attendanceRows]=await Promise.all([
    prisma.leadFollowUp.findMany({where:{completedAt:null,lead:{deletedAt:null}},select:{dueAt:true}}),
    prisma.fieldVisit.findMany({where:{memberId:{in:activeIds},checkInAt:{gte:dayStart,lt:dayEnd}},select:{id:true}}),
    prisma.attendance.findMany({where:{userId:{in:activeIds},workDate:new Date(Date.UTC(shiftedNow.getUTCFullYear(),shiftedNow.getUTCMonth(),shiftedNow.getUTCDate())),checkInAt:{not:null}},select:{id:true}}),
  ]);
  const databaseActivity={
    pending:pendingRows.length,
    dueToday:pendingRows.filter(row=>row.dueAt>=dayStart&&row.dueAt<dayEnd).length,
    overdue:pendingRows.filter(row=>row.dueAt<dayStart).length,
    visits:visitRows.length,
    checkedIn:attendanceRows.length,
  };
  const exact=adminSummary?.sales?.current?.leadsCreated===8&&adminSummary?.sales?.current?.proposalsSent===1&&adminSummary?.sales?.current?.won===2&&adminSummary?.sales?.current?.pipelineCustomerSavingPerYear==='2164.6357'&&adminSummary?.tasks?.total===4&&adminSummary?.tasks?.byStatus?.OPEN===2&&adminSummary?.tasks?.byStatus?.IN_PROGRESS===1&&adminSummary?.tasks?.byStatus?.COMPLETED===1&&adminSummary?.tasks?.overdue===2&&adminSummary?.leads?.byType?.INDUSTRIAL?.pipelineFuelKgPerMonth==='150.3333'&&adminSummary?.leads?.byType?.INDUSTRIAL?.customerSavingPerYear==='1800.1357'&&adminSummary?.leads?.byType?.TEAAS?.pipelineGcalPerMonth==='3.7500'&&adminSummary?.leads?.byType?.TEAAS?.customerSavingPerMonth==='30.3750'&&adminSummary?.leads?.byType?.RETAIL?.pipelineMarginPerMonth==='321.4567'&&adminSummary?.operations?.attendance?.checkedIn===3;
  results.push(check('Admin activity KPIs match independent MySQL counts',adminSummary?.followUps?.pending===databaseActivity.pending&&adminSummary?.followUps?.dueToday===databaseActivity.dueToday&&adminSummary?.followUps?.overdue===databaseActivity.overdue&&adminSummary?.fieldActivity?.visitsInPeriod===databaseActivity.visits&&adminSummary?.operations?.attendance?.checkedIn===databaseActivity.checkedIn,`DB pending=${databaseActivity.pending}; dueToday=${databaseActivity.dueToday}; overdue=${databaseActivity.overdue}; visits=${databaseActivity.visits}; checkedIn=${databaseActivity.checkedIn}`));
  results.push(check('Admin fixture KPI totals',exact,`created=${adminSummary?.sales?.current?.leadsCreated}; saving/year=${adminSummary?.sales?.current?.pipelineCustomerSavingPerYear}; tasks=${adminSummary?.tasks?.total}; Industrial kg=${adminSummary?.leads?.byType?.INDUSTRIAL?.pipelineFuelKgPerMonth}; Retail margin=${adminSummary?.leads?.byType?.RETAIL?.pipelineMarginPerMonth}`));
  fs.writeFileSync('.tmp/dashboard-api-results.json',JSON.stringify({generatedAt:new Date().toISOString(),results,summary:adminSummary,databaseActivity},null,2));
  console.log(JSON.stringify({total:results.length,passed:results.filter(x=>x.status==='Pass').length,failed:results.filter(x=>x.status==='Fail').length,results},null,2));
  if(results.some(x=>x.status==='Fail'))process.exitCode=1;
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>prisma.$disconnect());
