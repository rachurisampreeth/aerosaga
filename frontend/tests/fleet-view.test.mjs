import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardScope,markerRows,rememberGroups} from '../src/fleet-view.mjs';
import {planFor,distanceMeters,inCity} from '../src/flight-geography.mjs';
const row=(id,terminal=false)=>({id,terminal,online:true,status:terminal?'COMPLETED':'RUNNING'});
const old=[row('fleet-old-drone-1',true),row('fleet-old-drone-2',true)];
const running=row('fleet-new-drone-1');
test('page reload hides completed historical missions but preserves running missions',()=>{
  assert.deepEqual(dashboardScope(old,'ALL',new Set()),[]);
  assert.deepEqual(dashboardScope([...old,running],'ALL',new Set()),[running]);
});
test('completed missions remain available in explicit history and current session',()=>{
  const session=rememberGroups(new Set(),[running.id]);
  const completed={...running,terminal:true};
  assert.deepEqual(dashboardScope([...old,completed],'ALL',session),[completed]);
  assert.deepEqual(dashboardScope([...old,completed],'HISTORY',new Set()),[...old,completed]);
  assert.deepEqual(dashboardScope([...old,completed],'fleet-new',session),[completed]);
  assert.equal(rememberGroups(session,[running.id]),session);
});
test('only active markers remain during a fleet run, including offline drones',()=>{
  const offline={...row('fleet-new-drone-2'),online:false};
  assert.deepEqual(markerRows([...old,running,offline],false,60),[running,offline]);
});
test('completion switches back to exactly 60 preview markers, not accumulated history',()=>{
  const done=Array.from({length:180},(_,i)=>row(`mission-${i}`,true));
  const preview=markerRows(done,false,60);
  assert.equal(preview.length,60);
  assert.deepEqual(preview,markerRows([],false,60));
  assert.ok(preview.every((p,i)=>p.id===`preview-${i}`&&p.status==='PENDING'));
});
test('preview and custom planner use exactly the same scattered launch positions as the launched fleet',()=>{
  const preview=markerRows([running],true,100);
  const homes=preview.map((p,i)=>{assert.deepEqual(p.flightPlan,planFor(i));return [p.flightPlan.homeLongitude,p.flightPlan.homeLatitude];});
  assert.ok(homes.every(inCity));
  let min=Infinity;
  for(let i=0;i<homes.length;i++)for(let j=0;j<i;j++)min=Math.min(min,distanceMeters(homes[i],homes[j]));
  assert.ok(min>=1500,`Minimum separation: ${min}`);
  console.log(`Minimum launch site separation: ${min.toFixed(1)} m`);
});
test('preview count follows user input and no terminal outcome is rendered on live map',()=>{
  assert.equal(markerRows(old,false,1).length,1);
  assert.equal(markerRows(old,false,100).length,100);
  assert.equal(markerRows([{...running,terminal:true,status:'ABORTED'}],false,20).length,20);
});
