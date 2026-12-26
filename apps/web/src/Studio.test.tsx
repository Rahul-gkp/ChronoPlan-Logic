import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import Studio,{generationStatusLabel} from './Studio';
import type {Master} from './api';
import type {Session,ScheduleVersion} from '../../../packages/shared-types';
const m:Master={timezone:'Asia/Kolkata',branches:[{id:'branch',name:'Branch',code:'BR',active:true,open:'08:00',close:'19:00'}],courses:[],subjects:[{id:'subject',name:'Subject',code:'S',active:true}],rooms:[],teachers:[],availability:[],travel:[],slots:[],requirements:[],blockedEvents:[],sessionTypes:[{id:'type',name:'Regular',code:'L',color:'#4f46e5',teacherRequired:true,roomRequired:false,batchRequired:true,blocksResources:true,countsWorkload:true,studentVisible:true}],roomsRequired:false,batches:['A','B'].map(id=>({id,name:id,code:id,active:true,branchId:'branch',courseId:null,strength:20,subjectIds:['subject'],operatingDays:[1,2,3,4,5,6,7],maxDailyClasses:5}))};
const entry:Session={id:'entry',branchId:'branch',subjectId:'subject',batchIds:['A','B'],teacherIds:[],roomIds:[],typeId:'type',title:'Combined',locked:false,status:'scheduled',start:'2026-12-21T02:30:00Z',end:'2026-12-21T03:50:00Z'};
const render=(versions:ScheduleVersion[],initialView:'matrix'|'planner'='planner')=>renderToStaticMarkup(<Studio o="org" m={m} versions={versions} refresh={async()=>{}} report={()=>{}} role="owner" initialView={initialView}/>);
describe('Studio initial render',()=>{
 it('labels native generation outcomes without claiming proven optimality',()=>{expect(generationStatusLabel('feasible')).toContain('not proven optimal');expect(generationStatusLabel('timeout')).toBe('Search limit reached');expect(generationStatusLabel('cancelled')).toBe('Cancelled');expect(generationStatusLabel('optimal')).toContain('prior solver')});
 it('discloses the bounded search before generation',()=>{const html=render([{id:'version',weekStart:'2026-12-21',state:'draft',revision:2,entries:[entry]}]);expect(html).toContain('Supabase logic engine: bounded search');expect(html).toContain('Review missing lectures before applying');expect(html).toContain('Generation scope');expect(html).toContain('Whole organisation');expect(html).toContain('Existing sessions and constraints across every branch are retained.')});
 it('renders an honest empty draft state',()=>{expect(render([])).toContain('No demo timetable is installed')});
 it('merges adjacent combined batch cells and preserves actual 80-minute interval',()=>{const html=render([{id:'version',weekStart:'2026-12-21',state:'draft',revision:2,entries:[entry]}],'matrix');expect(html).toContain('colSpan="2"');expect(html).toContain('08:00–09:20');expect(html).toContain('Combined: A, B')});
 it('exposes approval action for an under-review version',()=>{const html=render([{id:'version',weekStart:'2026-12-21',state:'under_review',revision:2,entries:[entry]}]);expect(html).toContain('Approve');expect(html).not.toContain('Apply valid result to draft')});
});
