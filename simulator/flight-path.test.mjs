import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightPath} from './flight-path.mjs';
import {EARTH_RADIUS_M, HUB, homeFor, plannedHome, planFor, routeEstimate, inCity, validateDrop, droneNumberFor, fleetRadiusMeters, routeFor} from './geography.mjs';
import {homeFor as frontendHome, plannedHome as frontendPlannedHome, fleetRadiusMeters as frontendRadius} from '../frontend/src/flight-geography.mjs';
const start=100000, rad=Math.PI/180;
const state=(id,phase,duration=30000,extra={})=>({id,phase,phaseStartedAt:start,phaseDurationMs:duration,remainingMs:duration,online:true,terminal:false,steps:{},...extra});
const xy=p=>[p.longitude,p.latitude];
function meters(a,b){
  const dLat=(b[1]-a[1])*rad,dLon=(b[0]-a[0])*rad;
  const x=Math.sin(dLat/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLon/2)**2;
  return 2*EARTH_RADIUS_M*Math.asin(Math.min(1,Math.sqrt(x)));
}
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
const done={TAKEOFF:'COMPLETED',NAVIGATE:'COMPLETED',DROP:'COMPLETED'};
test('60 drones: stationary horizontal takeoff/drop, actual 40–80 km/h on both travel legs, continuous endpoints and landing',()=>{
  const point=createFlightPath();
  for(let i=1;i<=60;i++){
    const id=`fleet-test-drone-${i}`, speed=routeFor(id).speedKph;
    assert.ok(speed>=40&&speed<=80);
    const takeoff=state(id,'TAKEOFF');
    const h=point(takeoff,start), hm=point(takeoff,start+15000), he=point(takeoff,start+30000);
    assert.deepEqual(xy(h),xy(hm));assert.deepEqual(xy(h),xy(he));
    near(h.altitude,0);near(hm.altitude,30);near(he.altitude,60);
    const nav=state(id,'NAVIGATE');const n0=point(nav,start);
    assert.deepEqual(xy(he),xy(n0));near(n0.altitude,he.altitude);
    let previous=n0;
    for(let j=1;j<=30;j++){
      const p=point(nav,start+j*1000);near(meters(xy(previous),xy(p))*3.6,speed,1e-5);near(p.altitude,60);previous=p;
    }
    const end=previous;
    near(meters(xy(h),xy(end)),speed/3.6*30,1e-5);
    const drop=state(id,'DROP');const d0=point(drop,start), dm=point(drop,start+15000), de=point(drop,start+30000);
    assert.deepEqual(xy(end),xy(d0));assert.deepEqual(xy(d0),xy(dm));assert.deepEqual(xy(dm),xy(de));near(de.altitude,10);
    const ret=state(id,'RETURN',30000,{steps:done});const r0=point(ret,start);
    assert.deepEqual(xy(de),xy(r0));near(de.altitude,r0.altitude);previous=r0;
    for(let j=1;j<=30;j++){
      const p=point(ret,start+j*1000);near(meters(xy(previous),xy(p))*3.6,speed,1e-5);previous=p;
    }
    assert.deepEqual(xy(previous),xy(h));near(previous.altitude,0);
    assert.deepEqual(xy(point({...ret,terminal:true,status:'COMPLETED'},start+31000)),xy(h));
  }
});
test('duration scales true distance, not speed; 2, 60, 150 and 1800-second missions',()=>{
  const point=createFlightPath();
  for(const duration of [2000,60000,150000,1800000]){
    const id=`mission-${duration}`, nav=state(id,'NAVIGATE',duration);
    const a=point(nav,start),b=point(nav,start+duration);
    near(meters(xy(a),xy(b)),routeFor(id).speedKph/3.6*duration/1000,1e-5);
    const h=point(state(id,'TAKEOFF',duration),start+duration);
    assert.ok(h.altitude<=60&&h.altitude<=duration/1000*2);
  }
});
test('disconnect holds position; resume uses durable remaining time; early abort returns without excess speed',()=>{
  const point=createFlightPath(), id='mission-abort';
  const before=point(state(id,'NAVIGATE'),start+12000);
  const paused=point(state(id,'NAVIGATE',30000,{online:false,remainingMs:18000,phaseStartedAt:0}),start+50000);
  assert.deepEqual(xy(before),xy(paused));
  const resumed=point(state(id,'NAVIGATE',30000,{remainingMs:18000,phaseStartedAt:start+50000}),start+50000);
  assert.deepEqual(xy(before),xy(resumed));
  const ret=state(id,'RETURN',30000,{steps:{TAKEOFF:'COMPLETED',NAVIGATE:'INTERRUPTED'}});
  const r0=point(ret,start);assert.deepEqual(xy(r0),xy(resumed));near(r0.altitude,resumed.altitude);
  const r1=point(ret,start+1000);near(meters(xy(r0),xy(r1))*3.6,routeFor(id).speedKph,1e-5);
  const landed=point(ret,start+12000), parked=point(ret,start+30000);
  assert.deepEqual(xy(landed),homeFor(id));assert.deepEqual(xy(parked),homeFor(id));near(parked.altitude,0);
});
test('aborted takeoff has no horizontal movement; completed navigation still returns from delivery even after missed samples',()=>{
  const point=createFlightPath(), id='abort-takeoff';
  const a=point(state(id,'TAKEOFF'),start+10000);
  const r=state(id,'RETURN',30000,{steps:{TAKEOFF:'INTERRUPTED'}});
  assert.deepEqual(xy(point(r,start)),xy(a));assert.deepEqual(xy(point(r,start+15000)),xy(a));
  const id2='missed-drop';const nav=state(id2,'NAVIGATE');point(nav,start+10000);
  const ret=state(id2,'RETURN',30000,{steps:done});
  near(meters(homeFor(id2),xy(point(ret,start))),routeFor(id2).speedKph/3.6*30);
});
test('100 scattered, repeatable launch sites; no clusters, frontend and simulator agree',()=>{
  const homes=[];
  for(let i=0;i<100;i++){
    const home=plannedHome(i), id=`fleet-new-drone-${i+1}`, plan=planFor(i);
    assert.ok(inCity(home));assert.deepEqual(home,frontendPlannedHome(i));
    assert.deepEqual(home,homeFor(id,plan));assert.deepEqual(home,frontendHome(id,plan));
    assert.deepEqual(home,homeFor(`preview-${i}`));
    assert.ok(!homes.some(p=>meters(p,home)<1500),'launch points separated by at least 1.5 km');
    homes.push(home);
  }
  const first=homes.slice(0,60),lat=first.map(p=>p[1]),lon=first.map(p=>p[0]);
  assert.ok(Math.max(...lat)-Math.min(...lat)>.20);assert.ok(Math.max(...lon)-Math.min(...lon)>.25);
  for(const p of homes)assert.ok(meters(HUB,p)<fleetRadiusMeters(30));
  assert.equal(fleetRadiusMeters(30),frontendRadius(30));
});
test('custom coordinates control actual destination and duration; fixed phase positions, realistic speeds and exact return',()=>{
  const point=createFlightPath();
  for(let i=0;i<60;i++){
    const id=`fleet-custom-drone-${i+1}`,home=plannedHome(i),target=plannedHome((i+31)%100);
    const plan=planFor(i,target),estimate=routeEstimate(home,target),ms=estimate.seconds*1000;
    assert.equal(validateDrop(home,target),'');assert.ok(estimate.speedKph>=40&&estimate.speedKph<=80);
    const spec={flightPlan:plan,navigationDurationMs:ms,secondsPerStep:30};
    const tk=state(id,'TAKEOFF',30000,spec);assert.deepEqual(xy(point(tk,start)),home);assert.deepEqual(xy(point(tk,start+30000)),home);
    const nav=state(id,'NAVIGATE',ms,spec),a=point(nav,start),b=point(nav,start+1000);
    near(meters(xy(a),xy(b))*3.6,estimate.speedKph,1e-5);
    assert.deepEqual(xy(point(nav,start+ms)),target);
    const drop=state(id,'DROP',30000,spec);assert.deepEqual(xy(point(drop,start)),target);assert.deepEqual(xy(point(drop,start+30000)),target);
    const ret=state(id,'RETURN',ms,{...spec,steps:done,navigationElapsedMs:ms});assert.deepEqual(xy(point(ret,start)),target);
    near(meters(target,xy(point(ret,start+1000)))*3.6,estimate.speedKph,1e-5);
    assert.deepEqual(xy(point(ret,start+ms)),home);assert.equal(point(ret,start+ms).altitude,0);
    assert.equal(droneNumberFor('mission-single',plan),i+1);
  }
});
test('custom interrupted return uses durable progress after simulator restart; pause/resume stays within speed',()=>{
  const id='mission-interrupted',home=plannedHome(0),target=plannedHome(50),plan=planFor(0,target),ms=routeEstimate(home,target).seconds*1000;
  const spec={flightPlan:plan,navigationDurationMs:ms,secondsPerStep:30};const point=createFlightPath();
  const nav=state(id,'NAVIGATE',ms,spec),before=point(nav,start+12000);
  assert.deepEqual(xy(before),xy(point({...nav,online:false,remainingMs:ms-12000,phaseStartedAt:0},start+50000)));
  const ret=state(id,'RETURN',ms,{...spec,steps:{NAVIGATE:'INTERRUPTED'},navigationElapsedMs:12000});
  const restarted=createFlightPath();assert.deepEqual(xy(restarted(ret,start)),xy(before));assert.deepEqual(xy(restarted(ret,start+12000)),home);
});
test('invalid locations rejected; legacy routes and automatic durations preserved',()=>{
  const h=plannedHome(0);assert.ok(validateDrop(h,h));assert.ok(validateDrop(h,[0,0]));assert.ok(validateDrop(h,[NaN,17.4]));
  for(const i of [0,20,59]){const id=`fleet-auto-drone-${i+1}`,plan=planFor(i),route=routeFor(id,plan);assert.equal(route.drop,null);assert.ok(route.speedKph>=40&&route.speedKph<=80);const p=createFlightPath();const st=state(id,'NAVIGATE',60000,{flightPlan:plan,navigationDurationMs:60000,secondsPerStep:60});near(meters(route.home,xy(p(st,start+60000))),route.speedKph/3.6*60);}
});
