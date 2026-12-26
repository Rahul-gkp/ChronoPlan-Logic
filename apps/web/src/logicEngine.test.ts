import {describe,it,expect} from 'vitest';
import {preview} from '../../../supabase/functions/scheduler-proxy/logic-engine.ts';
import {validate,dayOf,localInstant} from '../../../supabase/functions/scheduler-proxy/logic-validation.ts';
type Row=Record<string,any>;
function fixture():Row{
 const name=(id:string)=>({id,name:id,code:id,active:true});
 return {weekStart:'2026-12-21',timezone:'Asia/Kolkata',
  branches:[{...name('ho'),open:'08:00',close:'18:00'}],
  subjects:[name('p')],
  teachers:[{...name('t'),subjectIds:['p'],batchIds:['b','b2'],branchIds:['ho'],weeklyOffs:[1],
   maxDailyLectures:3,maxWeeklyLectures:5,maxDailyMinutes:300,maxConsecutive:2,minBreakMinutes:5,substituteEligible:true}],
  batches:['b','b2'].map(id=>({...name(id),branchId:'ho',strength:20,subjectIds:['p'],operatingDays:[1,2,3],maxDailyClasses:3})),
  rooms:[{...name('r'),branchId:'ho',capacity:50,equipment:[]}],
  slots:[['08:00','09:20'],['09:30','10:50']].map(([startTime,endTime],i)=>({id:String(i),branchId:'ho',label:'Slot',startTime,endTime,days:[1,2,3]})),
  sessionTypes:[{...name('lecture'),code:'regular',color:'#123456',teacherRequired:true,roomRequired:true,batchRequired:true,blocksResources:true,countsWorkload:true,studentVisible:true}],
  availability:[],requirements:[{id:'q',batchIds:['b','b2'],subjectId:'p',branchId:'ho',count:3,durationMinutes:80,priority:1}],
  existing:[],travel:[],roomsRequired:true,timeLimitSeconds:2,revision:7};
}
function assertValid(d:Row,r:Row){expect(r.conflicts).toEqual([]);expect(validate(d,r.entries)).toEqual([]);expect(r.status).toBe('feasible');expect(r.revision).toBe(d.revision)}
const session=(id:string,s:Row,extras:Row={}):Row=>({...s,id,...extras});
describe('Supabase-only scheduling logic',()=>{
 it('fills combined sessions while honoring weekly offs and independent IDs',()=>{
  const d=fixture(),a=preview(d),b=preview(d);
  assertValid(d,a);expect(a.entries).toHaveLength(3);expect(a.unmet).toEqual([]);
  expect(a.entries.every((e:Row)=>e.batchIds.length===2&&dayOf(e,d.timezone)!=='2026-12-21')).toBe(true);
  expect(new Set(a.entries.concat(b.entries).map((e:Row)=>e.id)).size).toBe(6);
 });
 it('reports insufficient capacity or approved leave as unmet',()=>{
  const d=fixture();d.rooms[0].capacity=39;
  const a=preview(d);assertValid(d,a);expect(a.entries).toEqual([]);expect(a.unmet[0].count).toBe(3);
  d.rooms[0].capacity=50;d.availability=[{id:'a',teacherId:'t',state:'approved_leave',start:'2026-12-22T00:00:00+05:30',end:'2026-12-24T00:00:00+05:30'}];
  const b=preview(d);assertValid(d,b);expect(b.entries).toEqual([]);expect(b.unmet[0].count).toBe(3);
 });
 it('preserves locks and equivalent unlinked manual sessions; refuses invalid drafts',()=>{
  const d=fixture(),a=preview(d),s=session('fixed',a.entries[0],{locked:true});delete s.requirementId;
  d.existing=[s];const r=preview(d);assertValid(d,r);expect(r.entries[0]).toEqual(s);expect(r.entries).toHaveLength(3);
  d.existing.push(session('duplicate',s));const bad=preview(d);expect(bad.status).toBe('infeasible');expect(bad.entries).toEqual(d.existing);
 });
 it('repeat fill preserves applied rows, unique IDs, and target coverage',()=>{
  const d=fixture();d.requirements[0].count=2;
  const first=preview(d);assertValid(d,first);expect(first.entries).toHaveLength(2);
  const current=structuredClone(first.entries);
  d.existing=current;d.revision=8;d.requirements[0].count=3;
  const follow=preview(d);assertValid(d,follow);expect(follow.entries.slice(0,2)).toEqual(current);
  expect(follow.entries).toHaveLength(3);expect(follow.unmet).toEqual([]);
  expect(new Set(follow.entries.map((e:Row)=>e.id)).size).toBe(3);
 });
 it('enforces consecutive and day workloads',()=>{
  const d=fixture();Object.assign(d.teachers[0],{minBreakMinutes:0,maxDailyLectures:10,maxWeeklyLectures:10,maxDailyMinutes:600,maxConsecutive:2});
  d.batches.forEach((b:Row)=>Object.assign(b,{operatingDays:[2],maxDailyClasses:10}));
  d.slots=[['08:00','09:20'],['09:20','10:40'],['10:40','12:00']].map(([startTime,endTime],i)=>({id:String(i),branchId:'ho',label:'slot',startTime,endTime,days:[2]}));
  const r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(2);expect(r.unmet[0].count).toBe(1);
 });
 it('rejects missing travel matrix and respects directional travel time',()=>{
  const d=fixture();d.branches.push({...d.branches[0],id:'k',code:'k'});d.teachers[0].branchIds.push('k');
  d.batches[1].branchId='k';d.rooms.push({...d.rooms[0],id:'r2',branchId:'k'});d.slots[1].branchId='k';d.slots.forEach((x:Row)=>x.days=[2]);
  d.requirements=[{...d.requirements[0],id:'q1',count:1,batchIds:['b']},{...d.requirements[0],id:'q2',count:1,batchIds:['b2'],branchId:'k'}];
  let r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(1);
  d.travel=[{fromBranchId:'ho',toBranchId:'k',minutes:10}];r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(2);
  d.travel[0].minutes=11;r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(1);
 });
 it('honors recurring windows, dated overrides, branch holidays and room maintenance',()=>{
  const d=fixture();d.teachers[0].weeklyOffs=[];d.slots.forEach((s:Row)=>s.days=[2]);d.recurringAvailability=[{id:'r1',teacherId:'t',state:'available',days:[2],startTime:'08:00',endTime:'09:20'}];
  let r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(1);expect(r.entries[0].start).toBe(localInstant('2026-12-22','08:00',d.timezone));
  d.availability=[{id:'av',teacherId:'t',state:'available',start:'2026-12-22T09:30:00+05:30',end:'2026-12-22T10:50:00+05:30'}];
  r=preview(d);assertValid(d,r);expect(r.entries[0].start).toBe(localInstant('2026-12-22','09:30',d.timezone));
  d.roomAvailability=[{id:'maint',roomId:'r',state:'unavailable',start:'2026-12-22T09:30:00+05:30',end:'2026-12-22T09:31:00+05:30'}];
  r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(0);
  d.roomAvailability=[];d.blockedEvents=[{id:'e',title:'Holiday',branchId:'ho',start:'2026-12-22T09:30:00+05:30',end:'2026-12-22T10:50:00+05:30',blocksScheduling:true}];
  r=preview(d);assertValid(d,r);expect(r.entries).toHaveLength(0);
 });
 it('produces distinct alternatives compared under the same weights',()=>{
  const d=fixture();d.mode='alternatives';d.alternativeCount=3;d.teachers.push({...d.teachers[0],id:'t2',code:'t2'});
  const r=preview(d);assertValid(d,r);expect(r.alternatives.length).toBeGreaterThanOrEqual(1);
  const sigs=new Set(r.alternatives.map((x:Row)=>JSON.stringify(x.entries.map((e:Row)=>[e.start,e.teacherIds,e.roomIds]).sort())));
  expect(sigs.size).toBe(r.alternatives.length);r.alternatives.forEach((x:Row)=>assertValid(d,x));
 });
 it('generates a review-only targeted exact-slot co-teacher substitution',()=>{
  const d=fixture(),s=preview(d).entries[0];
  d.teachers.push({...d.teachers[0],id:'co',code:'co'},{...d.teachers[0],id:'sub',code:'sub'});
  const old={...s,id:'old',teacherIds:['t','co']};d.existing=[old];
  d.availability=[{id:'av',teacherId:'t',state:'approved_leave',start:s.start,end:s.end}];
  d.mode='repair';d.repairTargetIds=['old'];
  const r=preview(d);assertValid(d,r);expect(r.requiresManualReview).toBe(true);expect(r.repairRemovedIds).toEqual(['old']);
  expect(r.entries[0].start).toBe(old.start);expect(r.entries[0].teacherIds).toEqual(['co','sub']);
  expect(r.repairReplacements.old).toBe(r.entries[0].id);expect(old.teacherIds).toEqual(['t','co']);
  old.locked=true;const bad=preview(d);expect(bad.status).toBe('infeasible');expect(bad.entries).toEqual([old]);expect(bad.repairRemovedIds).toEqual([]);
 });
 it('generic repair removes and reallocates only unlocked linked regular rows',()=>{
  const d=fixture(),s={...preview(d).entries[0],id:'old'};
  d.existing=[s];d.mode='repair';d.availability=[{id:'av',teacherId:'t',state:'approved_leave',start:s.start,end:s.end}];
  const r=preview(d);assertValid(d,r);expect(r.repairRemovedIds).toEqual(['old']);expect(r.requiresManualReview).toBe(true);
  expect(r.entries.some((e:Row)=>e.id==='old')).toBe(false);
  delete s.requirementId;const bad=preview(d);expect(bad.status).toBe('infeasible');expect(bad.entries).toEqual([s]);
 });
 it('returns safe incumbent or timeout when the explicit deadline expires',()=>{
  const d=fixture(),r=preview(d,{deadlineMs:performance.now()});expect(r.status).toBe('timeout');expect(r.entries).toEqual([]);
 });
 it('runs representative multi-teacher schedule within a bounded search, retaining safe sessions',()=>{
  const d=fixture();d.teachers=[];d.batches=[];d.rooms=[];d.requirements=[];
  const template=fixture();
  for(let i=0;i<24;i++){
   const b='batch'+i,t='teacher'+i;
   d.batches.push({...template.batches[0],id:b,code:b,operatingDays:[1,2,3,4,5,6],maxDailyClasses:4});
   d.teachers.push({...template.teachers[0],id:t,code:t,batchIds:[b],weeklyOffs:[],maxWeeklyLectures:8});
   d.rooms.push({...template.rooms[0],id:'room'+i,code:'room'+i});
   d.requirements.push({...template.requirements[0],id:'req'+i,batchIds:[b],count:4});
  }
  d.slots=[['08:00','09:20'],['09:30','10:50'],['11:00','12:20'],['13:00','14:20']].map(([startTime,endTime],i)=>({id:String(i),branchId:'ho',label:'slot',startTime,endTime,days:[1,2,3,4,5,6]}));
  // Logic Edition is a bounded heuristic, not a CP-SAT global optimizer.
  const r=preview(d);assertValid(d,r);expect(r.entries.length).toBeGreaterThan(0);
  expect(r.entries.length+r.unmet.reduce((n:number,u:Row)=>n+u.count,0)).toBe(96);
  console.log('Representative fixture allocated',r.entries.length,'/ 96 in',r.elapsedSeconds,'seconds');
 });
});
