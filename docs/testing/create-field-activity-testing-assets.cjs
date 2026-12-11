const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');

const out = __dirname;
const columns = ['Test Case ID','Module','Feature','User Role','Preconditions','Test Data','Testing Steps','Expected Result','Actual Result','Status','Severity','Bug Description','Developer Remarks'];
const categories = ['UI Testing','Functional Testing','API Testing','Database Testing','Permission Testing','Calculation Testing','Offline Testing','Physical Device Testing','Integration Testing','Regression Testing'];
const suites = {
  FIELD_ACTIVITY: [
    ['UI Testing','Admin monitor rendering and filters','Admin','Admin signed in; API available.','Synthetic team and recorded day.','Open /field-activity; change date and office filters; refresh.','Team, statuses, date and office filters reflect the authenticated Admin API.'],
    ['UI Testing','Role-specific monitor visibility','Member, Manager','Signed in as each role.','Member/Manager tokens.','Open /field-activity directly and from navigation.','Only Admin sees the organization monitor; unauthorized direct route is denied.'],
    ['Physical Device Testing','Native Member attendance and site-visit lifecycle','Field-based Member','Expo development build, local API and synthetic account.','Office check-in/out, one planned visit and one customer-site visit.','On a device, load Field Activity, save office attendance, schedule a lead, check in at the site, enter outcome/next step and check out.','Saved day entries reload from API; location is requested only on the explicit attendance/site action; no foreign lead/visit is changed.'],
    ['Functional Testing','Working-session Start and duplicate start','Field-based Member','Active field-based Member; no active session or existing active session.','Synthetic field Member.','Tap Start my day twice and compare session IDs.','One active session is created; repeat returns the same session.','Pass','Unit test passed: FieldActivityService start and repeated-start case.'],
    ['Functional Testing','End working day and repeated end','Field-based Member','Member has active session.','Synthetic session.','End the session; repeat the request.','First request ends it; repeated request reports no active session.'],
    ['API Testing','GPS session ownership and batch validation','Member','Authenticated Member and active session.','Valid/foreign session IDs.','Post a point batch as owner, then alter sessionId to another Member.','Owner batch is accepted; foreign session is not found or forbidden.'],
    ['API Testing','Conflicting GPS sequence rejection','Field-based Member','Session has a persisted GPS sequence number.','Different event ID reusing a persisted sequence.','Send a new event ID with an existing session sequence number.','API rejects the conflict and does not acknowledge an unpersisted point.'],
    ['API Testing','Live authenticated Field Activity API suite','Admin, Manager, Member','Local API and synthetic `.test` accounts.','26 authenticated assertions.','Run `node docs/testing/run-field-activity-api-checks.cjs`.','Session, attendance, visit, GPS, duplicate and route-scope assertions pass.'],
    ['API Testing','Admin overview permission','Admin, Manager, Member','Authenticated tokens for all three roles.','Local synthetic accounts.','GET /field-activity/admin/overview with each role.','Admin succeeds; Manager and Member receive 403.'],
    ['Calculation Testing','Admin overview totals cross-check against MySQL','Admin','Local API and verified grid_v2 synthetic fixtures.','Field Member count, visits, unplanned stops and GPS route distance.','Run the authenticated Field Activity API checker and compare overview KPIs to independent Prisma queries.','Member, visit, stop and recorded-path totals match persisted MySQL rows.'],
    ['Permission Testing','Manager direct-report route scope','Manager','Direct and non-direct Member sessions exist.','Two teams.','Read direct report route; replace ID with another team route.','Direct report is visible; cross-team route returns 404.'],
    ['Calculation Testing','Recorded path distance and no-road claim','Admin','Two or more saved GPS samples.','Known coordinate sequence.','Compare returned point-to-point distance to Haversine reference.','Distance matches the recorded sample path and UI labels it not road mileage.'],
    ['Functional Testing','No-signal status threshold','Admin','Active session with last point older and newer than 15 minutes.','Server received timestamps.','Compare overview status before and after 15-minute limit.','Alert uses the confirmed 15-minute rule and stale data is labeled.'],
    ['Calculation Testing','Unplanned-stop calculation unit coverage','Backend','Unit test suite available.','10-minute stationary cluster, 200 m customer exclusion, >15-minute GPS gap.','Run backend Jest; inspect `geo.spec.ts` cases.','10+ minute stationary cluster is detected; nearby customer and long-gap clusters are excluded.','Pass','`geo.spec.ts`: stop threshold, 200 m customer exclusion and long GPS gap cases passed.','Medium','','Calculation is verified at unit level; end-to-end persistence and Admin display remain Pending.'],
    ['API Testing','Unplanned-stop persistence and Admin visibility','Admin, Field-based Member','API available; active session and synthetic GPS points.','Stationary GPS points spanning at least 10 minutes.','Upload a route batch that contains a stationary cluster; inspect FieldStop and Admin overview.','Server persists one stop and exposes it only in authorized field activity views.'],
    ['API Testing','Admin daily report XLSX and PDF authorization','Admin, Manager, Member','Local API and authenticated accounts.','Selected IST date and optional office filter.','Download `/field-activity/admin/report.xlsx` and `.pdf` as Admin; repeat as Manager and Member.','Admin downloads valid XLSX/PDF based on the selected overview scope; Manager and Member receive 403.'],
    ['Functional Testing','Visit media upload, listing and authorized download','Member, Manager, Admin','Saved visit and authenticated API; local uploads enabled.','Synthetic JPEG and supported audio; invalid MIME/signature; >20 MB file.','Upload valid image/audio; list and download as owner; attempt foreign access and invalid uploads.','Supported signatures and size are enforced; files stay under private local storage; only authorized visit scopes can list/download.'],
    ['Database Testing','Audit and field session persistence','Admin, Field-based Member','Local MySQL available.','Start/end events.','Start and end day; compare FieldSession and AuditEvent rows.','Session timestamps/status and audit events persist in grid_v2.'],
    ['Integration Testing','Today active session integration','Admin, Manager, Member','Saved caller session.','Personal Today response.','Load /today for each role and compare session status.','Only the authenticated person’s working-session status appears.'],
    ['Integration Testing','Dashboard field metrics integration','Admin, Manager, Member','Dashboard permissions and saved field data.','Attendance/visit/session rows.','Compare Dashboard summary with saved records for each role.','Only documented field metrics are included and each role keeps existing scope.'],
    ['UI Testing','Loading, empty and error states','Admin','API available, empty data, controlled API error.','Zero field Members / HTTP 500.','Load each state; retry after error.','Clear loading/empty/error states appear without fabricated data.'],
    ['Regression Testing','Backend unit suite','All roles','Node/npm dependencies available.','Jest suite.','Run backend Jest suite.','All current backend tests pass.','Pass','13 suites / 56 tests passed on 2026-12-11.'],
  ],
  ATTENDANCE: [
    ['UI Testing','Office check-in/out controls','Field-based Member','Synthetic Member assigned to active office.','Saved office coordinates.','Check in, inspect state, check out.','Saved timestamps and office/status display accurately.'],
    ['Functional Testing','Inside office-radius check-in','Member','Active office with coordinates.','Point inside 200 m.','Submit check-in from an inside point.','Attendance is saved for the Member’s current IST date.'],
    ['API Testing','Live attendance and office-radius API cases','Member','Local API and synthetic office/member.','Outside/inside 200 m; check-in/out.','Run `node docs/testing/run-field-activity-api-checks.cjs`.','Office radius, check-in/out idempotency and personal history assertions pass.'],
    ['Functional Testing','Outside office-radius check-in rejected','Member','Active office has saved coordinates.','Point beyond 200 m.','Submit distant coordinate.','API returns validation error and creates no attendance mutation.'],
    ['Functional Testing','Office check-out outside radius','Member','Member has checked in.','Point outside office radius.','Submit check-out.','Check-out is saved; no radius restriction applies.'],
    ['Calculation Testing','Late reporting time plus grace','Admin, Member','Member ReportingSchedule has reportDue and graceMinutes.','Check-ins just before and after boundary.','Compare exact-time records with saved schedule.','Late status starts after reportDue + configured grace only.'],
    ['Functional Testing','Default grace period','Admin','No explicit Member grace configured.','30-minute prototype default.','Create attendance around expected boundary.','Applied default is 30 minutes and is visible/editable in Admin settings.'],
    ['API Testing','Attendance ownership','Member','Two Members have attendance records.','Change userId query/body.','Attempt to read or mutate another Member row.','API ignores caller overrides and returns only own attendance.'],
    ['Database Testing','IST work-date boundaries','Member','Local MySQL and a controlled clock/fixture.','23:59 / 00:00 Asia/Kolkata.','Check in around UTC 18:30 boundary; inspect workDate.','Exactly one row per Member per IST date is stored.','Pass','Unit tests validate IST midnight conversion.'],
    ['Functional Testing','Duplicate check-in and checkout','Member','One row exists for the current IST date.','Repeated same actions.','Repeat check-in and check-out requests.','No duplicate daily row; original timestamps remain intact.'],
    ['Functional Testing','Missing office assignment and coordinates','Member','Member has no office, then office without coordinates.','No location configuration.','Attempt office check-in.','Request is rejected with clear configuration message and no attendance write.'],
    ['Permission Testing','Admin office configuration authorization','Admin, Manager, Member','Tokens for each role.','GET/POST/PATCH /admin/offices.','Call office endpoints with each role.','Admin succeeds; other roles are forbidden.'],
    ['Functional Testing','Office create/edit and assigned Member','Admin','Admin office page available.','Synthetic name/coordinates/radius.','Create and edit an office; assign Member through Users page.','Office and Member assignment persist in MySQL.'],
    ['Functional Testing','Reporting Timings edit','Admin','Active synthetic Member.','Report due, start/end, grace, timezone.','Save and reload reporting schedule.','Saved timing values reload and late check-in uses saved values.'],
    ['Regression Testing','Attendance API and unit regression','Admin, Manager, Member','Backend server and automated tests.','Synthetic attendance records.','Run relevant unit and authenticated API cases.','No scope leakage; existing Today response remains personal.'],
  ],
  SITE_VISITS: [
    ['Functional Testing','Planned visit for each lead type','Field-based Member','Member can access one Industrial, Retail, and TEaaS lead.','One lead of each type.','Create planned visits and retrieve them.','All three lead types share the common Lead relation and are scoped to caller.'],
    ['Functional Testing','Planned visit foreign lead denied','Member, Manager','Lead is soft-deleted or outside caller scope.','Tampered leadId.','Create planned visit with unauthorized ID.','No record is created; foreign lead is hidden.'],
    ['Functional Testing','Start site check-in within 200 m','Field-based Member','Active session; accessible lead has site coordinates.','GPS point within 200 m.','Create planned visit and start site check-in.','Visit stores session, lead, Member, coordinates, accuracy and arrival time.'],
    ['API Testing','Live planned/site visit API cases','Field-based Member','Local API and synthetic Industrial lead.','Planned visit, site check-in/out.','Run `node docs/testing/run-field-activity-api-checks.cjs`.','Creation, within-radius check-in, duplicate request, foreign checkout and follow-up cases pass.'],
    ['Functional Testing','Outside-radius reason required','Field-based Member','Active session and lead pin.','Coordinate farther than 200 m.','Check in without reason then with reason.','First request is rejected; second is saved as off-site.'],
    ['Functional Testing','Check-out can occur away from site','Field-based Member','Open site visit.','Checkout location outside radius.','Check out from a different coordinate.','Checkout succeeds without radius/reason rule.'],
    ['Functional Testing','Duplicate open visit check-in','Field-based Member','One open visit for the caller.','Same lead/session request repeated.','Repeat check-in; attempt second lead before checkout.','Same visit returns idempotently; second open visit is rejected.'],
    ['Functional Testing','Outcome, next step and follow-up','Field-based Member','Open visit and accessible lead.','Outcome enum; nextStep; optional due date.','Check out with required outcome/next step and optional follow-up.','Visit closes, lead activity persists, optional LeadFollowUp is created once.'],
    ['Functional Testing','Time on site from saved timestamps','Admin, Member','Completed visit has checkInAt/checkOutAt.','Controlled timestamp pair.','Compare computed duration to timestamp difference.','Seconds/minutes equal stored departure minus arrival.'],
    ['Permission Testing','Visit and lead detail access','Member, Manager, Admin','Own and foreign visits/leads.','Tampered visit ID and lead ID.','Attempt foreign check-out, route, and lead-linked visits.','Owner and authorized Manager/Admin scopes only; foreign IDs return 404.'],
    ['Integration Testing','Lead activity timeline','Field-based Member','Accessible lead and visit lifecycle.','Planned/check-in/check-out.','Inspect lead activity after each step.','Planned, check-in, and check-out timeline entries match persisted visit.'],
    ['Integration Testing','Today and Dashboard visit counts','Admin, Manager, Member','Saved visit records.','Caller-owned test visit.','Reload Today and Dashboard.','Personal Today and role-scoped Dashboard reflect only saved visits.'],
    ['Database Testing','Soft-deleted lead handling','Field-based Member','Lead becomes soft-deleted after a visit exists.','Deleted lead row.','Read visit history and lead drilldown.','Deleted lead details are excluded; visit ownership remains intact.'],
    ['Physical Device Testing','Mobile visit photograph capture and upload','Member','Expo development build and physical device; synthetic visit.','Synthetic customer-site photo.','Grant camera permission after tapping Add photo; capture and upload; inspect visit attachments.','Photo attaches to the authorized visit and is available through the protected media route.','Pending','','Severity: High','','Native capture/upload UI and API exist; Android/iOS device acceptance has not run.'],
    ['Physical Device Testing','Mobile voice note recording, upload and playback','Member','Expo development build and physical device; synthetic visit.','Short synthetic voice note.','Grant microphone permission after tapping Record; record, upload and play the note.','Audio is associated with the visit and plays only through the authorized download path.','Pending','','Severity: High','','Native recorder/playback UI and API exist; Android/iOS device acceptance has not run.'],
    ['Calculation Testing','Customer radius boundary','Member','Coordinates and Haversine calculation available.','199.9 m, 200 m, 200.1 m.','Test just inside, boundary and just outside.','Boundary behavior matches agreed inclusive/exclusive rule.'],
    ['Regression Testing','Site visit lifecycle unit/API tests','Member','Backend API server and automated tests.','Synthetic visit rows.','Run backend Jest and authenticated script.','Lifecycle tests pass; failed/pending live cases are not marked Pass.'],
  ],
  MOBILE_GPS: [
    ['Functional Testing','Foreground location permission denial','Member','Physical development build installed.','Deny permission.','Tap Start my day and deny foreground request.','No session tracking starts; clear permission explanation is shown.'],
    ['Functional Testing','Background permission denial','Member','Foreground permission granted.','Deny background permission.','Tap Start my day.','Tracking does not claim active and no server session remains active.'],
    ['Physical Device Testing','Android foreground service and locked-screen tracking','Member','Android development build and physical budget phone.','Outdoor 30-minute route.','Start day, lock screen, pocket device, switch apps.','Ongoing notification appears; actual points arrive with gaps under 15 minutes.'],
    ['Physical Device Testing','iOS background location lifecycle','Member','iOS development build and physical iPhone.','Outdoor route.','Grant Always/Precise permission; start, lock, switch apps.','Background samples continue per OS policy and stop at End my day.'],
    ['Offline Testing','SQLite persistence and app restart','Member','Active session and airplane mode.','Offline captured locations.','Disconnect network; capture; force-close/reopen app.','Device timestamps and unsynced event IDs remain in SQLite.'],
    ['Offline Testing','Reconnect and acknowledged batch sync','Member','Pending SQLite records and server reachable.','Batch up to 250 events.','Reconnect; observe sync; compare server rows and queue.','Only acknowledged IDs are marked synchronized; failures remain pending.'],
    ['API Testing','Live GPS batch idempotency and route authorization','Member, Manager, Admin','Local API and synthetic active session.','Two out-of-order samples, replay, role route reads.','Run `node docs/testing/run-field-activity-api-checks.cjs`.','Two GPS rows insert once; replay inserts zero; owner/Manager/Admin scopes pass.'],
    ['Offline Testing','Duplicate/retry and partial failure','Member','Synthetic pending batch.','Repeat one event and include a failed batch.','Replay IDs, simulate auth expiry or partial failure.','No DB duplicates; failures remain queued and retry after valid auth.'],
    ['Calculation Testing','Device timestamp ordering','Member, Admin','At least two GPS samples delivered out of order.','Earlier/later timestamp and sequence.','Send batch in reverse order; inspect route.','Persisted route sorts by capturedAt; no route is fabricated across gaps.'],
    ['Functional Testing','End session and logout stop','Member','Active native tracking task.','End my day; sign out.','Confirm task stopped and no later local points are added.','Tracking stops both ways; queued events remain safely associated with session.'],
    ['Functional Testing','Restart reconciliation','Member','Server session active; app terminated/restarted.','Existing session token and permissions.','Relaunch the app and inspect session/tracker status.','App restores only its authenticated active session and shows errors if permission/task is unavailable.'],
    ['Offline Testing','Network state and expired access token','Member','Expired access token and queued points.','Refresh token valid/expired.','Attempt sync after API returns 401.','Valid refresh rotates credentials; expired session leaves queue untouched and requests sign-in.'],
    ['Physical Device Testing','Battery and vendor OS restrictions','Member','Budget Android device.','Battery saver/background restriction states.','Repeat run with settings recorded; inspect battery and gaps.','Observed restrictions are documented; no claim of device support without evidence.'],
    ['Regression Testing','Mobile TypeScript validation','Mobile','Node dependencies installed.','Expo SDK 52 TypeScript project.','Run mobile typecheck.','TypeScript check passes; device behavior remains Pending.','Pass','Mobile TypeScript check passed on 2026-12-11; physical GPS not verified.'],
    ['Regression Testing','Expo location/camera/audio config','Mobile','Expo dependencies installed.','Configured Expo SDK 52 plugins.','Run `npm.cmd exec --workspace mobile -- expo config --type public --json`; inspect location, camera and audio plugins.','Expo config resolves with all three permission-related plugins present.','Pass','Expo public config parsed successfully with expo-location, expo-camera and expo-audio plugins.'],
    ['Functional Testing','Sampling cadence configuration','Admin/Developer','Development build and configured env.','EXPO_PUBLIC_GPS_INTERVAL_MS.','Set a controlled interval and verify observed timestamps.','Cadence remains configurable and does not exceed the 15-minute contract maximum.'],
    ['Permission Testing','No off-duty location capture','Member','No active session or after logout/end.','App backgrounded.','Observe SQLite count before/after off-duty delay.','No new location event is recorded outside authorized session.'],
  ],
};

function quote(value) { const text = String(value ?? ''); return /[",\r\n]/.test(text) ? `"${text.replace(/"/g,'""')}"` : text; }
function buildCases(name, definitions) {
  return definitions.map((row, index) => ({ id: `${name}-${String(index + 1).padStart(3,'0')}`, module: name.replaceAll('_',' '), category: row[0], feature: row[1], role: row[2], preconditions: row[3], data: row[4], steps: row[5], expected: row[6], status: row[7] ?? 'Pending', actual: row[8] ?? '', severity: row[9] ?? 'High', bug: row[10] ?? '', remarks: row[11] ?? (row[7] === 'Pass' ? 'Automated/unit evidence passed; this does not imply manual UI or device acceptance.' : 'Not executed. Keep Pending until performed.') }));
}

async function createWorkbook(name, cases) {
  const workbook = new ExcelJS.Workbook(); workbook.creator = 'Grid V2 local verification'; workbook.title = `${name.replaceAll('_',' ')} testing`; workbook.calcProperties.fullCalcOnLoad = true; workbook.calcProperties.forceFullCalc = true;
  const summary = workbook.addWorksheet('Testing Summary');
  summary.mergeCells('A1:M1'); summary.getCell('A1').value = `Grid V2 · Phase 1 · ${name.replaceAll('_',' ')}`; summary.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } }; summary.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF233B50' } };
  summary.getCell('A3').value = 'Status'; summary.getCell('B3').value = 'Count';
  ['Pending','Pass','Fail','Blocked'].forEach((status,index) => { const row=4+index; summary.getCell(`A${row}`).value=status; summary.getCell(`B${row}`).value={formula:`COUNTIF(J14:J${13+cases.length},A${row})`,result:cases.filter(item=>item.status===status).length}; });
  summary.getCell('D3').value='Total test cases'; summary.getCell('E3').value={formula:`COUNTA(A14:A${13+cases.length})`,result:cases.length};
  summary.mergeCells('A9:M9'); summary.getCell('A9').value='Only executed checks are Pass. Browser, manual and physical-device cases remain Pending until executed.';
  const statusColors={Pending:'FFFFF2CC',Pass:'FFE2F0D9',Fail:'FFFCE4D6',Blocked:'FFD9EAF7'};
  function table(ws, list, headerRow) {
    columns.forEach((value,index)=>{ws.getCell(headerRow,index+1).value=value;});
    const hdr=ws.getRow(headerRow); hdr.height=34; hdr.eachCell(cell=>{cell.font={bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF233B50'}};cell.alignment={wrapText:true,vertical:'middle'};});
    list.forEach((item,index)=>{
      const row=headerRow+index+1; const values=[item.id,item.module,item.feature,item.role,item.preconditions,item.data,item.steps,item.expected,item.actual,item.status,item.severity,item.bug,item.remarks];
      values.forEach((value,col)=>{const cell=ws.getCell(row,col+1);cell.value=value;cell.alignment={wrapText:true,vertical:'top'};});
      ws.getRow(row).height=52; ws.getCell(row,10).fill={type:'pattern',pattern:'solid',fgColor:{argb:statusColors[item.status]??'FFFFFFFF'}};
    });
    const last=Math.max(headerRow+1,headerRow+list.length); ws.autoFilter={from:{row:headerRow,column:1},to:{row:last,column:13}};
    ws.dataValidations.add(`J${headerRow+1}:J${last}`,{type:'list',allowBlank:false,formulae:['"Pending,Pass,Fail,Blocked"']});
    ws.addConditionalFormatting({ref:`J${headerRow+1}:J${last}`,rules:[{type:'containsText',operator:'containsText',text:'Fail',style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFFCE4D6'}}}}]});
    [18,22,34,24,38,32,52,52,42,14,14,48,50].forEach((width,index)=>ws.getColumn(index+1).width=width);
    ws.views=[{state:'frozen',ySplit:headerRow,topLeftCell:`A${headerRow+1}`}];
  }
  table(summary,cases,13);
  for (const category of categories) { const ws=workbook.addWorksheet(category); ws.mergeCells('A1:M1'); ws.getCell('A1').value=`${name.replaceAll('_',' ')} · ${category}`; ws.getCell('A1').font={bold:true,size:14}; table(ws,cases.filter(item=>item.category===category),4); }
  const bug=workbook.addWorksheet('Bug Tracker'); const defects=cases.filter(item=>item.status==='Fail'||item.status==='Blocked'||item.bug); table(bug,defects.length?defects:[{id:`${name}-BUG-000`,module:name,category:'Bug Tracker',feature:'No executed confirmed defects',role:'All roles',preconditions:'Review executed evidence.',data:'Automated/unit checks only so far.',steps:'Record a reproducible product defect after execution.',expected:'Confirmed defect is linked to a failing case.',actual:'No failing field activity case has been confirmed; live run is incomplete.',status:'Pending',severity:'—',bug:'',remarks:'Do not treat unimplemented feature scope or unavailable hardware as a product defect.'}],4);
  const base=name.toUpperCase(); await workbook.xlsx.writeFile(path.join(out,`${base}_TESTING.xlsx`));
  fs.writeFileSync(path.join(out,`${base}_TESTING.csv`),[columns.map(quote).join(','),...cases.map(item=>[item.id,item.module,item.feature,item.role,item.preconditions,item.data,item.steps,item.expected,item.actual,item.status,item.severity,item.bug,item.remarks].map(quote).join(','))].join('\r\n'),'utf8');
  const guide=['# '+name.replaceAll('_',' ')+' manual testing guide','','- Web: `http://localhost:3000/field-activity` (Admin monitor); Admin settings: `http://localhost:3000/admin/offices`; Today: `http://localhost:3000/today`.','- API: `http://127.0.0.1:5000/api/v1`; health: `http://127.0.0.1:5000/api/v1/health`.','- Use local development accounts only. Synthetic Manager/Member account details are in ignored `.tmp/dashboard-test-accounts.json`; Admin credentials come from local `backend/.env` seed settings. Never copy credentials into this workbook or use production accounts.','- Development-only fixture: run `node docs/testing/seed-dashboard-test-data.cjs` against verified local `grid_v2` before testing. The API runner mutates only the named synthetic Member attendance checkout fields to make same-day attendance repeatable.','- Keep unexecuted browser, manual, and physical-device cases Pending. Never use production data.','',...cases.map(item=>`## ${item.id} · ${item.feature}\n\n- Role: ${item.role}\n- Preconditions: ${item.preconditions}\n- Test data: ${item.data}\n- Steps: ${item.steps}\n- Expected: ${item.expected}\n- Actual: ${item.actual||'Not executed.'}\n- Status: ${item.status}\n- Developer remarks: ${item.remarks}`)].join('\n');
  fs.writeFileSync(path.join(out,`${base}_MANUAL_TESTING.md`),guide,'utf8');
}

function readEvidence(file) { try { return JSON.parse(fs.readFileSync(path.resolve(out,'..','..',file),'utf8')).results ?? []; } catch { return []; } }
const executed = [...readEvidence('.tmp/field-activity-api-evidence.json'), ...readEvidence('.tmp/field-activity-admin-evidence.json')];
function updateFromEvidence(name, cases) {
  const requiredEvidenceCounts = {
    FIELD_ACTIVITY: { 'Admin overview permission': 3, 'Admin overview totals cross-check against MySQL': 4, 'Admin daily report XLSX and PDF authorization': 6, 'Visit media upload, listing and authorized download': 4, 'Conflicting GPS sequence rejection': 1 },
    ATTENDANCE: { 'Admin office configuration authorization': 3 },
  };
  const mappings = {
    FIELD_ACTIVITY: {
      'Live authenticated Field Activity API suite': executed.filter(item => item.name !== undefined && !String(item.name).includes('overview')),
      'Manager direct-report route scope': executed.filter(item => ['Direct Manager route permitted','Other Manager route denied','Member cannot access foreign route','Admin route permitted'].includes(item.name)),
      'Admin overview permission': executed.filter(item => ['Admin organization overview','Manager denied Admin organization overview','Member denied Admin organization overview'].includes(item.name)),
      'Admin overview totals cross-check against MySQL': executed.filter(item => ['Admin field Member total matches MySQL','Admin visit total matches MySQL','Admin unplanned-stop total matches MySQL','Admin recorded path KPI matches saved GPS rows'].includes(item.name)),
      'Admin daily report XLSX and PDF authorization': executed.filter(item => ['Admin XLSX report signature','Manager denied XLSX report','Member denied XLSX report','Admin PDF report signature','Manager denied PDF report','Member denied PDF report'].includes(item.name)),
      'Visit media upload, listing and authorized download': executed.filter(item => ['Visit media valid upload','Visit media attachment listed','Visit media authorized download','Foreign Member media download denied'].includes(item.name)),
      'Conflicting GPS sequence rejection': executed.filter(item => item.name === 'GPS conflicting sequence is rejected'),
    },
    ATTENDANCE: {
      'Inside office-radius check-in': executed.filter(item => item.name === 'Office check-in'),
      'Outside office-radius check-in rejected': executed.filter(item => item.name === 'Office radius rejects outside point'),
      'Office check-out outside radius': executed.filter(item => item.name === 'Office check-out'),
      'Duplicate check-in and checkout': executed.filter(item => item.name === 'Repeated office checkout'),
      'Attendance history personal and date-filtered': executed.filter(item => item.name === 'Attendance history personal and date-filtered'),
      'Live attendance and office-radius API cases': executed.filter(item => ['Office radius rejects outside point','Office check-in','Office check-out','Repeated office checkout','Attendance history personal and date-filtered'].includes(item.name)),
      'Admin office configuration authorization': executed.filter(item => ['Admin office configuration list','Manager denied office configuration','Member denied office configuration'].includes(item.name)),
    },
    SITE_VISITS: {
      'Start site check-in within 200 m': executed.filter(item => item.name === 'Customer site check-in in 200 m'),
      'Duplicate open visit check-in': executed.filter(item => item.name === 'Repeated site check-in'),
      'Visit and lead detail access': executed.filter(item => item.name === 'Foreign Member checkout denied'),
      'Outcome, next step and follow-up': executed.filter(item => item.name === 'Site checkout creates activity/follow-up'),
      'Live planned/site visit API cases': executed.filter(item => ['Planned visit creation','Customer site check-in in 200 m','Repeated site check-in','Foreign Member checkout denied','Site checkout creates activity/follow-up','Repeated site checkout'].includes(item.name)),
    },
    MOBILE_GPS: {
      'Live GPS batch idempotency and route authorization': executed.filter(item => ['GPS batch ingestion with out-of-order delivery','GPS batch acknowledges two inserts','GPS conflicting sequence is rejected','GPS duplicate batch','Member cannot access foreign route','Other Manager route denied','Direct Manager route permitted','Admin route permitted','Route reads persisted points and labels distance'].includes(item.name)),
    },
  };
  for (const item of cases) {
    const rows = mappings[name]?.[item.feature];
    if (!rows?.length || rows.length < (requiredEvidenceCounts[name]?.[item.feature] ?? 1)) continue;
    item.status = rows.every(row => row.status === 'Pass') ? 'Pass' : rows.some(row => row.status === 'Fail') ? 'Fail' : 'Pending';
    item.actual = rows.map(row => `${row.name}: ${row.detail}`).join('\n');
    item.remarks = `Executed against the local synthetic API evidence; ${rows.length} assertions mapped.`;
    if (item.status === 'Fail') item.bug = 'An executed API assertion failed; inspect the attached evidence and fix before acceptance.';
  }
}
(async()=>{
  for(const [name,definitions] of Object.entries(suites)) { const cases=buildCases(name,definitions); updateFromEvidence(name,cases); await createWorkbook(name,cases); }
  console.log(JSON.stringify(Object.fromEntries(Object.entries(suites).map(([name,defs])=>[name,{cases:defs.length,workbook:`docs/testing/${name.toUpperCase()}_TESTING.xlsx`,csv:`docs/testing/${name.toUpperCase()}_TESTING.csv`,guide:`docs/testing/${name.toUpperCase()}_MANUAL_TESTING.md`}])),null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
