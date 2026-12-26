/** Isolated native Edge route/auth/lease contract, with mocked RPCs and engine.
 * The engine and validator have their own real-input regression suites. No network.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const require=createRequire(new URL('../../apps/web/package.json',import.meta.url));
const ts=require('typescript');
const shared=process.env.CP_SHARED_DB_TEST==='1';
const folder=shared?'logic-scheduler-proxy':'scheduler-proxy';
const source=readFileSync(new URL('../../supabase/functions/'+folder+'/index.ts',import.meta.url),'utf8')
 .replace("import {createClient} from 'npm:@supabase/supabase-js@2.121.0';","const createClient=globalThis.__cpMockClient;")
 .replace("import {preview} from './logic-engine.ts';","const preview=globalThis.__cpMockPreview;")
 .replace("import {assertRequest,validate} from './logic-validation.ts';","const {assertRequest,validate}=globalThis.__cpMockValidator;");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.ok(!compiled.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error));
const o=randomUUID(),v=randomUUID(),j=randomUUID(),lease=randomUUID(),automationOrg=randomUUID(),automationJob=randomUUID(),automationJob2=randomUUID();
const cronSecret='fixture-automation-cron-secret-0123456789';
const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service-role-only-edge'};
let handler;const tasks=[],calls=[],solves=[],validations=[];let checks=0;
let privilegedProbeError=false;
let storedReq=null,createError=null,storeError=null,leaseAvailable=true,solverStatus='feasible',solverThrow=false,validationThrow=false,validationResult=[],dbProbeError=false,staleAtCompletion=false;
const fresh=()=>({id:j,draftId:v,revision:0,status:'queued',progress:0,retryAt:null});
let stored=fresh();
const pass=name=>{checks++;console.log('PASS',name)};
globalThis.Deno={env:{get:k=>env[k]},serve:f=>{handler=f}};
globalThis.EdgeRuntime={waitUntil:p=>tasks.push(p)};
globalThis.__cpMockPreview=(request,options)=>{
 solves.push({request,options});
 assert.ok(Number.isFinite(options.deadlineMs));
 assert.ok(options.deadlineMs>performance.now()&&options.deadlineMs<=performance.now()+1000);
 if(solverThrow)throw Error('fixture engine failure');
 return {status:solverStatus,revision:request.revision,entries:request.existing,conflicts:[],unmet:[],elapsedSeconds:0.05};
};
globalThis.__cpMockValidator={
 assertRequest:request=>{
  if(!Array.isArray(request.existing)||!Array.isArray(request.teachers)||request.invalid===true)throw Error('invalid fixture input');
 },
 validate:(request,entries)=>{
  validations.push({request,entries});
  if(validationThrow)throw Error('safe operation cap');
  return validationResult;
 }
};
globalThis.__cpMockClient=(_url,key,opts)=>{
 const admin=key===env.SUPABASE_SERVICE_ROLE_KEY;
 const auth=opts?.global?.headers?.Authorization;
 return {auth:{getUser:async jwt=>({data:{user:['editor-fixture','outsider-fixture'].includes(jwt)?{id:jwt}:null},error:null})},
  rpc:async(name,args)=>{
   if(shared&&name.startsWith('cp_scheduler_'))throw Error('Cohost gateway touched Main job RPC '+name);
   if(shared&&name==='cp_automation_tick')throw Error('Cohost gateway touched Main automation');
   if(shared&&name.startsWith('cp_logic_scheduler_'))name=name.replace('cp_logic_scheduler_','cp_scheduler_');
   calls.push({admin,name,args});
   switch(name){
    case 'cp_editor':return {data:auth==='Bearer editor-fixture'&&args.o===o};
    case 'cp_scheduler_create':
     assert.ok(!admin);
     if(createError)return {error:{message:createError}};
     storedReq=args.payload;return {data:stored};
    case 'cp_scheduler_claim':
     assert.ok(admin);
     if(!leaseAvailable||!['queued','running'].includes(stored.status))return {data:null};
     if(args.jid===automationJob)assert.equal(args.o,automationOrg);
     else {assert.equal(args.jid,j);assert.equal(args.o,o);}
     leaseAvailable=false;
     stored={...stored,status:'running',retryAt:new Date(Date.now()+300000).toISOString()};
     return {data:{id:args.jid,draftId:v,lease,request:storedReq,attempt:1,revision:0}};
    case 'cp_v8_weekly_tick':
     assert.ok(admin);assert.equal(shared,true);assert.deepEqual(args,{which_engine:'logic'});
     return {data:[{organizationId:automationOrg,id:automationJob}]};
    case 'cp_automation_tick':
     assert.ok(admin);assert.equal(args,undefined);
     return {data:[{organizationId:automationOrg,id:automationJob},{organizationId:automationOrg,id:automationJob2}]};
    case 'cp_scheduler_worker_update':
     assert.ok(admin);assert.equal(args.lease,lease);
     if(storeError&&args.phase!=='error')return {error:{message:'result failure'}};
     if(staleAtCompletion){stored={...stored,status:'cancelled',error:'Draft changed'};return {data:false}}
     if(stored.status==='cancelled')return {data:false};
     stored={...stored,status:args.phase,result:args.payload,error:args.failure,progress:100,retryAt:null};
     return {data:true};
    case 'cp_scheduler_cancel_lease':assert.ok(admin);assert.equal(args.jid,'00000000-0000-0000-0000-000000000000');return privilegedProbeError?{error:{message:'service role unavailable'}}:{data:null};
    case 'cp_scheduler_status':assert.ok(!admin);return {data:args.jid===j?stored:null};
    case 'cp_scheduler_list':assert.ok(!admin);return dbProbeError?{error:{message:'unavailable'}}:{data:[{...stored,result:undefined}]};
    case 'cp_scheduler_cancel':assert.ok(!admin);if(args.jid!==j)return {data:null};stored={...stored,status:'cancelled',retryAt:null};return {data:stored};
    default:throw Error('Unexpected fixture RPC '+name);
   }
  }};
};
globalThis.fetch=async()=>{throw Error('Native scheduler must not make an external fetch')};
await import('data:text/javascript;base64,'+Buffer.from(compiled.outputText).toString('base64'));
async function send(action,payload,extra={},jwt='editor-fixture'){
 const headers={'Content-Type':'application/json',...(jwt?{Authorization:'Bearer '+jwt}:{}),...extra.headers};
 const r=await handler(new Request('https://fixture-edge.invalid',{method:'POST',headers,
  body:JSON.stringify({organizationId:o,action,payload,...extra.body})}));
 return {status:r.status,body:await r.json()};
}
async function drain(){await Promise.all(tasks.splice(0));}
const reset=()=>{stored=fresh();leaseAvailable=true;solverStatus='feasible';solverThrow=false;validationThrow=false;createError=null;storeError=null;staleAtCompletion=false};
const p={draftId:v,revision:0,weekStart:'2026-12-28',
 teachers:[{id:randomUUID(),name:'Private teacher name',code:'private code',email:'private@example.invalid',mobile:'000-000',aliases:['secret alias'],subjectIds:[]}],
 existing:[{id:randomUUID(),title:'Private existing title'}],
 blockedEvents:[{id:randomUUID(),title:'Private event title'}],extraConcern:'Never forwarded'};
assert.equal((await send('generate',p,{},null)).status,401);pass('missing browser JWT denied');
assert.equal((await send('generate',p,{},'outsider-fixture')).status,403);pass('non-editor denied before job access');
assert.equal((await send('workerUpdate',undefined,{body:{jobId:j,lease,status:'running'},headers:{'X-Scheduler-Token':'old-worker-token'}},null)).status,403);pass('old external callbacks are disabled');
assert.equal((await send('generate',{...p,draftId:undefined})).status,400);
assert.equal((await send('generate',{...p,existing:'malformed'})).status,400);
assert.equal((await send('generate',{...p,teachers:undefined})).status,400);pass('invalid generation inputs rejected before persistence');
assert.equal((await send('generate',{...p,extraConcern:'x'.repeat(1_010_000)})).status,413);
assert.equal((await send('generate',p,{headers:{'Content-Length':'1010000'}})).status,413);
pass('oversize request rejected with and without trustworthy content length');
const started=await send('generate',p);assert.equal(started.status,202);assert.equal(started.body.id,j);
await drain();
assert.equal(calls.find(x=>x.name==='cp_scheduler_create').args.v,v);
assert.equal(storedReq.existing[0].title,'Private existing title');
assert.ok(!JSON.stringify(storedReq).includes('private@example.invalid'));
assert.ok(!JSON.stringify(storedReq).includes('secret alias'));
assert.equal(solves[0].request.existing[0].title,'Private existing title');
assert.equal(solves[0].request.blockedEvents[0].title,'Private event title');
assert.equal(solves[0].request.teachers[0].name,'Private teacher name');
assert.ok(!JSON.stringify(solves[0].request).includes('private@example.invalid'));
assert.ok(!JSON.stringify(solves[0].request).includes('secret alias'));
assert.equal(stored.status,'feasible');
assert.equal(stored.result.revision,0);assert.equal(stored.result.scopeBranchId,null);
assert.equal(calls.find(x=>x.name==='cp_scheduler_worker_update').args.pct,100);
pass('native solver receives scoped durable lease and writes one terminal result');
const status=await send('status',undefined,{body:{jobId:j}});assert.equal(status.body.status,'feasible');
assert.equal((await send('status',undefined,{body:{jobId:randomUUID()}})).status,404);
assert.equal((await send('list',{draftId:v})).body.length,1);pass('stored result and list available to same editor');
const vr=await send('validate',{...p,draftId:undefined});assert.deepEqual(vr.body,{conflicts:[]});
assert.equal(validations.at(-1).request.existing[0].title,'Private existing title');
validationResult=[{code:'teacher_overlap',severity:'critical',message:'overlap',sessionIds:[p.existing[0].id]}];
assert.deepEqual((await send('validate',p)).body,{conflicts:validationResult});
validationThrow=true;assert.equal((await send('validate',p)).status,422);
pass('read-only validation returns conflicts and fails closed on operation limits');
reset();
createError='Draft changed or not editable';
assert.deepEqual(await send('generate',p),{status:409,body:{error:createError}});
assert.equal(solves.length,1);pass('optimistic revision rejection precedes any solve');
reset();staleAtCompletion=true;
await send('generate',p);await drain();
assert.equal(stored.status,'cancelled');assert.equal(stored.result,undefined);pass('revision change wins at terminal RPC');
reset();
const queued=await send('generate',p);assert.equal(queued.status,202);
const cancelled=await send('cancel',undefined,{body:{jobId:j}});assert.equal(cancelled.body.status,'cancelled');
await drain();assert.equal(stored.status,'cancelled');pass('durable cancel prevents late terminal result');
reset();leaseAvailable=false;
const before=solves.length;
await send('generate',p);await drain();assert.equal(solves.length,before);
leaseAvailable=true;
await send('status',undefined,{body:{jobId:j}});await drain();assert.equal(solves.length,before+1);
pass('lease guards duplicate work; resumed poll can retry an abandoned claim');
reset();solverStatus='timeout';
await send('generate',p);await drain();assert.equal(stored.status,'timeout');pass('bounded generation preserves honest timeout status');
reset();solverThrow=true;
await send('generate',p);await drain();assert.equal(stored.status,'error');assert.match(stored.error,/safe limits/);
reset();storeError=true;
await send('generate',p);await drain();assert.equal(stored.status,'error');assert.match(stored.error,/could not store/);
pass('invalid or failed native result receives actionable durable error');
reset();
assert.equal((await send('health',{}, {},null)).status,401);
assert.equal((await send('health',{}, {},'outsider-fixture')).status,403);
let h=await send('health',{url:'https://attacker.invalid',token:'attacker'});
assert.equal(h.status,200);assert.equal(h.body.engine,'native-typescript');assert.equal(h.body.state,'ready');
assert.equal(h.body.durable,true);assert.ok(!JSON.stringify(h.body).includes('attacker'));
dbProbeError=true;assert.equal((await send('health')).body.state,'unavailable');
dbProbeError=false;privilegedProbeError=true;assert.equal((await send('health')).body.state,'unavailable');
privilegedProbeError=false;delete env.SUPABASE_SERVICE_ROLE_KEY;
assert.equal((await send('health')).body.state,'not_ready');
assert.equal((await send('generate',p)).status,503);env.SUPABASE_SERVICE_ROLE_KEY='fixture-service-role-only-edge';
pass('native health checks configuration and scoped database without exposing secrets');
const callCount=calls.length;
assert.equal((await send('automationTick',p,{headers:{'X-Automation-Token':cronSecret}},null)).status,403);
env.SCHEDULER_AUTOMATION_CRON_SECRET=cronSecret;
assert.equal((await send('automationTick',p,{},'editor-fixture')).status,403);
assert.equal(calls.length,callCount);pass('cron action requires independent configured token');
reset();
const fakeOrg=randomUUID(),fakeJob=randomUUID();
const cron=await send('automationTick',{url:'https://attacker.invalid',draftId:fakeJob},{headers:{'X-Automation-Token':cronSecret},body:{organizationId:fakeOrg,jobId:fakeJob}},null);
if(shared){assert.equal(cron.status,403);assert.equal(calls.length,callCount);pass('cohost cron blocked even with valid Main secret; no shared automation RPC invoked');}
else {
assert.deepEqual(cron,{status:202,body:{dispatched:1}});await drain();
const cronClaims=calls.slice(callCount).filter(x=>x.name==='cp_scheduler_claim');
assert.equal(cronClaims.length,1);
assert.deepEqual(cronClaims[0].args,{o:automationOrg,jid:automationJob});
assert.ok(!JSON.stringify(cronClaims).includes(fakeJob)&&!JSON.stringify(cronClaims).includes(fakeOrg));
pass('cron processes one database-selected due lease per invocation, never caller payload');
}
reset();
const scopeBranchId=randomUUID(),otherBranchId=randomUUID();
const scoped={...p,mode:'fill',scopeBranchId,branches:[{id:scopeBranchId,active:true},{id:otherBranchId,active:true}],
 requirements:[{id:randomUUID(),branchId:scopeBranchId}]};
assert.equal((await send('generate',{...scoped,scopeBranchId:'not-uuid'})).status,400);
assert.equal((await send('generate',{...scoped,scopeBranchId:otherBranchId})).status,400);
assert.equal((await send('generate',{...scoped,mode:'repair'})).status,400);
assert.equal((await send('generate',scoped)).status,202);await drain();
assert.equal(stored.result.scopeBranchId,scopeBranchId);
assert.equal(solves.at(-1).request.scopeBranchId,scopeBranchId);
assert.deepEqual(solves.at(-1).request.existing,scoped.existing);
assert.equal((await send('status',undefined,{body:{jobId:j}})).body.result.scopeBranchId,scopeBranchId);
pass('branch scope requires explicit valid branch-scoped requirements and persists result label');
console.log('PASS '+checks+' native mocked Edge gateway assertions');

// Exercise actual native modules through the same Edge HTTP entry point. The
// only fake boundary here is Supabase itself; solver/validator are real code.
const compileURL=(source,fragment='')=>{
 const result=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.ok(!result.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error));
 return 'data:text/javascript;base64,'+Buffer.from(result.outputText).toString('base64')+fragment;
};
const moduleFile=name=>readFileSync(new URL('../../supabase/functions/'+folder+'/'+name,import.meta.url),'utf8');
if(shared)for(const name of ['logic-engine.ts','logic-validation.ts'])
 assert.equal(moduleFile(name),readFileSync(new URL('../../supabase/functions/scheduler-proxy/'+name,import.meta.url),'utf8'),'Native shared and standalone algorithms must stay identical');
const validatorURL=compileURL(moduleFile('logic-validation.ts'));
const engineURL=compileURL(moduleFile('logic-engine.ts').replace("'./logic-validation.ts'",JSON.stringify(validatorURL)));
globalThis.__cpMockValidator=await import(validatorURL);
globalThis.__cpMockPreview=(await import(engineURL)).preview;
await import(compileURL(source,'#real-native-modules'));
const name=id=>({id,name:id,code:id,active:true});
const real={draftId:v,weekStart:'2026-12-28',revision:0,timezone:'Asia/Kolkata',roomsRequired:false,timeLimitSeconds:8,
 branches:[{...name('ho'),open:'08:00',close:'18:00'}],
 subjects:[name('p')],teachers:[{...name('t'),subjectIds:['p'],batchIds:['b','b2'],branchIds:['ho'],weeklyOffs:[1],
 maxDailyLectures:3,maxWeeklyLectures:5,maxDailyMinutes:300,maxConsecutive:2,minBreakMinutes:5,substituteEligible:true}],
 batches:['b','b2'].map(id=>({...name(id),branchId:'ho',courseId:null,strength:20,subjectIds:['p'],operatingDays:[1,2,3],maxDailyClasses:3})),
 rooms:[],slots:[['08:00','09:20'],['09:30','10:50']].map(([startTime,endTime],i)=>({id:String(i),branchId:'ho',label:'Slot',startTime,endTime,days:[1,2,3]})),
 sessionTypes:[{...name('lecture'),code:'regular',color:'#123456',teacherRequired:true,roomRequired:false,batchRequired:true,blocksResources:true,countsWorkload:true,studentVisible:true}],
 availability:[],requirements:[{id:'q',batchIds:['b','b2'],subjectId:'p',branchId:'ho',count:3,durationMinutes:80,priority:1}],
 existing:[],travel:[]};
reset();
assert.equal((await send('generate',real)).status,202);
await drain();
assert.equal(stored.status,'feasible',JSON.stringify(stored));
assert.equal(stored.result.entries.length,3);assert.equal(stored.result.unmet.length,0);
assert.equal(stored.result.entries.every(e=>e.batchIds.length===2),true);
const realValidated=await send('validate',{...real,existing:stored.result.entries});
assert.deepEqual(realValidated,{status:200,body:{conflicts:[]}});
const invalid=[...stored.result.entries,{...stored.result.entries[0],id:'duplicate-session'}];
const conflictResponse=await send('validate',{...real,existing:invalid});
assert.equal(conflictResponse.status,200);
assert.ok(conflictResponse.body.conflicts.some(c=>c.severity==='critical'));
pass('real native solver and validator operate end-to-end through the Edge entry');
if(shared){
 reset();storedReq=real;
 const before=calls.length;delete env.SCHEDULER_AUTOMATION_CRON_SECRET;
 assert.equal((await send('v8AutomationTick',real,{headers:{'X-Automation-Token':cronSecret}},null)).status,403);
 env.SCHEDULER_AUTOMATION_CRON_SECRET=cronSecret;
 assert.equal((await send('v8AutomationTick',real,{},'editor-fixture')).status,403);
 assert.equal(calls.length,before);
 const cron=await send('v8AutomationTick',{engine:'python',fake:true},{headers:{'X-Automation-Token':cronSecret},body:{organizationId:randomUUID(),jobId:randomUUID()}},null);
 assert.deepEqual(cron,{status:202,body:{dispatched:1}});await drain();
 assert.equal(stored.result.entries.length,3);
 assert.ok(calls.some(c=>c.name==='cp_v8_weekly_tick'&&c.args.which_engine==='logic'));
 assert.ok(calls.some(c=>c.name==='cp_scheduler_claim'&&c.args.jid===automationJob&&c.args.o===automationOrg));
 pass('V8 native cron requires a separate secret, derives engine and job exclusively from SQL, and invokes the real native solver');
}
console.log('PASS '+checks+' total native gateway assertions (including real solver fixture)');
