import {createClient} from 'npm:@supabase/supabase-js@2.121.0';
import {preview} from './logic-engine.ts';
import {assertRequest,validate} from './logic-validation.ts';

const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,x-client-info,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const active=(job:any)=>job?.status==='queued'||job?.status==='running';
const MAX_BYTES=1_000_000;
const RESULT_MAX_BYTES=3_800_000;
const encoder=new TextEncoder();
const byteSize=(value:unknown)=>encoder.encode(JSON.stringify(value)).byteLength;
const keys=['draftId','mode','alternativeCount','scopeBranchId','clientRequestId','repairTargetIds','weekStart','timezone','branches','teachers','batches','rooms','slots','subjects','sessionTypes','availability','requirements','existing','travel','roomsRequired','timeLimitSeconds','revision','recurringAvailability','roomAvailability','previousWeek','blockedEvents','objectiveWeights'] as const;
const pick=(obj:any,fields:string[])=>Object.fromEntries(fields.filter(k=>k in obj).map(k=>[k,obj[k]]));
const array=(value:unknown,fn:(row:any)=>any)=>{if(!Array.isArray(value)||value.some(v=>!v||typeof v!=='object'||Array.isArray(v)))throw new Error('Invalid scheduler rows');return value.map(fn)};
const baseFields=['id','name','code','active'];
const rowFields:Record<string,string[]>={
 branches:[...baseFields,'open','close'],
 subjects:baseFields,
 teachers:[...baseFields,'subjectIds','batchIds','branchIds','weeklyOffs','maxDailyLectures','maxWeeklyLectures','maxDailyMinutes','maxConsecutive','minBreakMinutes','substituteEligible'],
 batches:[...baseFields,'branchId','courseId','strength','subjectIds','operatingDays','maxDailyClasses'],
 rooms:[...baseFields,'branchId','capacity','equipment'],
 slots:['id','branchId','label','startTime','endTime','days'],
 sessionTypes:['id','name','code','color','teacherRequired','roomRequired','batchRequired','blocksResources','countsWorkload','studentVisible'],
 availability:['id','teacherId','branchId','state','start','end'],
 recurringAvailability:['id','teacherId','branchId','state','days','startTime','endTime'],
 roomAvailability:['id','roomId','state','start','end'],
 requirements:['id','batchIds','subjectId','branchId','count','durationMinutes','eligibleTeacherIds','priority'],
 existing:['id','branchId','subjectId','batchIds','teacherIds','roomIds','typeId','title','locked','status','requirementId','actualStatus','start','end'],
 previousWeek:['id','branchId','subjectId','batchIds','teacherIds','roomIds','typeId','title','locked','status','requirementId','actualStatus','start','end'],
 travel:['fromBranchId','toBranchId','minutes'],
 blockedEvents:['id','title','start','end','branchId','teacherIds','batchIds','roomIds','blocksScheduling'],
};
function cleanRequest(payload:any){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Invalid scheduler payload');
 const result:any={};
 for(const k of keys)if(k in payload){
  if(k in rowFields){
   result[k]=array(payload[k],r=>{
    const row=pick(r,rowFields[k]);
    // Keep labels and titles for useful native conflict explanations and
    // replacement previews, while discarding private contact/alias fields.
    // This payload stays in the same Supabase project; it is not sent elsewhere.
    return row;
   });
  }else result[k]=payload[k];
 }
 return result;
}
/** This optional label is persisted with the result so a reopened proposal
 * cannot accidentally be mistaken for coverage of the whole organisation.
 * All master rows and existing sessions are retained by the client. */
function assertScope(payload:any):string|null {
 const scope=payload.scopeBranchId;
 if(scope==null)return null;
 if(!uuid(scope)||payload.mode==='repair'||!Array.isArray(payload.branches)||
    !payload.branches.some((branch:any)=>branch.id===scope&&branch.active===true)||
    !Array.isArray(payload.requirements)||!payload.requirements.every((r:any)=>r.branchId===scope))
   throw Error('Invalid branch scope');
 return scope;
}
function admin(){
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!key)throw new Error('Durable storage is not configured');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
type Admin=ReturnType<typeof admin>;
function safeRPCError(message?:string){
 const known=['Draft changed or not editable','Request draft, revision or week mismatch','Invalid or oversized generation request','Two active generation jobs already exist','Automatic weekly generation is running; cancel or wait before generating manually','Forbidden'];
 return known.find(m=>message?.includes(m))??'Scheduler job store is unavailable';
}
function safeEqual(a:string,b:string){
 const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);
 if(!x.length||!y.length||x.length!==y.length)return false;
 let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
/** Native execution uses the existing durable Supabase lease, with no external
 * worker. Only a server-authenticated service-role call may write a terminal
 * result. A concurrent cancellation or revision change wins at the RPC. */
async function dispatch(a:Admin,o:string,jid:string){
 let claimed;try{claimed=await a.rpc('cp_logic_scheduler_claim',{o,jid})}catch{return false}
 const {data:lease,error}=claimed;
 if(error||!lease)return false;
 const fail=async(failure:string)=>{try{await a.rpc('cp_logic_scheduler_worker_update',{o,jid,lease:lease.lease,phase:'error',pct:100,payload:null,failure})}catch{/* A durable lease can be retried on its expiry. */}};
 try{
  if(byteSize(lease.request)>MAX_BYTES)throw Error('Request too large');
  const clean=cleanRequest(lease.request);
  assertRequest(clean);const scopeBranchId=assertScope(clean);
  // The pure engine includes final whole-schedule validation. It must stop
  // before the hosted Edge CPU budget, even if a user requested a longer solve.
  const solved=preview(clean,{deadlineMs:performance.now()+700});
  const result={...solved,scopeBranchId};
  if(!result||!['feasible','infeasible','timeout','cancelled','error'].includes(result.status)||
    result.revision!==lease.revision||!Array.isArray(result.entries)||result.entries.length>10000)
   throw Error('Invalid native scheduler result');
  if(scopeBranchId!==null){
   const retained=new Set(clean.existing.map((e:any)=>e.id));
   for(const candidate of [result,...(result.alternatives??[])]){
    if(!Array.isArray(candidate.entries)||candidate.entries.some((e:any)=>!retained.has(e.id)&&e.branchId!==scopeBranchId))
     throw Error('Generated session outside requested branch');
   }
  }
  if(byteSize(result)>RESULT_MAX_BYTES){
   await fail('Generation result is too large; narrow the scheduling scope');return true;
  }
  const saved=await a.rpc('cp_logic_scheduler_worker_update',{o,jid,lease:lease.lease,phase:result.status,pct:100,
   payload:result,failure:result.status==='error'?'Native scheduler could not complete; review inputs and retry':null});
  if(saved.error)await fail('Native scheduler could not store its result; narrow the scope and retry');
  // false is expected if cancellation/revision protection already won.
 }catch{await fail('Native scheduler rejected request or exceeded its safe limits; check master data and scope');}
 return true;
}
async function background(p:Promise<unknown>){
 const runtime=(globalThis as any).EdgeRuntime;
 // Hosted Supabase waitUntil is the background path; a local
 // development runtime without it keeps the request open until dispatch.
 if(runtime?.waitUntil)runtime.waitUntil(p);
 else await p;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 try{
  const declared=Number(req.headers.get('Content-Length')??0);
  if(declared>MAX_BYTES+4096)return reply({error:'Request too large'},413);
  // Also enforce byte limits when Content-Length is missing or false.
  if(!req.body)return reply({error:'Invalid JSON'},400);
  const reader=req.body.getReader(), decoder=new TextDecoder();
  let size=0,raw='';
  try{for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if((size+=value.byteLength)>MAX_BYTES+4096){await reader.cancel();return reply({error:'Request too large'},413);}
   raw+=decoder.decode(value,{stream:true});
  }raw+=decoder.decode()}finally{reader.releaseLock()}
  let input:any;try{input=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
  const {organizationId:o,action,payload,jobId:jid}=input??{};
  // Native V8 weekly jobs have their own isolated store. V7 automation remains
  // Main-owned. This service-only action derives tenant and jobs in SQL.
  if(action==='v8AutomationTick'){
   const secret=Deno.env.get('SCHEDULER_AUTOMATION_CRON_SECRET')??'';
   if(secret.length<32||!safeEqual(req.headers.get('X-Automation-Token')??'',secret))return reply({error:'Forbidden'},403);
   const a=admin();const {data,error}=await a.rpc('cp_v8_weekly_tick',{which_engine:'logic'});
   if(error||!Array.isArray(data))return reply({error:'V8 automatic queue unavailable'},503);
   const due=data.find(j=>uuid(j.organizationId)&&uuid(j.id));
   if(due)await background(dispatch(a,due.organizationId,due.id));
   return reply({dispatched:due?1:0},202);
  }
  // Main owns the existing shared automation queue; never lease its jobs.
  if(action==='automationTick')return reply({error:'Shared database automation is managed by the Main Edition. Native manual generation remains available.'},403);
  if(!uuid(o))return reply({error:'Invalid organization'},400);

  // Historical remote callbacks are deliberately unsupported in this edition.
  if(action==='workerUpdate')return reply({error:'Remote callbacks are disabled'},403);
  // All browser actions validate a real Supabase Auth JWT and editor scope.
  const auth=req.headers.get('Authorization')??'';
  if(!auth.startsWith('Bearer '))return reply({error:'Authentication required'},401);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,
   {global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await db.auth.getUser(auth.slice(7));
  if(error||!user)return reply({error:'Authentication required'},401);
  const p=await db.rpc('cp_editor',{o});if(p.error||!p.data)return reply({error:'Forbidden'},403);

  if(action==='health'){
   const health={engine:'native-typescript',durable:true,checkedAt:new Date().toISOString()};
   try{
    const a=admin();
    // User-level list and a read-only service-role RPC verify both sides of
    // durable storage. A non-v4 sentinel cannot match an auto-generated job ID.
    const [probe,privileged]=await Promise.all([db.rpc('cp_logic_scheduler_list',{o,v:null}),
      a.rpc('cp_logic_scheduler_cancel_lease',{o,jid:'00000000-0000-0000-0000-000000000000'})]);
    return reply({...health,state:probe.error||!Array.isArray(probe.data)||privileged.error?'unavailable':'ready'});
   }catch{return reply({...health,state:'not_ready'})}
  }

  if(action==='validate'){
   let clean:any;
   try{
    clean=cleanRequest(payload);
    if(byteSize(clean)>MAX_BYTES)return reply({error:'Request too large; narrow scope'},413);
    assertRequest(clean);
   }catch{return reply({error:'Invalid scheduler payload'},400)}
   try{
    const conflicts=validate(clean,clean.existing,performance.now()+500);
    if(!Array.isArray(conflicts)||byteSize(conflicts)>RESULT_MAX_BYTES)return reply({error:'Validation result too large; narrow scope'},413);
    return reply({conflicts});
   }catch{return reply({error:'Native validation could not complete; narrow the scope. No changes applied.'},422)}
  }

  if(action==='generate'){
   let clean:any;try{clean=cleanRequest(payload);if(clean.clientRequestId!=null&&!uuid(clean.clientRequestId))throw Error('Invalid correlation ID')}catch{return reply({error:'Invalid scheduler payload'},400)}
   if(!uuid(clean.draftId)||!Number.isInteger(clean.revision)||clean.revision<0||typeof clean.weekStart!=='string')
    return reply({error:'A draft ID, week and current revision are required for durable generation'},400);
   if(byteSize(clean)>MAX_BYTES)return reply({error:'Request too large; narrow scope'},413);
   try{assertRequest(clean);assertScope(clean)}catch{return reply({error:'Invalid scheduler payload; check master data and scope'},400)}
   const a=admin(); // only after verified editor scope; fail closed if durable storage missing.
   const {data:job,error}=await db.rpc('cp_logic_scheduler_create',{o,v:clean.draftId,expected:clean.revision,payload:clean});
   if(error||!job)return reply({error:safeRPCError(error?.message)},409);
   if(active(job)&&(!job.retryAt||Date.parse(job.retryAt)<=Date.now()))await background(dispatch(a,o,job.id));
   return reply(job,202);
  }

  if(action==='list'){
   const v=payload?.draftId??null;if(v!==null&&!uuid(v))return reply({error:'Invalid draft'},400);
   const {data,error}=await db.rpc('cp_logic_scheduler_list',{o,v});if(error)return reply({error:'Job list unavailable'},503);
   return reply(data);
  }

  if(action==='status'||action==='cancel'){
   if(!uuid(jid))return reply({error:'Invalid job ID'},400);
   const {data:job,error}=await db.rpc(action==='status'?'cp_logic_scheduler_status':'cp_logic_scheduler_cancel',{o,jid});
   if(error)return reply({error:'Job store unavailable'},503);
   if(!job)return reply({error:'Job not found'},404);
   // A resumed browser can recover an interrupted lease. Cancellation is
   // authoritative; the old computation cannot commit after cancel.
   if(action==='status'&&active(job)&&(!job.retryAt||Date.parse(job.retryAt)<=Date.now())){
    try{await background(dispatch(admin(),o,jid))}catch{/* Job status stays readable. */}
   }
   return reply(job);
  }
  return reply({error:'Unknown action'},400);
 }catch{return reply({error:'Scheduler gateway unavailable; no draft changes were applied'},503)}
});
