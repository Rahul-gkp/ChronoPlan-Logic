import {preview} from '../supabase/functions/scheduler-proxy/logic-engine.ts';
import {validate} from '../supabase/functions/scheduler-proxy/logic-validation.ts';
const name=id=>({id,name:id,code:id,active:true});
const d={weekStart:'2026-12-21',timezone:'Asia/Kolkata',branches:['ho','kh'].map(id=>({...name(id),open:'08:00',close:'18:00'})),subjects:Array.from({length:6},(_,i)=>name('s'+i)),teachers:[],batches:[],rooms:[],slots:[],sessionTypes:[{...name('lecture'),code:'regular',color:'#123456',teacherRequired:true,roomRequired:true,batchRequired:true,blocksResources:true,countsWorkload:true,studentVisible:true}],availability:[],requirements:[],existing:[],travel:[{fromBranchId:'ho',toBranchId:'kh',minutes:30},{fromBranchId:'kh',toBranchId:'ho',minutes:30}],roomsRequired:true,timeLimitSeconds:2,revision:9};
for(let i=0;i<41;i++){
 const branchId=i<25?'ho':'kh',batch=name('batch'+i);
 d.batches.push({...batch,branchId,strength:20+i%3*5,subjectIds:d.subjects.map(s=>s.id),operatingDays:[1,2,3,4,5,6],maxDailyClasses:4});
 const count=i<21?6:5;
 for(let j=0;j<count;j++)d.requirements.push({id:'req'+i+'_'+j,batchIds:[batch.id],subjectId:d.subjects[j].id,branchId,count:1,durationMinutes:80,priority:1});
}
for(let i=0;i<23;i++){
 const teacher=name('teacher'+i),subjectIds=['s'+i%6];d.teachers.push({...teacher,subjectIds,batchIds:d.batches.map(b=>b.id),branchIds:['ho','kh'],weeklyOffs:[i%6+1],maxDailyLectures:5,maxWeeklyLectures:18,maxDailyMinutes:400,maxConsecutive:3,minBreakMinutes:5,substituteEligible:true});
}
for(const branchId of ['ho','kh']){
 for(let i=0;i<12;i++)d.rooms.push({...name(branchId+'room'+i),branchId,capacity:40+i%4*10});
 for(const [i,[startTime,endTime]] of [['08:00','09:20'],['09:30','10:50'],['11:00','12:20'],['12:30','13:50'],['14:00','15:20'],['15:30','16:50']].entries())d.slots.push({id:branchId+'slot'+i,branchId,label:'slot',days:[1,2,3,4,5,6],startTime,endTime});
}
console.log('targets',d.requirements.length,'teachers',d.teachers.length,'batches',d.batches.length);
for (let i=0;i<3;i++){
 const t=performance.now(),r=preview(d),wall=performance.now()-t;
 console.log(JSON.stringify({status:r.status,allocated:r.entries.length,unmet:r.unmet.reduce((n,x)=>n+x.count,0),wallMs:Math.round(wall),independentConflicts:validate(d,r.entries).length,stats:r.solverStats,score:r.quality?.score}));
}
// Exercise safe resume with the same draft and a fresh revision supplied by DB.
const partial=preview({...d,timeLimitSeconds:0.18});
if(partial.status==='feasible'&&partial.entries.length>0&&partial.entries.length<d.requirements.length){
 const originals=partial.entries.map(e=>structuredClone(e));
 const r=preview({...d,existing:partial.entries,revision:d.revision+1});
 const ids=new Set(r.entries.map(e=>e.id));
 const preserved=originals.every(e=>r.entries.some(x=>JSON.stringify(x)===JSON.stringify(e)));
 const counts=r.entries.reduce((m,e)=>{m.set(e.requirementId,(m.get(e.requirementId)??0)+1);return m},new Map());
 const invalid=validate({...d,existing:partial.entries,revision:d.revision+1},r.entries);
 const noOverfill=d.requirements.every(q=>(counts.get(q.id)??0)<=q.count);
 if(ids.size!==r.entries.length||!preserved||!noOverfill||invalid.length)throw Error('Repeat-fill invariant failed');
 console.log(JSON.stringify({repeatFill:{initial:partial.entries.length,final:r.entries.length,unmet:r.unmet.reduce((n,x)=>n+x.count,0),preservedIds:preserved,uniqueIds:ids.size===r.entries.length,noOverfill,independentConflicts:invalid.length,finalRevision:r.revision}}));
}else console.log(JSON.stringify({repeatFill:'No partial incumbent from the deliberately shortened run; rerun benchmark',status:partial.status,allocated:partial.entries.length}));
