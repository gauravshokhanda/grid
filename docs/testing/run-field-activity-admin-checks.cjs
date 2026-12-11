const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });
const base = process.env.FIELD_ACTIVITY_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json','utf8')).accounts;
const tokens = {};
const results=[];
async function login(key) {
  const account=key==='admin'?{email:process.env.SEED_ADMIN_EMAIL,password:process.env.SEED_ADMIN_PASSWORD}:accounts[key];
  const response=await fetch(`${base}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email,password:account.password})});
  const body=await response.json(); if(!response.ok)throw new Error(`Synthetic ${key} login returned ${response.status}.`); tokens[key]=body.accessToken;
}
async function request(key,route) { const response=await fetch(`${base}${route}`,{headers:{Authorization:`Bearer ${tokens[key]}`}});return{status:response.status,body:await response.json().catch(()=>null)}; }
function check(name,ok,detail) { results.push({name,status:ok?'Pass':'Fail',detail}); if(!ok)throw new Error(`${name}: ${detail}`); }
(async()=>{
  for(const key of ['admin','manager-a','member-a'])await login(key);
  const admin=await request('admin','/field-activity/admin/overview');
  check('Admin Field Activity overview',admin.status===200&&Array.isArray(admin.body.members),`HTTP ${admin.status}; field Members ${admin.body?.summary?.fieldMembers??'n/a'}.`);
  check('Map provider limitation is disclosed',admin.status===200&&admin.body.map.available===false&&admin.body.map.message.includes('not fabricated'),'Provider-free coordinates-only response.');
  check('Overview has synthetic saved route rows',admin.status===200&&admin.body.members.some(row=>row.route?.points?.length>=2),'Overview reads the actual synthetic route.');
  check('Manager denied Admin organization overview',(await request('manager-a','/field-activity/admin/overview')).status===403,'Manager receives forbidden response.');
  check('Member denied Admin organization overview',(await request('member-a','/field-activity/admin/overview')).status===403,'Member receives forbidden response.');
  check('Admin office configuration list',(await request('admin','/admin/offices')).status===200,'Admin office list returns successfully.');
  check('Member denied office configuration',(await request('member-a','/admin/offices')).status===403,'Member receives forbidden response.');
  const evidence={finishedAt:new Date().toISOString(),assertions:results.length,passed:results.filter(x=>x.status==='Pass').length,failed:results.filter(x=>x.status==='Fail').length,results};
  fs.writeFileSync('.tmp/field-activity-admin-evidence.json',JSON.stringify(evidence,null,2));
  console.log(JSON.stringify({assertions:evidence.assertions,passed:evidence.passed,failed:evidence.failed,evidenceFile:'.tmp/field-activity-admin-evidence.json'}));
  for(const token of Object.values(tokens))await fetch(`${base}/auth/logout`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:'{}'}).catch(()=>undefined);
})().catch(error=>{console.error(error instanceof Error?error.message:'Admin Field Activity checks failed.');process.exitCode=1;});
