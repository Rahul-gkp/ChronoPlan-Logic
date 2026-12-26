import {useRef,useState,useEffect} from 'react';
import {Activity,RefreshCw,Info} from 'lucide-react';
import {scheduler,schedulerFunction} from './api';
import {PanelHeader,Pill} from './secondary-ui';

type State='ready'|'not_ready'|'unavailable';
type Health={engine:'native-typescript';state:State;durable:true;checkedAt:string};
const labels:Record<State,string>={ready:'Native engine ready',not_ready:'Setup incomplete',unavailable:'Unavailable'};
export function parseSchedulerHealth(raw:unknown):Health{
 if(!raw||typeof raw!=='object')throw Error('Invalid scheduler health response');
 const v=raw as Health;
 if(v.engine!=='native-typescript'||v.durable!==true||typeof v.state!=='string'||!Object.hasOwn(labels,v.state)||
   typeof v.checkedAt!=='string'||!Number.isFinite(Date.parse(v.checkedAt)))throw Error('Invalid scheduler health response');
 return {engine:v.engine,state:v.state,durable:true,checkedAt:v.checkedAt};
}
export default function SchedulerHealthPanel({o}:{o:string}){
 const [health,setHealth]=useState<Health|null>(null),[status,setStatus]=useState<'idle'|'checking'|'error'|'ready'>('idle');
 const request=useRef(0);
 useEffect(()=>{request.current++;setHealth(null);setStatus('idle');return()=>{request.current++}},[o]);
 async function check(){
  const id=++request.current;setHealth(null);setStatus('checking');
  try{const result=parseSchedulerHealth(await scheduler(o,'health'));if(request.current!==id)return;setHealth(result);setStatus('ready')}
  catch{if(request.current===id)setStatus('error')}
 }
 return <div className="sec-panel print-hide"><PanelHeader title="Scheduler connection" description="Check the scheduling engine running inside your Supabase project." icon={Activity}
   actions={<button className="secondary" disabled={status==='checking'} onClick={()=>void check()}><RefreshCw size={16}/> {status==='checking'?'Checking…':'Check connection'}</button>}/>
  <div role="status" aria-live="polite">
   {status==='idle'&&<p>No connection check yet.</p>}
   {status==='checking'&&<p>Checking the Supabase native engine and durable job storage…</p>}
   {status==='error'&&<p className="error">Native engine status could not be verified. Deploy the Logic Edition {schedulerFunction} Edge Function and required migrations, then retry.</p>}
   {health&&<dl className="sec-details">
    <div><dt>Scheduling engine</dt><dd>TypeScript logic · Supabase Edge Functions</dd></div>
    <div><dt>Readiness</dt><dd><Pill tone={health.state==='ready'?'mint':'neutral'}>{labels[health.state]}</Pill></dd></div>
    <div><dt>Job storage</dt><dd>Supabase PostgreSQL</dd></div>
    <div><dt>Checked</dt><dd>{new Date(health.checkedAt).toLocaleString()}</dd></div>
   </dl>}
  </div>
  <div className="sec-callout"><Info size={17}/><p>No separate scheduling server is needed. This check verifies readiness, not successful generation. The bounded logic engine searches for valid placements and reports unmet lectures; it does not prove the globally best timetable. All proposals must be reviewed and pass database checks. Manual editing and published timetables remain separate.</p></div>
 </div>
}
