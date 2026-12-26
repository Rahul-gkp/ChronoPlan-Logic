/** Deterministic, dependency-free TypeScript constraint validator.
 * Timestamp comparisons use actual instants; local days/times use IANA timezone.
 * Shared by the Supabase-only heuristic scheduling engine and validation endpoint.
 */
type Row = Record<string, any>;
type Issue = [string, string];
type Conflict = {code:string; severity:'critical'; message:string; sessionIds:string[]};
export const RESOURCE_KEYS = ['teacherIds','batchIds','roomIds'] as const;
export const DENIED = new Set(['unavailable','approved_leave','reserved','temporarily_unavailable','weekly_off']);
export const REGULAR = new Set(['regular','lecture','regular lecture']);
export const DEFAULT_WEIGHTS:Record<string,number> = {coverage:45,balance:10,distribution:10,idle:8,travel:7,classroom:5,preferred:10,stability:5};

const fail = (msg:string):never => {throw new Error(msg)};
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,6})?)?$/;
const instantPattern = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?)(Z|[+-]\d{2}:\d{2})$/;
const checkedDays=new Set<string>();
const requireDate = (v:unknown) => {
  if(typeof v!=='string'||!datePattern.test(v)) return fail('Invalid calendar date');
  if(checkedDays.has(v))return v;
  const d = new Date(v+'T00:00:00Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v) return fail('Invalid calendar date');
  if(checkedDays.size>=4096)checkedDays.clear();checkedDays.add(v);return v;
};
export function timeSeconds(v:unknown):number {
  if(typeof v!=='string') return fail('Invalid clock time');
  const m=timePattern.exec(v);
  if(!m) return fail('Invalid clock time');
  const h=Number(m[1]), min=Number(m[2]), s=Number(m[3]??0)+Number(m[4]??0);
  if(h>=24||min>=60||s>=60) return fail('Invalid clock time');
  return h*3600+min*60+s;
}
const parsedInstants=new Map<string,number>();
export function instant(v:unknown):number {
  if(typeof v!=='string') return fail('Explicit ISO timezone offset required');
  const previous=parsedInstants.get(v);if(previous!==undefined)return previous;
  const m=instantPattern.exec(v);
  if(!m) return fail('Explicit ISO timezone offset required');
  requireDate(m[1]);timeSeconds(m[2]);
  if(m[3]!=='Z' && (Number(m[3].slice(1,3))>23||Number(m[3].slice(4,6))>59)) return fail('Invalid timezone offset');
  const fraction=/\.(\d+)$/.exec(m[2])?.[1]??'';
  const n=Date.parse(v)+(fraction.length>3?Number(fraction.slice(3).padEnd(3,'0'))/1000:0);
  if(!Number.isFinite(n)) return fail('Invalid timestamp');
  if(parsedInstants.size>=32768)parsedInstants.clear();parsedInstants.set(v,n);return n;
}
const hasFraction=(v:string)=>/\.[0-9]*[1-9][0-9]*(?:Z|[+-])/.test(v);
export const duration=(s:Row)=>(instant(s.end)-instant(s.start))/1000;
export const collision=(a:Row,b:Row)=>instant(a.start)<instant(b.end)&&instant(b.start)<instant(a.end);
export const travelKey=(from:string,to:string)=>JSON.stringify([from,to]);
const index=(rows:Row[])=>new Map<string,Row>(rows.map(r=>[r.id,r]));
const addTo=<K,V>(m:Map<K,V[]>,k:K,v:V)=>{let values=m.get(k);if(!values){values=[];m.set(k,values)} values.push(v)};
const getList=<K,V>(m:Map<K,V[]>,k:K):V[]=>m.get(k)??[];
const subset=(a:string[],b:string[])=>a.every(v=>b.includes(v));
const setEq=(a:string[],b:string[])=>new Set(a).size===new Set(b).size&&subset(a,b);
export const blocks=(s:Row,types:Map<string,Row>)=>s.status!=='cancelled'&&(types.get(s.typeId)?.blocksResources??true);
export const workload=(s:Row,types:Map<string,Row>)=>s.status!=='cancelled'&&(types.get(s.typeId)?.countsWorkload??true);

type Local = {day:string; seconds:number};
const formatters = new Map<string,Intl.DateTimeFormat>();
function formatter(tz:string){
  let f=formatters.get(tz);
  if(!f){f=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});if(formatters.size>=32)formatters.clear();formatters.set(tz,f)}
  return f;
}
const localCache = new Map<string, Local>();
function localParts(ms:number,tz:string):Local {
  const key=tz+':'+ms;
  const existing=localCache.get(key);if(existing)return existing;
  const parts=Object.fromEntries(formatter(tz).formatToParts(new Date(ms)).map(v=>[v.type,v.value]));
  const out={day:parts.year.padStart(4,'0')+'-'+parts.month+'-'+parts.day,seconds:Number(parts.hour)*3600+Number(parts.minute)*60+Number(parts.second)+((ms%1000+1000)%1000)/1000};
  if(localCache.size>=32768)localCache.clear();localCache.set(key,out);
  return out;
}
export const dayOf=(s:Row,tz:string)=>localParts(instant(s.start),tz).day;
const weekdays=new Map<string,number>();
export const weekday=(day:string)=>{const old=weekdays.get(day);if(old!==undefined)return old;const d=new Date(requireDate(day)+'T00:00:00Z').getUTCDay(),n=d===0?7:d;if(weekdays.size>=4096)weekdays.clear();weekdays.set(day,n);return n};
export function addDays(day:string,n:number){return new Date(Date.parse(requireDate(day)+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)}
const instantCache=new Map<string,string>();
/** Convert local date/clock into ISO UTC. Reject nonexistent DST wall-clock times. */
export function localInstant(day:string,time:string,tz:string):string {
  const key=tz+'|'+day+'|'+time;
  const previous=instantCache.get(key);if(previous)return previous;
  const desired=Date.parse(requireDate(day)+'T00:00:00Z')+timeSeconds(time)*1000;
  let value=desired;
  for(let i=0;i<4;i++){
    const p=localParts(value,tz);
    const asUtc=Date.parse(p.day+'T00:00:00Z')+p.seconds*1000;
    if(asUtc===desired){const out=new Date(value).toISOString();if(instantCache.size>=8192)instantCache.clear();instantCache.set(key,out);return out}
    value+=desired-asUtc;
  }
  return fail('Nonexistent or unsupported local clock time');
}
export function teacherGap(a:Row,b:Row,teacher:Row,travel:Map<string,number>){
  if(instant(a.start)>instant(b.start))[a,b]=[b,a];
  const distance=a.branchId===b.branchId?0:travel.get(travelKey(a.branchId,b.branchId));
  return distance!==undefined && instant(b.start)-instant(a.end)>=60000*Math.max(distance,teacher.minBreakMinutes??0);
}

/** Strict, bounded request validation replacing the Pydantic HTTP model.
 * Normalizes omitted optional fields in place. No coercion of untrusted values.
 */
export function assertRequest(d:any):void {
  const record=(v:any)=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  if(!record(d))return fail('Invalid scheduler request');
  const str=(v:any,name:string,max=300,min=0)=>{if(typeof v!=='string'||v.length<min||v.length>max)fail('Invalid '+name)};
  const id=(v:any,name:string)=>str(v,name,160,1);
  const optionalId=(v:any,name:string)=>{if(v!=null)id(v,name)};
  const integer=(v:any,name:string,min:number,max:number)=>{if(!Number.isInteger(v)||v<min||v>max)fail('Invalid '+name)};
  const bool=(v:any,name:string)=>{if(typeof v!=='boolean')fail('Invalid '+name)};
  const arr=(v:any,name:string,max:number,min=0)=>{if(!Array.isArray(v)||v.length>max||v.length<min)fail('Invalid '+name);return v as any[]};
  const ids=(v:any,name:string,max:number,min=0)=>arr(v,name,max,min).forEach(i=>id(i,name));
  const days=(v:any,name:string,min=0)=>arr(v,name,7,min).forEach(i=>integer(i,name,1,7));
  const named=(r:Row)=>{id(r.id,'id');str(r.name,'name');str(r.code,'code',100);bool(r.active,'active')};
  const hrs=(a:any,b:any)=>{if(timeSeconds(a)>=timeSeconds(b))fail('Invalid operating/recurring hours')};
  const interval=(r:Row)=>{if(instant(r.start)>=instant(r.end))fail('Invalid interval')};
  const states=new Set([...DENIED,'available','preferred']);
  const state=(v:any)=>{if(!states.has(v))fail('Invalid availability state')};
  const rows=(name:string,max:number,check:(r:Row)=>void,unique=true)=>{
    const seen=new Set<string>();for(const r of arr(d[name],name,max)){if(!record(r))fail('Invalid '+name+' row');check(r);
      if(unique){if(seen.has(r.id))fail('Duplicate IDs in '+name);seen.add(r.id)}}
  };
  d.mode??='fill';d.alternativeCount??=3;d.timezone??='Asia/Kolkata';d.roomsRequired??=false;d.timeLimitSeconds??=15;
  for(const name of ['recurringAvailability','roomAvailability','previousWeek','blockedEvents'])d[name]??=[];
  if(!['fill','alternatives','repair'].includes(d.mode))fail('Invalid generation mode');
  optionalId(d.draftId,'draftId');integer(d.alternativeCount,'alternativeCount',1,3);
  if(d.repairTargetIds!=null)ids(d.repairTargetIds,'repairTargetIds',100);
  requireDate(d.weekStart);str(d.timezone,'timezone',100,1);formatter(d.timezone);
  integer(d.revision,'revision',0,Number.MAX_SAFE_INTEGER);
  bool(d.roomsRequired,'roomsRequired');if(typeof d.timeLimitSeconds!=='number'||!Number.isFinite(d.timeLimitSeconds)||d.timeLimitSeconds<=0||d.timeLimitSeconds>120)fail('Invalid time limit');
  rows('branches',100,r=>{named(r);hrs(r.open,r.close)});
  rows('subjects',1000,named);
  rows('teachers',2000,r=>{named(r);ids(r.subjectIds,'teacher subjects',300);ids(r.batchIds,'teacher batches',1000);ids(r.branchIds,'teacher branches',100);days(r.weeklyOffs,'weekly offs');
    integer(r.maxDailyLectures,'daily lectures',0,1440);integer(r.maxWeeklyLectures,'weekly lectures',0,10080);integer(r.maxDailyMinutes,'daily minutes',0,1440);integer(r.maxConsecutive,'consecutive',0,1440);integer(r.minBreakMinutes,'break',0,1440);bool(r.substituteEligible,'substituteEligible')});
  rows('batches',2000,r=>{named(r);id(r.branchId,'branchId');optionalId(r.courseId,'courseId');integer(r.strength,'strength',0,100000);ids(r.subjectIds,'batch subjects',300);days(r.operatingDays,'operatingDays');integer(r.maxDailyClasses,'maxDailyClasses',0,1440)});
  rows('rooms',2000,r=>{named(r);id(r.branchId,'branchId');integer(r.capacity,'capacity',0,100000);if(r.equipment!==undefined)arr(r.equipment,'equipment',100).forEach(i=>str(i,'equipment'))});
  rows('slots',3000,r=>{id(r.id,'id');id(r.branchId,'branchId');str(r.label,'slot label');hrs(r.startTime,r.endTime);days(r.days,'slot days')});
  rows('sessionTypes',200,r=>{id(r.id,'id');str(r.name,'session type');str(r.code,'code',100);str(r.color,'color',100);for(const k of ['teacherRequired','roomRequired','batchRequired','blocksResources','countsWorkload','studentVisible'])bool(r[k],k)});
  rows('availability',50000,r=>{id(r.id,'id');id(r.teacherId,'teacherId');optionalId(r.branchId,'branchId');state(r.state);interval(r)});
  rows('recurringAvailability',50000,r=>{id(r.id,'id');id(r.teacherId,'teacherId');optionalId(r.branchId,'branchId');state(r.state);hrs(r.startTime,r.endTime);days(r.days,'days',1)});
  rows('roomAvailability',50000,r=>{id(r.id,'id');id(r.roomId,'roomId');state(r.state);interval(r)});
  rows('requirements',10000,r=>{id(r.id,'id');ids(r.batchIds,'requirement batches',50,1);if(new Set(r.batchIds).size!==r.batchIds.length)fail('Duplicate requirement batches');id(r.subjectId,'subjectId');id(r.branchId,'branchId');integer(r.count,'count',0,1000);integer(r.durationMinutes,'durationMinutes',1,1440);if(r.eligibleTeacherIds!=null)ids(r.eligibleTeacherIds,'eligibleTeacherIds',2000);r.priority??=1;integer(r.priority,'priority',0,100)});
  const session=(r:Row)=>{id(r.id,'id');id(r.branchId,'branchId');optionalId(r.subjectId,'subjectId');for(const k of RESOURCE_KEYS)ids(r[k],k,100);id(r.typeId,'typeId');str(r.title,'title');bool(r.locked,'locked');if(!['scheduled','confirmed_completed','cancelled'].includes(r.status))fail('Invalid session status');optionalId(r.requirementId,'requirementId');if(r.actualStatus!=null)str(r.actualStatus,'actualStatus',100);interval(r)};
  rows('existing',30000,session,false);rows('previousWeek',30000,session,false);
  rows('blockedEvents',10000,r=>{id(r.id,'id');str(r.title,'title');optionalId(r.branchId,'branchId');for(const k of RESOURCE_KEYS){r[k]??=[];ids(r[k],k,2000)}r.blocksScheduling??=true;bool(r.blocksScheduling,'blocksScheduling');interval(r)});
  const travel=new Set<string>();rows('travel',10000,r=>{id(r.fromBranchId,'fromBranchId');id(r.toBranchId,'toBranchId');integer(r.minutes,'travel minutes',0,1440);const k=travelKey(r.fromBranchId,r.toBranchId);if(travel.has(k))fail('Duplicate travel relationship');travel.add(k)},false);
  if(d.objectiveWeights!=null){if(!record(d.objectiveWeights))fail('Invalid weights');for(const [k,v] of Object.entries(d.objectiveWeights)){if(!Object.hasOwn(DEFAULT_WEIGHTS,k))fail('Unknown weight');integer(v,k,0,100)}}
}

export class Context {
  data:Row; tz:string; week:string; weekEnd:string;
  branches:Map<string,Row>;teachers:Map<string,Row>;batches:Map<string,Row>;rooms:Map<string,Row>;types:Map<string,Row>;subjects:Map<string,Row>;requirements:Map<string,Row>;
  travel:Map<string,number>;
  availability=new Map<string,Row[]>();recurring=new Map<string,Row[]>();roomAvailability=new Map<string,Row[]>();
  scopeEvents=new Map<string|null,Row[]>();resourceEvents=new Map<string,Row[]>();
  private windowsCache=new Map<string,[Row[],Row[]]>();
  constructor(data:Row){
    this.data=data;this.tz=data.timezone??'Asia/Kolkata';this.week=requireDate(data.weekStart);this.weekEnd=addDays(this.week,7);
    this.branches=index(data.branches);this.teachers=index(data.teachers);this.batches=index(data.batches);this.rooms=index(data.rooms);
    this.types=index(data.sessionTypes);this.subjects=index(data.subjects);this.requirements=index(data.requirements);
    this.travel=new Map(data.travel.map((r:Row)=>[travelKey(r.fromBranchId,r.toBranchId),r.minutes]));
    for(const a of data.availability)addTo(this.availability,a.teacherId,a);
    for(const a of data.recurringAvailability??[])addTo(this.recurring,a.teacherId,a);
    for(const a of data.roomAvailability??[])addTo(this.roomAvailability,a.roomId,a);
    for(const e of data.blockedEvents??[]){if(!e.blocksScheduling)continue;let targeted=false;
      for(const key of RESOURCE_KEYS)for(const uid of e[key]??[]){targeted=true;addTo(this.resourceEvents,travelKey(key,uid),e)}
      if(!targeted)addTo(this.scopeEvents,e.branchId??null,e);
    }
  }
  dateRules(rows:Row[],s:Row){
    if(!rows.length)return [];
    const day=dayOf(s,this.tz),a=instant(localInstant(day,'00:00',this.tz)),b=instant(localInstant(addDays(day,1),'00:00',this.tz));
    return rows.filter(r=>instant(r.start)<b&&instant(r.end)>a&&(!r.branchId||r.branchId===s.branchId));
  }
  windows(tid:string,s:Row):[Row[],Row[]] {
    const available=getList(this.availability,tid),rules=getList(this.recurring,tid);
    if(!available.length&&!rules.length)return [[],[]];
    const day=dayOf(s,this.tz),key=JSON.stringify([tid,s.branchId,day]),cached=this.windowsCache.get(key);if(cached)return cached;
    const dated=this.dateRules(available,s);
    const recurring=rules.filter(r=>r.days.includes(weekday(day))&&(!r.branchId||r.branchId===s.branchId))
      .map(r=>({...r,start:localInstant(day,r.startTime,this.tz),end:localInstant(day,r.endTime,this.tz)}));
    const result:[Row[],Row[]]=[dated,recurring];if(this.windowsCache.size<20000)this.windowsCache.set(key,result);return result;
  }
  static covered(s:Row,windows:Row[]){return windows.some(a=>instant(a.start)<=instant(s.start)&&instant(a.end)>=instant(s.end))}
  eventRule(key:string,uid:string,s:Row):Issue|null {
    const event=getList(this.resourceEvents,travelKey(key,uid)).find(e=>(!e.branchId||e.branchId===s.branchId)&&collision(s,e));
    return event?['academic_event','Resource blocked by academic event: '+event.title]:null;
  }
  teacherRule(tid:string,s:Row):Issue|null {
    const event=this.eventRule('teacherIds',tid,s);if(event)return event;
    const t=this.teachers.get(tid);
    if(!t?.active)return ['teacher','Inactive or unknown teacher'];
    if((s.subjectId!=null&&!t.subjectIds.includes(s.subjectId))||!subset(s.batchIds,t.batchIds)||!t.branchIds.includes(s.branchId))
      return ['teacher_eligibility','Teacher subject/batch/branch eligibility not verified'];
    if(t.weeklyOffs.includes(weekday(dayOf(s,this.tz))))return ['weekly_off','Teacher weekly off'];
    const [dated,recurring]=this.windows(tid,s);
    if([...dated,...recurring].some(r=>DENIED.has(r.state)&&collision(s,r)))return ['unavailable','Teacher unavailable'];
    const positive=dated.filter(r=>r.state==='available');const available=positive.length?positive:recurring.filter(r=>r.state==='available');
    if(available.length&&!Context.covered(s,available))return ['availability','Outside teacher available interval'];
    return null;
  }
  preferred(tid:string,s:Row):boolean|null {
    if(!this.availability.has(tid)&&!this.recurring.has(tid))return null;
    const [dated,recurring]=this.windows(tid,s);const positive=dated.filter(r=>r.state==='preferred');const preferred=positive.length?positive:recurring.filter(r=>r.state==='preferred');
    return preferred.length?Context.covered(s,preferred):null;
  }
  roomRule(rid:string,s:Row):Issue|null {
    const event=this.eventRule('roomIds',rid,s);if(event)return event;
    const r=this.rooms.get(rid);
    if(!r?.active||r.branchId!==s.branchId)return ['room','Invalid classroom'];
    const windows=this.dateRules(getList(this.roomAvailability,rid),s);
    if(windows.some(a=>DENIED.has(a.state)&&collision(s,a)))return ['room_unavailable','Classroom unavailable'];
    const positives=windows.filter(a=>a.state==='available');
    return positives.length&&!Context.covered(s,positives)?['room_availability','Classroom outside available interval']:null;
  }
  sessionLocationRule(s:Row):Issue|null {
    const st=localParts(instant(s.start),this.tz),en=localParts(instant(s.end),this.tz);
    if(instant(s.start)>=instant(s.end)||st.day!==en.day||st.day<this.week||st.day>=this.weekEnd)return ['time','Invalid, overnight, or outside selected week'];
    const event=[...getList(this.scopeEvents,null),...getList(this.scopeEvents,s.branchId)].find(e=>collision(s,e));
    if(event)return ['academic_event','Schedule blocked by academic event: '+event.title];
    const br=this.branches.get(s.branchId);
    if(!br?.active||st.seconds<timeSeconds(br.open)||en.seconds>timeSeconds(br.close))return ['branch_hours','Branch unavailable or outside operating hours'];
    if(s.subjectId!=null&&!this.subjects.get(s.subjectId)?.active)return ['subject','Inactive or unknown subject'];
    for(const bid of s.batchIds){
      const event=this.eventRule('batchIds',bid,s);if(event)return event;
      const b=this.batches.get(bid);
      if(!b?.active||b.branchId!==s.branchId||!b.operatingDays.includes(weekday(st.day))||(s.subjectId!=null&&!b.subjectIds.includes(s.subjectId)))
        return ['batch_eligibility','Invalid batch or operating day/subject'];
    }
    return null;
  }
}
const matching=(r:Row,s:Row)=>r.branchId===s.branchId&&r.subjectId===s.subjectId&&setEq(r.batchIds,s.batchIds)&&duration(s)===r.durationMinutes*60&&(!r.eligibleTeacherIds?.length||subset(s.teacherIds,r.eligibleTeacherIds));
const byDay=(ss:Row[],tz:string)=>{const result=new Map<string,Row[]>();for(const s of ss)addTo(result,dayOf(s,tz),s);return result};
const startOrder=(a:Row,b:Row)=>instant(a.start)-instant(b.start);

/** Independently checks the final candidate. Conflict reporting is capped to avoid
 * quadratic output on corrupt inputs; a capped report always remains critical.
 */
export function validate(data:Row,entries:Row[],deadline=performance.now()+500):Conflict[]{
  const errors:Conflict[]=[],usable:Row[]=[],seen=new Set<string>();let operations=0;
  const LIMIT=250;
  const expired=()=>++operations>200000||performance.now()>=deadline;
  const limited=():Conflict[]=>[...errors.slice(0,LIMIT-1),{code:'validation_limit',severity:'critical',message:'Validation budget exceeded; narrow the scheduling scope and retry',sessionIds:[]}];
  if(expired())return limited();
  const ctx=new Context(data);
  const add=(code:string,message:string,...ss:Row[])=>{if(errors.length<LIMIT)errors.push({code,severity:'critical',message,sessionIds:ss.slice(0,250).map(s=>s?.id??'unknown')})};
  for(const s of entries){
    if(errors.length>=LIMIT)return errors;if(expired())return limited();
    try{
      const st=instant(s.start),en=instant(s.end),date=dayOf(s,ctx.tz);
      if(st>=en||date!==localParts(en,ctx.tz).day||date<ctx.week||date>=ctx.weekEnd){add('time','Invalid, overnight, or outside selected week',s);continue}
      if(hasFraction(s.start)||hasFraction(s.end)){add('time_precision','Subsecond session times are unsupported',s);continue}
      if(typeof s.id!=='string'||RESOURCE_KEYS.some(k=>!Array.isArray(s[k])||s[k].some((v:any)=>typeof v!=='string'))){add('time','Invalid session fields or time interval',s);continue}
      if(seen.has(s.id)){add('duplicate_session','Duplicate session ID',s);continue}seen.add(s.id);
      if(RESOURCE_KEYS.some(k=>new Set(s[k]).size!==s[k].length)){add('duplicate_resource','Resource assigned more than once in session',s);continue}
    }catch{add('time','Invalid session fields or time interval',s);continue}
    if(!['scheduled','confirmed_completed','cancelled'].includes(s.status)){add('status','Unknown session status',s);continue}
    if(s.status==='cancelled')continue;
    const typ=ctx.types.get(s.typeId);
    if(!typ){add('type','Unknown session type',s);continue}
    usable.push(s);
    const err=ctx.sessionLocationRule(s);if(err)add(...err,s);
    if(typ.teacherRequired&&!s.teacherIds.length)add('teacher_missing','Teacher required',s);
    if(typ.batchRequired&&!s.batchIds.length)add('batch_missing','Batch required',s);
    if((typ.roomRequired||(data.roomsRequired&&typ.blocksResources))&&!s.roomIds.length)add('room_missing','Classroom required',s);
    for(const tid of s.teacherIds){if(expired())return limited();const err=ctx.teacherRule(tid,s);if(err)add(...err,s)}
    let capacity=0;
    for(const rid of s.roomIds){if(expired())return limited();const err=ctx.roomRule(rid,s);if(err)add(...err,s);else capacity+=ctx.rooms.get(rid)!.capacity}
    if(s.roomIds.length&&capacity<s.batchIds.reduce((n:number,b:string)=>n+(ctx.batches.get(b)?.strength??0),0))add('capacity','Combined batch capacity exceeds rooms',s);
    const req=s.requirementId&&ctx.requirements.get(s.requirementId);
    if(req&&!matching(req,s))add('requirement_mismatch','Session does not satisfy linked lecture requirement',s);
  }
  const active=new Map<string,Row[]>(),byTeacher=new Map<string,Row[]>(),byBatch=new Map<string,Row[]>();
  for(const s of usable){if(expired())return limited();
    if(blocks(s,ctx.types)){for(const k of RESOURCE_KEYS)for(const uid of s[k])addTo(active,travelKey(k,uid),s);for(const b of s.batchIds)addTo(byBatch,b,s)}
    if(workload(s,ctx.types))for(const t of s.teacherIds)addTo(byTeacher,t,s);
  }
  const overlapCode:Record<string,string>={teacherIds:'teacher_overlap',batchIds:'batch_overlap',roomIds:'room_overlap'};
  for(const [resource,ss] of active){const [key,uid]=JSON.parse(resource);
    for(const ds of byDay(ss,ctx.tz).values()){
      const ordered=ds.sort(startOrder);
      for(let i=0;i<ordered.length;i++){const a=ordered[i];for(let j=i+1;j<ordered.length;j++){if(errors.length>=LIMIT)return errors;if(expired())return limited();const b=ordered[j];
        if(key!=='teacherIds'&&instant(b.start)>=instant(a.end))break;
        if(collision(a,b))add(overlapCode[key],'Overlapping resource assignments',a,b);
        else if(key==='teacherIds'&&ctx.teachers.has(uid)&&!teacherGap(a,b,ctx.teachers.get(uid)!,ctx.travel))add('teacher_travel_break','Insufficient teacher travel/break or missing travel matrix entry',a,b);
      }}
    }
  }
  for(const [tid,ss] of byTeacher){if(expired())return limited();
    const t=ctx.teachers.get(tid);if(!t)continue;
    if(ss.length>t.maxWeeklyLectures)add('weekly_workload','Teacher weekly limit exceeded',...ss);
    for(const ds of byDay(ss,ctx.tz).values()){
      if(ds.length>t.maxDailyLectures||ds.reduce((n,s)=>n+duration(s),0)>t.maxDailyMinutes*60)add('daily_workload','Teacher daily limit exceeded',...ds);
      let run:Row[]=[];for(const s of ds.filter(s=>blocks(s,ctx.types)).sort(startOrder)){if(errors.length>=LIMIT)return errors;if(expired())return limited();
        if(run.length&&instant(s.start)>instant(run[run.length-1].end))run=[];
        run.push(s);if(run.length>t.maxConsecutive)add('consecutive_limit','Teacher consecutive class limit exceeded',...run);
      }
    }
  }
  for(const [bid,ss] of byBatch){if(expired())return limited();const b=ctx.batches.get(bid);if(!b)continue;for(const ds of byDay(ss,ctx.tz).values()){if(ds.length>b.maxDailyClasses)add('batch_workload','Batch daily limit exceeded',...ds)}}
  return expired()?limited():errors;
}
export function coverageCounts(data:Row,entries:Row[],deadline=performance.now()+500):Map<string,number>{
  let operations=0;
  const check=()=>{if(++operations>200000||performance.now()>=deadline)fail('Coverage calculation budget exceeded')};
  const reqs=index(data.requirements),typeIds=new Set(data.sessionTypes.filter((t:Row)=>REGULAR.has(t.code.toLowerCase())).map((t:Row)=>t.id));
  const done=new Map<string,number>(data.requirements.map((r:Row)=>[r.id,0])),manual:Row[]=[];
  const increment=(id:string)=>done.set(id,(done.get(id)??0)+1);
  for(const s of entries){check();if(s.status==='cancelled'||!typeIds.has(s.typeId))continue;
    if(reqs.has(s.requirementId)){if(matching(reqs.get(s.requirementId)!,s))increment(s.requirementId)}else manual.push(s);
  }
  const key=(r:Row,seconds:number)=>JSON.stringify([r.branchId,r.subjectId,[...new Set(r.batchIds)].sort(),seconds]);
  const byKey=new Map<string,Row[]>();
  for(const r of [...reqs.values()].sort((a,b)=>(b.priority??1)-(a.priority??1)||String(a.id).localeCompare(b.id))){check();addTo(byKey,key(r,r.durationMinutes*60),r)}
  for(const s of manual){check();for(const r of getList(byKey,key(s,duration(s)))){check();if((done.get(r.id)??0)<r.count&&matching(r,s)){increment(r.id);break}}}
  return done;
}
const sum=(nums:number[])=>nums.reduce((a,b)=>a+b,0);
const round=(n:number)=>Math.round(n*10)/10;
function equal(a:any,b:any):boolean{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const ak=Object.keys(a),bk=Object.keys(b);
  return ak.length===bk.length&&ak.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
export function quality(data:Row,entries:Row[],deadline=performance.now()+500){
  let operations=0;
  const check=()=>{if(++operations>200000||performance.now()>=deadline)fail('Quality calculation budget exceeded')};
  check();
  const ctx=new Context(data),counts=coverageCounts(data,entries,deadline),weights=Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([k,v])=>[k,data.objectiveWeights?.[k]??v]));
  const total=sum(data.requirements.map((r:Row)=>r.count)),fulfilled=sum(data.requirements.map((r:Row)=>Math.min(r.count,counts.get(r.id)??0)));
  const byTeacher=new Map<string,Row[]>(),bySubject=new Map<string,Set<string>>(),subjectCount=new Map<string,number>();
  const preference:boolean[]=[];let occupied=0,capacitySeconds=0,travelSeconds=0,idle=0,teaching=0;
  for(const s of entries.filter(s=>blocks(s,ctx.types))){check();
    const day=dayOf(s,ctx.tz);
    if(workload(s,ctx.types))for(const t of s.teacherIds){check();addTo(byTeacher,t,s);const p=ctx.preferred(t,s);if(p!==null)preference.push(p)}
    if(s.subjectId!=null)for(const b of s.batchIds){const k=travelKey(b,s.subjectId);const ds=bySubject.get(k)??new Set<string>();ds.add(day);bySubject.set(k,ds);subjectCount.set(k,(subjectCount.get(k)??0)+1)}
    if(s.roomIds.length){const seats=sum(s.roomIds.map((r:string)=>ctx.rooms.get(r)?.capacity??0)),people=sum(s.batchIds.map((b:string)=>ctx.batches.get(b)?.strength??0));occupied+=Math.min(seats,people)*duration(s);capacitySeconds+=seats*duration(s)}
  }
  for(const ss of byTeacher.values()){check();
    teaching+=sum(ss.map(duration));
    for(const ds of byDay(ss,ctx.tz).values()){ds.sort(startOrder);for(let i=1;i<ds.length;i++){check();const a=ds[i-1],b=ds[i];const gap=Math.max(0,(instant(b.start)-instant(a.end))/1000),travel=a.branchId===b.branchId?0:60*(ctx.travel.get(travelKey(a.branchId,b.branchId))??0);travelSeconds+=travel;idle+=Math.max(0,gap-travel)}}
  }
  // Index requirements by subject before evaluating teacher eligibility.
  const requirementsBySubject=new Map<string,Row[]>();for(const r of data.requirements)addTo(requirementsBySubject,r.subjectId,r);
  const eligible=data.teachers.filter((t:Row)=>{check();return t.active&&t.subjectIds.some((sid:string)=>getList(requirementsBySubject,sid).some(r=>{check();return subset(r.batchIds,t.batchIds)&&t.branchIds.includes(r.branchId)}))});
  const ratios:number[]=eligible.map((t:Row)=>(byTeacher.get(t.id)?.length??0)/Math.max(1,t.maxWeeklyLectures));
  const balance=ratios.length?100*(1-Math.min(1,Math.max(...ratios)-Math.min(...ratios))):100;
  const distribution=subjectCount.size?sum([...bySubject.values()].map(v=>v.size))/sum([...subjectCount.values()].map(n=>Math.min(7,n))):1;
  const byId=index(entries),unchanged=data.existing.filter((s:Row)=>equal(byId.get(s.id),s)).length;
  const components:Record<string,number>={coverage:total?100*fulfilled/total:100,balance,distribution:100*Math.min(1,distribution),idle:teaching+idle?100*teaching/(teaching+idle):100,travel:teaching+travelSeconds?100*teaching/(teaching+travelSeconds):100,classroom:capacitySeconds?100*occupied/capacitySeconds:100,preferred:preference.length?100*preference.filter(Boolean).length/preference.length:100,stability:data.existing.length?100*unchanged/data.existing.length:100};
  for(const k of Object.keys(components))components[k]=round(components[k]);
  const applicable:Record<string,boolean>={coverage:!!total,balance:!!(ratios.length&&teaching),distribution:!!subjectCount.size,idle:!!teaching,travel:!!teaching,classroom:!!capacitySeconds,preferred:!!preference.length,stability:!!data.existing.length};
  const keys=Object.keys(components).filter(k=>applicable[k]),denominator=sum(keys.map(k=>weights[k]));
  check();return {score:denominator?round(sum(keys.map(k=>weights[k]*components[k]))/denominator):0,components,applicable,weights,fulfilled,required:total,teacherIdleMinutes:round(idle/60),teacherTravelMinutes:round(travelSeconds/60)};
}
