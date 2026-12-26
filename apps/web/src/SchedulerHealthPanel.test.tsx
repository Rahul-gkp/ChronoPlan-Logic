import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import SchedulerHealthPanel,{parseSchedulerHealth} from './SchedulerHealthPanel';
const fixture={engine:'native-typescript',state:'ready',durable:true,checkedAt:'2026-12-26T00:00:00Z'};
describe('native scheduler readiness UI',()=>{
 it('shows unverified initial state and a manual check, no automatic request',()=>{
  const html=renderToStaticMarkup(<SchedulerHealthPanel o="fictional"/>);
  expect(html).toContain('No connection check yet.');expect(html).toContain('Check connection');expect(html).not.toContain('Native engine ready');
  expect(html).toContain('No separate scheduling server is needed.');
 });
 it('keeps only diagnostic fields and does not expose arbitrary response data',()=>{
  const health=parseSchedulerHealth({...fixture,token:'never-visible',url:'https://private.invalid'});
  expect(health).toEqual(fixture);expect(JSON.stringify(health)).not.toContain('private.invalid');
 });
 it('explicitly recognizes a not-ready or unavailable native engine',()=>{
  expect(parseSchedulerHealth({...fixture,state:'not_ready'}).state).toBe('not_ready');
  expect(parseSchedulerHealth({...fixture,state:'unavailable'}).state).toBe('unavailable');
 });
 it('rejects legacy, forged or inconsistent results instead of displaying ready',()=>{
  for(const raw of [[],{preferred:'primary',selected:'primary',backends:[{id:'primary',state:'ready'}],checkedAt:fixture.checkedAt},
    {...fixture,state:'toString'},{...fixture,engine:'unknown'},{...fixture,durable:false},{...fixture,checkedAt:'invalid'}])expect(()=>parseSchedulerHealth(raw)).toThrow();
 });
});
