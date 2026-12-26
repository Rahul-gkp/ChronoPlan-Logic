import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertRequest, Context, coverageCounts, quality, validate, instant,localInstant,dayOf,teacherGap,travelKey} from '../../supabase/functions/scheduler-proxy/logic-validation.ts';

const named=(id:string)=>({id,name:id,code:id,active:true});
function fixture():any {
 return {
   weekStart:'2026-12-21',timezone:'Asia/Kolkata',revision:7,timeLimitSeconds:10,
   branches:[{...named('ho'),open:'08:00',close:'18:00'}],
   teachers:[{...named('t'),subjectIds:['p'],batchIds:['b','b2'],branchIds:['ho'],weeklyOffs:[1],maxDailyLectures:3,maxWeeklyLectures:5,maxDailyMinutes:300,maxConsecutive:2,minBreakMinutes:5,substituteEligible:true}],
   batches:['b','b2'].map(id=>({...named(id),branchId:'ho',courseId:null,strength:20,subjectIds:['p'],operatingDays:[1,2,3],maxDailyClasses:3})),
   subjects:[named('p')],
   rooms:[{...named('r'),branchId:'ho',capacity:50,equipment:[]}],
   slots:[{id:'slot',branchId:'ho',label:'Slot',startTime:'08:00',endTime:'09:20',days:[2]}],
   requirements:[{id:'q',batchIds:['b','b2'],subjectId:'p',branchId:'ho',count:3,durationMinutes:80,priority:1}],
   sessionTypes:[{...named('lecture'),code:'regular',color:'#4f46e5',teacherRequired:true,roomRequired:true,batchRequired:true,blocksResources:true,countsWorkload:true,studentVisible:true}],
   availability:[],travel:[],roomsRequired:true,existing:[]
 };
}
const lecture=(override:any={})=>({id:'s1',branchId:'ho',subjectId:'p',batchIds:['b','b2'],teacherIds:['t'],roomIds:['r'],typeId:'lecture',title:'Physics',locked:false,status:'scheduled',requirementId:'q',start:'2026-12-22T08:00:00+05:30',end:'2026-12-22T09:20:00+05:30',...override});
const codes=(d:any,ss:any[])=>validate(d,ss).map(c=>c.code);
const contains=(d:any,ss:any[],code:string)=>assert.ok(codes(d,ss).includes(code),code);
const windows=(id:string,state:string,start:string,end:string)=>({id,teacherId:'t',branchId:null,state,start,end});
test('request defaults, nullable ids and explicit timezone timestamps',()=>{
 const d=fixture();d.repairTargetIds=null;d.existing=[lecture({requirementId:null,subjectId:null,start:'2026-12-22T02:30:00.000000Z',end:'2026-12-22T03:50:00+00:00'})];
 assertRequest(d);assert.equal(d.mode,'fill');assert.deepEqual(d.blockedEvents,[]);assert.equal(d.alternativeCount,3);
 assert.equal(localInstant('2026-12-22','08:00','Asia/Kolkata'),'2026-12-22T02:30:00.000Z');
 assert.equal(dayOf({start:'2026-12-21T20:30:00Z'},d.timezone),'2026-12-22');
 assert.ok(instant('2026-12-22T02:30:00.000001Z')>instant('2026-12-22T02:30:00Z'));
});
test('malformed inputs rejected: impossible date, offset omitted, duplicate IDs, out-of-range workloads',()=>{
 for(const mutate of [
   (d:any)=>{d.weekStart='2026-02-30'},
   (d:any)=>{d.existing=[lecture({start:'2026-12-22T02:30:00'})]},
   (d:any)=>{d.teachers.push({...d.teachers[0]})},
   (d:any)=>{d.teachers[0].maxDailyLectures=-1},
   (d:any)=>{d.timezone='Not/AZone'},
   (d:any)=>{d.slots[0].endTime='25:00'},
   (d:any)=>{d.requirements[0].batchIds=['b','b']},
   (d:any)=>{d.roomsRequired='false'}
 ]){const d=fixture();mutate(d);assert.throws(()=>assertRequest(d))}
});
test('combined session valid, capacity and missing classroom enforced',()=>{
 const d=fixture();assert.deepEqual(codes(d,[lecture()]),[]);
 d.rooms[0].capacity=39;contains(d,[lecture()],'capacity');d.rooms[0].capacity=50;
 contains(d,[lecture({roomIds:[]})],'room_missing');
 contains(d,[lecture({teacherIds:[]})],'teacher_missing');
 contains(d,[lecture({batchIds:[]})],'batch_missing');
});
test('weekly off, batch operating day, subject and branch rules',()=>{
 const d=fixture();contains(d,[lecture({start:'2026-12-21T08:00:00+05:30',end:'2026-12-21T09:20:00+05:30'})],'weekly_off');
 contains(d,[lecture({start:'2026-12-24T08:00:00+05:30',end:'2026-12-24T09:20:00+05:30'})],'batch_eligibility');
 contains(d,[lecture({start:'2026-12-22T07:00:00+05:30',end:'2026-12-22T08:20:00+05:30'})],'branch_hours');
 d.teachers[0].subjectIds=[];contains(d,[lecture()],'teacher_eligibility');
 d.teachers[0].subjectIds=['p'];d.subjects[0].active=false;contains(d,[lecture()],'subject');
});
test('date-specific positive availability overrides recurring positive; recurring denied remains mandatory',()=>{
 const d=fixture();d.recurringAvailability=[{id:'a',teacherId:'t',state:'available',days:[2],startTime:'10:00',endTime:'12:00'}];
 contains(d,[lecture()],'availability');
 d.availability=[windows('a','available','2026-12-22T08:00:00+05:30','2026-12-22T09:20:00+05:30')];
 assert.deepEqual(codes(d,[lecture()]),[]);
 d.recurringAvailability.push({id:'r',teacherId:'t',state:'reserved',days:[2],startTime:'08:00',endTime:'08:01'});
 contains(d,[lecture()],'unavailable');
});
test('approved leave spanning previous midnight and classroom maintenance',()=>{
 const d=fixture();d.availability=[windows('a','approved_leave','2026-12-21T23:30:00+05:30','2026-12-22T08:30:00+05:30')];
 contains(d,[lecture()],'unavailable');d.availability=[];
 d.roomAvailability=[{id:'m',roomId:'r',state:'unavailable',start:'2026-12-22T08:30:00+05:30',end:'2026-12-22T08:40:00+05:30'}];
 contains(d,[lecture()],'room_unavailable');
});
test('actual timestamp overlap across offsets and resource duplicate checks',()=>{
 const d=fixture();const s=lecture(),other=lecture({id:'s2',start:'2026-12-22T02:30:00Z',end:'2026-12-22T03:50:00Z'});
 for(const c of ['teacher_overlap','room_overlap','batch_overlap'])contains(d,[s,other],c);
 contains(d,[s,s],'duplicate_session');contains(d,[lecture({teacherIds:['t','t']})],'duplicate_resource');
 assert.deepEqual(codes(d,[s,{...other,status:'cancelled'}]),[]);
});
test('branch travel matrix missing or too short fails closed',()=>{
 const d=fixture(),a=lecture(),b=lecture({id:'s2',branchId:'k',start:'2026-12-22T09:30:00+05:30',end:'2026-12-22T10:50:00+05:30',requirementId:null});
 const map=new Map<string,number>();assert.equal(teacherGap(a,b,d.teachers[0],map),false);
 map.set(travelKey('ho','k'),10);assert.equal(teacherGap(a,b,d.teachers[0],map),true);
 map.set(travelKey('ho','k'),11);assert.equal(teacherGap(a,b,d.teachers[0],map),false);
 contains(d,[a,b],'teacher_travel_break');
});
test('teacher and batch workload plus minimum break, consecutive classes',()=>{
 const d=fixture();d.teachers[0].maxWeeklyLectures=1;d.teachers[0].maxDailyLectures=1;d.teachers[0].maxConsecutive=1;
 d.batches[0].maxDailyClasses=1;
 const s=lecture(),other=lecture({id:'s2',start:'2026-12-22T09:20:00+05:30',end:'2026-12-22T10:40:00+05:30'});
 for(const code of ['weekly_workload','daily_workload','consecutive_limit','teacher_travel_break','batch_workload'])contains(d,[s,other],code);
});
test('non-blocking but workload-counting session contributes to workload',()=>{
 const d=fixture();d.sessionTypes.push({...d.sessionTypes[0],id:'admin',code:'admin',blocksResources:false,roomRequired:false,batchRequired:false});
 d.teachers[0].maxDailyLectures=1;
 const admin=lecture({id:'admin1',typeId:'admin',batchIds:[],roomIds:[],subjectId:null,requirementId:null});
 assert.deepEqual(codes(d,[lecture(),admin]),['daily_workload']);
});
test('academic scope/branch and targeted resource events',()=>{
 const d=fixture();const event={id:'holiday',title:'Holiday',branchId:'ho',start:'2026-12-22T08:00:00+05:30',end:'2026-12-22T08:01:00+05:30',blocksScheduling:true};
 d.blockedEvents=[event];contains(d,[lecture()],'academic_event');
 event.branchId='other';assert.deepEqual(codes(d,[lecture()]),[]);
 d.blockedEvents=[{...event,branchId:null,teacherIds:['t']}];contains(d,[lecture()],'academic_event');
 d.blockedEvents=[{...event,branchId:null,teacherIds:['different']}];assert.deepEqual(codes(d,[lecture()]),[]);
});
test('requirement assignment must match; manual equivalents count once',()=>{
 const d=fixture();const s=lecture();
 contains(d,[lecture({batchIds:['b']})],'requirement_mismatch');
 d.requirements[0].eligibleTeacherIds=['other'];contains(d,[s],'requirement_mismatch');delete d.requirements[0].eligibleTeacherIds;
 d.requirements.push({...d.requirements[0],id:'q2',count:1,priority:9});
 const manual=lecture({id:'manual',requirementId:null,start:'2026-12-22T09:30:00+05:30',end:'2026-12-22T10:50:00+05:30'});
 const coverage=coverageCounts(d,[s,manual]);assert.equal(coverage.get('q'),1);assert.equal(coverage.get('q2'),1);
});
test('quality components and weights, stability and preference',()=>{
 const d=fixture(),s=lecture();d.existing=[s];d.availability=[windows('a','preferred',s.start,s.end)];
 const q=quality(d,[structuredClone(s)]);assert.equal(q.fulfilled,1);assert.equal(q.required,3);
 assert.equal(q.components.coverage,33.3);assert.equal(q.components.preferred,100);assert.equal(q.components.stability,100);assert.equal(q.components.classroom,80);assert.ok(q.score>=0&&q.score<=100);
 d.objectiveWeights={coverage:100,balance:0,distribution:0,idle:0,travel:0,classroom:0,preferred:0,stability:0};assert.equal(quality(d,[s]).score,33.3);
 assert.equal(new Context(d).preferred('t',s),true);
});
test('overnight, outside target week, malformed and subsecond sessions fail closed',()=>{
 const d=fixture();
 contains(d,[lecture({start:'bad'})],'time');
 contains(d,[lecture({start:'2026-12-29T08:00:00+05:30',end:'2026-12-29T09:20:00+05:30'})],'time');
 contains(d,[lecture({start:'2026-12-22T23:00:00+05:30',end:'2026-12-23T00:20:00+05:30'})],'time');
 contains(d,[lecture({start:'2026-12-22T08:00:00.000001+05:30'})],'time_precision');
});
test('hard validation limit is critical; diagnostics budget error never claims computed quality',()=>{
 const d=fixture();assert.equal(validate(d,[lecture()],performance.now()-1)[0].code,'validation_limit');
 assert.throws(()=>coverageCounts(d,[lecture()],performance.now()-1));
 assert.throws(()=>quality(d,[lecture()],performance.now()-1));
 const errors=validate(d,Array.from({length:50},(_,i)=>lecture({id:'s'+i})),performance.now()+500);
 assert.ok(errors.length>0&&errors.length<=250);assert.equal(errors[0].severity,'critical');
});
