/**
 * ChronoPlan Logic Edition. Bounded, deterministic constraint scheduling.
 *
 * A deterministic scarcity-first greedy search chooses only feasible candidates,
 * balancing soft objectives. Alternatives vary soft objectives and deterministic
 * tie-breaks. Targeted leave repair uses bounded backtracking. Every result is
 * independently validated before being returned. No global optimum is claimed.
 * The Edge function owns persistence/lease cancellation; this module has no I/O.
 */
import {
  Context, REGULAR, assertRequest, validate, coverageCounts, quality, blocks,
  workload, collision, duration, dayOf, localInstant, weekday, addDays, travelKey,
} from './logic-validation.ts';

type Row = Record<string, any>;
type Entry = Row;
type Deadline = { until: number; checks: number; cap: number; stopped: () => boolean; tick: () => boolean };
const DEFAULT_WEIGHTS: Record<string, number> = {
  balance: 10, distribution: 10, idle: 8, travel: 7, classroom: 5, preferred: 10, stability: 5,
};
const PROFILE_NAMES = ['Balanced', 'Workload balance', 'Compact travel'];
const PROFILES = [{}, { balance: 55, distribution: 35, idle: 4, travel: 8, classroom: 5, preferred: 6, stability: 2 },
  { balance: 3, distribution: 1, idle: 65, travel: 45, classroom: 20, preferred: 30, stability: 20 }];
const MAX_OPERATIONS = 140_000;
const elapsed = (start:number) => Math.round((performance.now() - start)) / 1000;
const count = (counts: Map<string,number>, id:string) => counts.get(id) ?? 0;
const cmp = (a:string,b:string) => a < b ? -1 : a > b ? 1 : 0;
const key = (...parts:unknown[]) => JSON.stringify(parts);
const ids = (xs: string[]) => [...xs].sort(cmp);
const regularType = (s:Row) => REGULAR.has(String(s.code).toLowerCase());
const reqEligible = (r:Row,t:Row) => t.active && t.subjectIds.includes(r.subjectId) &&
  r.batchIds.every((b:string)=>t.batchIds.includes(b)) && t.branchIds.includes(r.branchId) &&
  (!r.eligibleTeacherIds?.length || r.eligibleTeacherIds.includes(t.id));
const makeBudget = (until:number, cap=MAX_OPERATIONS):Deadline => ({
  until, checks: 0, cap, stopped() {return this.checks >= this.cap || performance.now() >= this.until},
  tick(){ this.checks++; return !this.stopped(); },
});

function missing(data:Row, entries:Entry[], reason:string, deadline:number) {
  const counts=coverageCounts(data,entries,deadline);
  return data.requirements.flatMap((r:Row)=>count(counts,r.id)<r.count?[
    {requirementId:r.id,count:r.count-count(counts,r.id),reason}]:[]);
}
const validationLimit=(conflicts:Row[])=>conflicts.some(c=>c.code==='validation_limit');
const finishDeadline=(data:Row,start:number)=>Math.min(start+Math.min(700,(data.timeLimitSeconds??15)*1000), data.__deadline??Infinity);
function result(data:Row, entries:Entry[], status:string, started:number, stats:Row,
  conflicts:Row[]=[], unmetReason='No matched candidate or not scheduled within constraints') {
  const end=finishDeadline(data,started);
  const detail:Row={engine:'ChronoPlan TypeScript Logic',solutionSource:'bounded_deterministic_search',...stats};
  let unmet:Row[];
  try { unmet=missing(data,entries,unmetReason,end) }
  catch {
    // Coverage cannot be responsibly inferred after a deadline. Return no
    // applicable preview, make the unverified status explicit.
    return {status:'timeout',entries:data.existing,conflicts:[{code:'validation_limit',severity:'critical',
      message:'Logic Edition scope exceeded the coverage verification budget. Narrow the scope.',sessionIds:[]}],
      unmet:[],revision:data.revision,elapsedSeconds:elapsed(started),solverStats:{...detail,coverageEvaluated:false}};
  }
  let scored:Row|undefined;
  if(!conflicts.length)try{scored=quality(data,entries,end)}catch{detail.qualityEvaluated=false}
  return {status,entries,conflicts,unmet,revision:data.revision,elapsedSeconds:elapsed(started),solverStats:detail,
    ...(scored?{quality:scored}:{})};
}
function signature(entries:Entry[]) {
  return JSON.stringify(entries.map(e=>key(e.branchId,e.subjectId,e.typeId,Date.parse(e.start),Date.parse(e.end),
    ids(e.batchIds),ids(e.teacherIds),ids(e.roomIds),e.status)).sort(cmp));
}

/** Day-local resource and workload indexes. Never mutate the original snapshot. */
class ScheduleState {
  entries:Entry[];
  private readonly resources = new Map<string,Entry[]>();
  private readonly teacherWeek = new Map<string,Entry[]>();
  private readonly teacherDay = new Map<string,Entry[]>();
  private readonly subjectDay = new Map<string,number>();
  private readonly days = new WeakMap<Entry,string>();
  private readonly spans = new WeakMap<Entry,[number,number]>();
  readonly ctx:Context; readonly tz:string;
  constructor(ctx:Context,tz:string,entries:Entry[]){
    this.ctx=ctx;this.tz=tz;this.entries=[];for(const e of entries)this.add(e);
  }
  day(s:Entry){let d=this.days.get(s);if(d===undefined){d=dayOf(s,this.tz);this.days.set(s,d)} return d}
  span(s:Entry):[number,number]{let x=this.spans.get(s);if(!x){x=[Date.parse(s.start),Date.parse(s.end)];this.spans.set(s,x)}return x}
  overlap(a:Entry,b:Entry){const [st,en]=this.span(a),[s,e]=this.span(b);return st<e&&s<en}
  seconds(s:Entry){const [a,b]=this.span(s);return (b-a)/1000}
  private append(m:Map<string,Entry[]>, k:string, s:Entry){
    const a=m.get(k);if(a)a.push(s);else m.set(k,[s]);
  }
  resource(kind:string,id:string, day:string){return this.resources.get(key(kind,id,day))??[]}
  teacherLoad(t:string){return this.teacherWeek.get(t)??[]}
  teacherDaily(t:string,day:string){return this.teacherDay.get(key(t,day))??[]}
  subjectDaily(b:string,subject:string,day:string){return this.subjectDay.get(key(b,subject,day))??0}
  add(s:Entry) {
    this.entries.push(s);
    if(s.status==='cancelled')return;
    const d=this.day(s);
    if(blocks(s,this.ctx.types)){
      for(const kind of ['teacherIds','batchIds','roomIds'])for(const id of s[kind])this.append(this.resources,key(kind,id,d),s);
      for(const b of s.batchIds){const k=key(b,s.subjectId,d);this.subjectDay.set(k,(this.subjectDay.get(k)??0)+1)}
    }
    if(workload(s,this.ctx.types))for(const t of s.teacherIds){
      this.append(this.teacherWeek,t,s);this.append(this.teacherDay,key(t,d),s)
    }
  }
  roomFits(s:Entry,rid:string){return !this.resource('roomIds',rid,this.day(s)).some(e=>this.overlap(e,s))}
  batchesFit(s:Entry){
    const d=this.day(s);
    return s.batchIds.every((id:string)=>{
      const es=this.resource('batchIds',id,d), b=this.ctx.batches.get(id);
      return b && es.length<b.maxDailyClasses && !es.some(e=>this.overlap(e,s));
    });
  }
  teachersFit(s:Entry,t:Row) {
    const d=this.day(s);
    const byTeacher=this.resource('teacherIds',t.id,d);
    const [st,en]=this.span(s);
    if(byTeacher.some(e=>{
      const [a,b]=this.span(e);if(a<en&&st<b)return true;
      const earlier=a<=st,from=earlier?e.branchId:s.branchId,to=earlier?s.branchId:e.branchId;
      const gap=earlier?st-b:a-en;
      const travel=from===to?0:this.ctx.travel.get(travelKey(from,to));
      return travel===undefined||gap<60000*Math.max(travel,t.minBreakMinutes??0);
    }))return false;
    const daily=this.teacherDaily(t.id,d);
    if(this.teacherLoad(t.id).length>=t.maxWeeklyLectures || daily.length>=t.maxDailyLectures ||
      daily.reduce((n,e)=>n+this.seconds(e),this.seconds(s))>t.maxDailyMinutes*60)return false;
    // The Python validator counts consecutive touching workload sessions which block
    // resources, not arbitrary day-adjacent rows. Preserve that exact distinction.
    if(t.maxConsecutive<=0)return false;
    let run=0, lastEnd=-Infinity;
    for(const e of [...daily.filter(e=>blocks(e,this.ctx.types)),s].sort((a,b)=>this.span(a)[0]-this.span(b)[0])){
      const [a,b]=this.span(e);if(a>lastEnd)run=0;
      lastEnd=b;if(++run>t.maxConsecutive)return false;
    }
    return true;
  }
}
type Interval = {start:string; end:string; day:string; minuteOfDay:number};
type TeacherChoice = {teacher:Row; preferred:boolean|null; previous:boolean};
type RoomChoice = {room:Row; previous:boolean};
type Option = {entry:Entry; teachers:TeacherChoice[]; rooms:RoomChoice[]; day:string};
type Cache = {teachers:Map<string,{ok:boolean;preferred:boolean|null}>;rooms:Map<string,boolean>};
type RequirementPlan = {req:Row; teachers:Row[]; rooms:Row[]; slots:Interval[]; remaining:number; demand:number};

/**
 * Precompute slot starts once per branch/duration. Every interval remains inside
 * a configured slot; no invented days/times. Same start/end is deduplicated.
 */
function intervalList(data:Row, branchId:string, minutes:number, budget:Deadline, cache:Map<string,Interval[]>):Interval[]{
  const k=key(branchId,minutes);
  const hit=cache.get(k);if(hit)return hit;
  const out:Interval[]=[],seen=new Set<string>();
  const days=Array.from({length:7},(_,i)=>addDays(data.weekStart,i));
  for(const slot of data.slots){
    if(!budget.tick())break;
    if(slot.branchId!==branchId)continue;
    for(const day of days){
      if(!budget.tick())break;
      if(!slot.days.includes(weekday(day)))continue;
      let start:string,limit:string;
      try{start=localInstant(day,slot.startTime,data.timezone);limit=localInstant(day,slot.endTime,data.timezone)}
      catch{continue} // nonexistent DST local time: never invent a replacement
      const end= new Date(Date.parse(start)+minutes*60_000).toISOString();
      if(Date.parse(start)%1000||Date.parse(end)%1000||Date.parse(end)>Date.parse(limit))continue;
      const sk=key(Date.parse(start),Date.parse(end));if(seen.has(sk))continue;seen.add(sk);
      out.push({start,end,day,minuteOfDay:Date.parse(start)-Date.parse(localInstant(day,'00:00',data.timezone))});
    }
  }
  out.sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));cache.set(k,out);return out;
}
function previousKey(s:Entry,tz:string,day:string){
  // Matching local weekday/time across weeks, including offsets.
  const localMidnight=Date.parse(localInstant(day,'00:00:00',tz));
  return key(s.branchId,s.subjectId,ids(s.batchIds),weekday(day),Date.parse(s.start)-localMidnight,duration(s));
}
function buildOptions(data:Row, ctx:Context, p:RequirementPlan, type:Row, previous:Map<string,Entry[]>,
  budget:Deadline, state:ScheduleState, requireRooms:boolean, stats:Row,cache:Cache,weights:Record<string,number>,maxOptions=Infinity):Option[]{
  const r=p.req,out:Option[]=[];
  for(const slot of p.slots){
    if(!budget.tick())break;
    const e:Entry={id:'candidate',branchId:r.branchId,subjectId:r.subjectId,batchIds:[...r.batchIds],teacherIds:[],roomIds:[],
      typeId:type.id,start:slot.start,end:slot.end,title:'Regular lecture',locked:false,status:'scheduled',requirementId:r.id};
    if(ctx.sessionLocationRule(e)||!state.batchesFit(e))continue;
    const prev=previous.size?(previous.get(previousKey(e,data.timezone,slot.day))??[]):[];
    const ts:TeacherChoice[]=[];
    for(const t of p.teachers){
      if(!budget.tick())break;
      if(!state.teachersFit(e,t))continue;
      // reqEligible already checks active/branch/subject/batches, so the
      // remaining teacher rule is independent of the requirement.
      const k=key(t.id,e.branchId,e.start,e.end);
      let c=cache.teachers.get(k);
      if(!c){const ok=!ctx.teacherRule(t.id,e);c={ok,preferred:ok?ctx.preferred(t.id,e):null};cache.teachers.set(k,c)}
      if(!c.ok)continue;
      ts.push({teacher:t,preferred:c.preferred,previous:prev.some(x=>x.teacherIds.includes(t.id))});
    }
    if(!ts.length)continue;
    const rs:RoomChoice[]=[];
    // One best feasible room is sufficient for this occurrence: all selections
    // of this requirement involve the same batches and cannot overlap, so a
    // later selection cannot consume the same room at an intersecting time.
    // This avoids multiplying every teacher/time candidate by the room pool.
    const orderedRooms=prev.length?[...p.rooms].sort((a,b)=>roomScore({room:b,previous:prev.some(x=>x.roomIds.includes(b.id))},p.demand,weights)-
      roomScore({room:a,previous:prev.some(x=>x.roomIds.includes(a.id))},p.demand,weights)||cmp(a.id,b.id)):p.rooms;
    if(requireRooms)for(const room of orderedRooms){
      if(!budget.tick())break;
      if(!state.roomFits(e,room.id))continue;
      const k=key(room.id,e.start,e.end);
      let ok=cache.rooms.get(k);if(ok===undefined){ok=!ctx.roomRule(room.id,e);cache.rooms.set(k,ok)}
      if(!ok)continue;
      rs.push({room,previous:prev.some(x=>x.roomIds.includes(room.id))});break;
    }
    if(requireRooms&&!rs.length)continue;
    out.push({entry:e,teachers:ts,rooms:rs,day:slot.day});
    stats.occurrences++;stats.teacherChoices+=ts.length;stats.roomChoices+=rs.length;
    if(out.length>=maxOptions)break;
  }
  return out;
}
function teacherScore(state:ScheduleState, option:Option, c:TeacherChoice, weights:Record<string,number>){
  const t=c.teacher, daily=state.teacherDaily(t.id,option.day), week=state.teacherLoad(t.id);
  const util=(week.length+1)/Math.max(1,t.maxWeeklyLectures);
  const dailyUtil=(daily.reduce((n,e)=>n+state.seconds(e),state.seconds(option.entry))/60)/Math.max(1,t.maxDailyMinutes);
  const s=option.entry;
  let smallestGap=Infinity,travel=0;
  const blocking=state.resource('teacherIds',t.id,option.day);
  for(const e of blocking){
    const [a,b]=state.span(e),[st,en]=state.span(s);
    const earlier=a<=st,from=earlier?e.branchId:s.branchId,to=earlier?s.branchId:e.branchId;
    const gap=(earlier?st-b:a-en)/60_000;
    smallestGap=Math.min(smallestGap,gap);
    if(from!==to)travel=Math.max(travel,state.ctx.travel.get(travelKey(from,to))??1440);
  }
  return -weights.balance*100*(util*util+dailyUtil/2) - weights.idle*Math.min(10,smallestGap===Infinity?0:smallestGap/30)
    -weights.travel*Math.min(24,travel/15)+(c.preferred===true?weights.preferred*2:0)+(c.previous?weights.stability:0);
}
function roomScore(c:RoomChoice,strength:number,weights:Record<string,number>){
  return weights.classroom*10*strength/Math.max(1,c.room.capacity)+(c.previous?weights.stability:0);
}
function pick(state:ScheduleState, options:Option[], weights:Record<string,number>, strength:number,
  profile:number, budget:Deadline, requireRooms:boolean, prechecked=false):Entry|undefined{
  let best:Entry|undefined, high=-Infinity;
  for(const o of options){
    if(!budget.tick())break;
    if(!prechecked&&!state.batchesFit(o.entry))continue;
    let teacher:TeacherChoice|undefined, tScore=-Infinity;
    const ts=profile===2?[...o.teachers].reverse():o.teachers;
    for(const c of ts){
      if(!budget.tick())break;
      if(!prechecked&&!state.teachersFit(o.entry,c.teacher))continue;
      const score=teacherScore(state,o,c,weights);
      if(score>tScore){teacher=c;tScore=score}
    }
    if(!teacher)continue;
    let room:RoomChoice|undefined, rScore=requireRooms?-Infinity:0;
    const rs=profile===2?[...o.rooms].reverse():o.rooms;
    for(const c of rs){
      if(!budget.tick())break;
      if(!prechecked&&!state.roomFits(o.entry,c.room.id))continue;
      const score=roomScore(c,strength,weights);
      if(score>rScore){room=c;rScore=score}
    }
    if(requireRooms&&!room)continue;
    const distribution=o.entry.batchIds.reduce((n:number,b:string)=>n+(state.subjectDaily(b,o.entry.subjectId,o.day)===0?1:0),0);
    const score=tScore+rScore+weights.distribution*distribution;
    // Stable tie breaks; compact-travel profile enumerates late intervals first.
    if(score>high || (score===high && profile===2)){
      high=score;best={...o.entry,teacherIds:[teacher.teacher.id],roomIds:room?[room.room.id]:[]};
    }
  }
  return best?{...best,id:crypto.randomUUID()}:undefined;
}
function fill(data:Row, budget:Deadline, started:number, profile=0, initialConflicts?:Row[]) {
  const ctx=new Context(data), existing:Entry[]=data.existing, stats:Row={occurrences:0,teacherChoices:0,roomChoices:0,candidateChecks:0};
  const conflicts=initialConflicts??validate(data,existing,budget.until);
  if(conflicts.length)return result(data,existing,validationLimit(conflicts)?'timeout':'infeasible',started,stats,conflicts,'Resolve existing hard conflicts first');
  if(budget.stopped())return result(data,existing,'timeout',started,stats,[],'Generation budget exhausted before searching');
  const type=data.sessionTypes.find(regularType);
  if(!type||!type.blocksResources||!type.countsWorkload)return result(data,existing,'error',started,stats,[],
    'Configure a regular session type that blocks resources and counts workload');
  const done=coverageCounts(data,existing,budget.until), state=new ScheduleState(ctx,data.timezone,existing);
  const requireRooms=data.roomsRequired||type.roomRequired;
  const weights={...DEFAULT_WEIGHTS,...(data.objectiveWeights??{}),...PROFILES[profile]};
  const intervalCache=new Map<string,Interval[]>(), plans:RequirementPlan[]=[],cache:Cache={teachers:new Map(),rooms:new Map()};
  const byBranchRooms=new Map<string,Row[]>();
  for(const room of data.rooms)if(room.active){const a=byBranchRooms.get(room.branchId)??[];a.push(room);byBranchRooms.set(room.branchId,a)}
  const previous=new Map<string,Entry[]>();
  for(const e of data.previousWeek??[]){
    if(!budget.tick())break;
    if(e.status==='cancelled')continue;
    const k=previousKey(e,data.timezone,dayOf(e,data.timezone)),a=previous.get(k)??[];
    a.push(e);previous.set(k,a);
  }
  // Priority first; then scarcity (few eligible resources and slots) to avoid
  // blocking hard-to-cover requirements with interchangeable choices.
  const reqs=[...data.requirements].sort((a,b)=>(b.priority??1)-(a.priority??1)||cmp(a.id,b.id));
  for(const req of reqs){
    if(!budget.tick())break;
    const remaining=Math.max(0,req.count-count(done,req.id));if(!remaining)continue;
    const teachers:Row[]=[];
    for(const t of data.teachers){if(!budget.tick())break;if(reqEligible(req,t))teachers.push(t)}
    teachers.sort((a,b)=>cmp(a.id,b.id));
    if(!teachers.length)continue;
    const demand=req.batchIds.reduce((n:number,b:string)=>n+(ctx.batches.get(b)?.strength??0),0);
    const rooms=(byBranchRooms.get(req.branchId)??[]).filter(r=>r.capacity>=demand).sort((a,b)=>a.capacity-b.capacity||cmp(a.id,b.id));
    if(requireRooms&&!rooms.length)continue;
    const slots=intervalList(data,req.branchId,req.durationMinutes,budget,intervalCache);
    if(slots.length)plans.push({req,teachers,rooms,slots,remaining,demand});
  }
  plans.sort((a,b)=>(b.req.priority??1)-(a.req.priority??1) ||
    (a.teachers.length*a.slots.length/Math.max(1,a.remaining))-(b.teachers.length*b.slots.length/Math.max(1,b.remaining)) ||
    (profile===2?cmp(b.req.id,a.req.id):cmp(a.req.id,b.req.id)));
  const largeScope=plans.reduce((n,p)=>n+p.remaining,0)>100;
  for(const p of plans){
    if(budget.stopped())break;
    // Large scopes evaluate a small, day-distributed feasible shortlist first,
    // allowing more individual requirements to be served before the CPU cap.
    // If the shortlist is exhausted, continue scanning all intervals.
    const plan=largeScope?{...p,slots:[...p.slots].sort((a,b)=>{
      return a.minuteOfDay-b.minuteOfDay||cmp(a.day,b.day)
    })}:p;
    let shortlist=largeScope?Math.max(6,Math.min(16,p.remaining*3)):Infinity;
    let options=buildOptions(data,ctx,plan,type,previous,budget,state,requireRooms,stats,cache,weights,shortlist),prechecked=true;
    for(let i=0;i<p.remaining;i++){
      if(budget.stopped())break;
      let candidate=pick(state,options,weights,p.demand,profile,budget,requireRooms,prechecked);
      if(!candidate&&Number.isFinite(shortlist)&&!budget.stopped()){
        shortlist=Infinity;
        options=buildOptions(data,ctx,plan,type,previous,budget,state,requireRooms,stats,cache,weights);
        candidate=pick(state,options,weights,p.demand,profile,budget,requireRooms,true);
      }
      if(!candidate)break;
      state.add(candidate);prechecked=false;
    }
  }
  stats.candidateChecks=budget.checks;
  if(budget.stopped()){stats.limitReason='bounded_logic_budget';stats.solverStatus='timeout'}
  // Never return an unvalidated incumbent. It is safe to keep the original
  // validated entries if the independent checker disagrees with the search.
  const finalConflicts=validate(data,state.entries,finishDeadline(data,started));
  if(finalConflicts.length)return result(data,existing,validationLimit(finalConflicts)?'timeout':'error',started,{...stats,solverStatus:'error'},finalConflicts,'Generated candidate failed independent validation');
  const status=budget.stopped()&&state.entries.length===existing.length?'timeout':'feasible';
  return result(data,state.entries,status,started,{...stats,solverStatus:status},
    [],budget.stopped()?'Bounded Logic Edition search limit reached; narrow the scope or fill again':'No eligible remaining time/teacher/room or constrained heuristic search');
}
function* combinations<T>(list:T[],size:number,start=0,prefix:T[]=[]):Generator<T[]>{
  if(size===0){yield prefix;return}
  for(let i=start;i<=list.length-size;i++)yield* combinations(list,size-1,i+1,[...prefix,list[i]]);
}
function targetedRepair(data:Row,budget:Deadline,started:number){
  const ctx=new Context(data), original:Entry[]=data.existing, targets=new Set<string>(data.repairTargetIds);
  const types=new Set(data.sessionTypes.filter(regularType).map((t:Row)=>t.id));
  const selected=original.filter(e=>targets.has(e.id)), base=original.filter(e=>!targets.has(e.id));
  const finish=(status:string, entries:Entry[], removed:string[]=[], mapping:Record<string,string>={})=>{
    const conflicts=validate(data,entries,finishDeadline(data,started));
    if(status==='feasible'&&conflicts.length){status=validationLimit(conflicts)?'timeout':'error';entries=original;removed=[];mapping={}}
    const r=result(data,entries,status,started,{solutionSource:'validated_exact_slot_substitutions',candidateChecks:budget.checks},
      conflicts,'Current lecture requirement is not fully allocated');
    return {...r,requiresManualReview:true,repairRemovedIds:r.status==='feasible'?removed:[],repairReplacements:r.status==='feasible'?mapping:{}};
  };
  if(!targets.size||selected.length!==targets.size||selected.length>50||
    selected.some(e=>e.locked||e.status!=='scheduled'||e.actualStatus||!types.has(e.typeId)))return finish('infeasible',original);
  const baseConflicts=validate(data,base,budget.until);
  if(baseConflicts.length)return finish(validationLimit(baseConflicts)?'timeout':'infeasible',original);
  const prepared:{entry:Entry;unaffected:string[];choices:string[];badCount:number}[]=[];
  for(const entry of selected){
    if(!budget.tick())return finish('timeout',original);
    const bad=entry.teacherIds.filter((tid:string)=>data.availability.some((a:Row)=>a.teacherId===tid&&a.state==='approved_leave'&&(!a.branchId||a.branchId===entry.branchId)&&collision(a,entry)));
    if(!bad.length||bad.length>3)return finish('infeasible',original);
    const unaffected=entry.teacherIds.filter((t:string)=>!bad.includes(t)), choices:string[]=[];
    const linked=ctx.requirements.get(entry.requirementId);
    for(const t of data.teachers){
      if(!budget.tick())return finish('timeout',original);
      if(!entry.teacherIds.includes(t.id)&&t.substituteEligible&&(!linked?.eligibleTeacherIds?.length||linked.eligibleTeacherIds.includes(t.id))&&
        !ctx.teacherRule(t.id,entry))choices.push(t.id);
    }
    if(choices.length<bad.length)return finish('infeasible',original);
    prepared.push({entry,unaffected,choices:choices.sort(cmp),badCount:bad.length});
  }
  prepared.sort((a,b)=>a.choices.length-b.choices.length||Date.parse(a.entry.start)-Date.parse(b.entry.start)||cmp(a.entry.id,b.entry.id));
  let attempts=0;
  const search=(i:number,entries:Entry[],mapping:Record<string,string>):{entries:Entry[];mapping:Record<string,string>}|undefined=>{
    if(!budget.tick()||attempts>=1000)return;
    if(i===prepared.length)return {entries,mapping};
    const p=prepared[i], state=new ScheduleState(ctx,data.timezone,entries);
    const ordered:string[]=[];for(const t of p.choices){if(!budget.tick())return;if(state.teachersFit(p.entry,ctx.teachers.get(t)!))ordered.push(t)}
    const ranks=new Map<string,[number,number]>();
    for(const t of ordered){
      if(!budget.tick())return;
      const visits=state.resource('teacherIds',t,state.day(p.entry));
      const travel=visits.length?Math.min(...visits.map(e=>e.branchId===p.entry.branchId?0:ctx.travel.get(travelKey(e.branchId,p.entry.branchId))??1440)):0;
      ranks.set(t,[state.teacherLoad(t).length/Math.max(1,ctx.teachers.get(t)!.maxWeeklyLectures),travel]);
    }
    ordered.sort((a,b)=>ranks.get(a)![0]-ranks.get(b)![0]||ranks.get(a)![1]-ranks.get(b)![1]||cmp(a,b));
    for(const replacement of combinations(ordered,p.badCount)){
      if(!budget.tick()||++attempts>1000)return;
      const e={...p.entry,id:crypto.randomUUID(),teacherIds:[...p.unaffected,...replacement],actualStatus:null};
      const proposal=[...entries,e];
      if(validate(data,proposal,budget.until).length)continue;
      const found=search(i+1,proposal,{...mapping,[p.entry.id]:e.id});if(found)return found;
    }
  };
  const found=search(0,base,{});
  if(found)return finish('feasible',found.entries,[...targets].sort(cmp),found.mapping);
  return finish(budget.stopped()||attempts>=1000?'timeout':'infeasible',original);
}
function repair(data:Row,budget:Deadline,started:number){
  if(data.repairTargetIds!=null)return targetedRepair(data,budget,started);
  const original:Entry[]=data.existing, originalConflicts=validate(data,original,budget.until);
  let entries=[...original], conflicts=originalConflicts;
  if(validationLimit(conflicts))return {...result(data,original,'timeout',started,{candidateChecks:budget.checks},conflicts),
    requiresManualReview:true,repairRemovedIds:[]};
  const removed:string[]=[], byReq=new Map<string,Row>(data.requirements.map((r:Row)=>[r.id,r] as [string,Row]));
  const regular=new Set(data.sessionTypes.filter(regularType).map((t:Row)=>t.id));
  while(conflicts.length&&!budget.stopped()&&removed.length<100){
    if(!budget.tick())break;
    const freq=new Map<string,number>();
    for(const c of conflicts)for(const id of c.sessionIds??[])freq.set(id,(freq.get(id)??0)+1);
    const eligible=entries.filter(e=>freq.has(e.id)&&!e.locked&&e.status==='scheduled'&&!e.actualStatus&&regular.has(e.typeId)&&byReq.has(e.requirementId));
    if(!eligible.length)break;
    eligible.sort((a,b)=>(byReq.get(a.requirementId)?.priority??1)-(byReq.get(b.requirementId)?.priority??1)||
      (freq.get(b.id)??0)-(freq.get(a.id)??0)||cmp(a.id,b.id));
    const victim=eligible[0];removed.push(victim.id);entries=entries.filter(e=>e.id!==victim.id);
    conflicts=validate(data,entries,budget.until);
  }
  if(conflicts.length||budget.stopped())return {...result(data,original,budget.stopped()||validationLimit(conflicts)?'timeout':'infeasible',started,
    {candidateChecks:budget.checks},originalConflicts,'Unable to safely repair protected or unresolved conflicts'),requiresManualReview:true,repairRemovedIds:[]};
  const generated=fill({...data,mode:'fill',existing:entries},budget,started,0,conflicts);
  if(generated.status!=='feasible')return {...generated,entries:original,requiresManualReview:true,repairRemovedIds:[]};
  return {...generated,requiresManualReview:removed.length>0,repairRemovedIds:removed};
}

/** Synchronous Edge-safe preview; deadlineMs uses the monotonic performance.now() clock. */
export function preview(input:Row, options:{deadlineMs?:number}={}):any {
  const start=performance.now();
  // Shallow copy allows request defaults to be applied without changing the caller's object.
  const data={...input};assertRequest(data);
  const limit=Math.max(0,Math.min(700,(data.timeLimitSeconds??15)*1000));
  const until=Math.min(start+limit, options.deadlineMs??Infinity);data.__deadline=until;
  // Reserve a share for independent final validation/scoring; small inputs finish
  // before the wall budget, while complex inputs return a safe partial incumbent.
  const searchEnd=until-Math.min(100,limit*0.15);
  if(performance.now()>=searchEnd)return result(data,data.existing,'timeout',start,{},[],'Generation budget exhausted before searching');
  try {
  if(data.mode==='repair')return repair(data,makeBudget(searchEnd),start);
  if(data.mode!=='alternatives')return fill(data,makeBudget(searchEnd),start);
  const initial=validate(data,data.existing,searchEnd);
  if(initial.length)return result(data,data.existing,validationLimit(initial)?'timeout':'infeasible',start,{},initial,'Resolve existing hard conflicts first');
  const desired=Math.min(3,Math.max(1,data.alternativeCount??3)), alternatives:Row[]=[];
  const seen=new Set<string>();let first:Row|undefined, attempts=0;
  for(let i=0;i<desired;i++){
    const now=performance.now();if(now>=searchEnd)break;
    const budget=makeBudget(now+(searchEnd-now)/(desired-i),Math.ceil(MAX_OPERATIONS/desired));
    const r=fill(data,budget,start,i,initial);attempts++;first??=r;
    if(r.status!=='feasible'||r.conflicts.length)continue;
    const sig=signature(r.entries);if(seen.has(sig))continue;seen.add(sig);
    alternatives.push({...r,alternativeProfile:PROFILE_NAMES[i]});
  }
  if(!alternatives.length)return first??result(data,data.existing,'timeout',start,{},[],'Alternative generation budget exhausted');
  // Same baseline weights for every alternative (fill only uses profiles for candidate ranking).
  alternatives.sort((a,b)=>a.unmet.reduce((n:number,x:Row)=>n+x.count,0)-b.unmet.reduce((n:number,x:Row)=>n+x.count,0)||
    (b.quality?.score??0)-(a.quality?.score??0));
  return {...alternatives[0],alternatives,elapsedSeconds:elapsed(start),solverStats:{...alternatives[0].solverStats,
    alternativeAttempts:attempts,distinctAlternatives:alternatives.length}};
  } catch(error){
    if(error instanceof Error && /budget|limit/i.test(error.message))return result(data,data.existing,'timeout',start,{},
      [{code:'validation_limit',severity:'critical',message:'Logic Edition verification budget exceeded. Narrow the scheduling scope.',sessionIds:[]}]);
    throw error;
  }
}
