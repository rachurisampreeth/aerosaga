// Local live integration audit. Node >=22; backend, Temporal and simulator must be running.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import {distanceMeters,destination,planFor} from '../simulator/geography.mjs';
const base=(process.env.API_URL||'http://localhost:8081').replace(/\/$/,'');
const socketURL=base.replace(/^http/,'ws')+'/ws/telemetry';
const mode=process.argv[2]||'integration';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const results=[], created=[], started=new Date().toISOString();
let current='startup',socket,closed=false,reconnects=0,latest=null,wsError=null,stop=false,timer;
const observed=new Map();
const phases=['TAKEOFF','NAVIGATE','DROP','RETURN'];
function connect(){
  if(stop)return;
  socket=new WebSocket(socketURL);
  socket.addEventListener('open',()=>{closed=false;});
  socket.addEventListener('close',()=>{closed=true;if(!stop){reconnects++;timer=setTimeout(connect,700);}});
  socket.addEventListener('message',event=>{
    try{
      const data=JSON.parse(event.data);
      assert.equal(data.type,'snapshot');assert.equal(typeof data.fresh,'boolean');
      assert.ok(Array.isArray(data.missions)&&Array.isArray(data.positions));assert.ok(Number.isFinite(data.serverTime));
      latest=data;if(!data.fresh)return;
      const gps=new Map(data.positions.map(p=>[p.id,p]));
      for(const s of data.missions){
        if(!created.some(id=>s.id===id||s.id.startsWith(id+'-drone-')))continue;
        assert.ok(s.steps&&phases.every(p=>typeof s.steps[p]==='string'));
        const entry=observed.get(s.id)||{phases:new Set(),samples:new Map(),terminal:false};
        entry.phases.add(s.phase);entry.terminal=s.terminal;observed.set(s.id,entry);
        const p=gps.get(s.id);
        if(!p||!s.online||s.terminal||data.serverTime-p.timestamp>6000||!phases.includes(s.phase)||s.status==='PAUSED_OFFLINE')continue;
        assert.ok([p.latitude,p.longitude,p.altitude,p.timestamp].every(Number.isFinite));
        if(['TAKEOFF','DROP'].includes(s.phase) && (!s.phaseStartedAt || p.timestamp<s.phaseStartedAt+2500 || p.timestamp>s.phaseStartedAt+s.remainingMs-1500))continue;
        const track=entry.samples.get(s.phase)||{first:p,last:p,count:0,range:0};
        if(p.timestamp>track.last.timestamp||track.count===0){track.last=p;track.count++;track.range=Math.max(track.range,distanceMeters([track.first.longitude,track.first.latitude],[p.longitude,p.latitude]));}
        entry.samples.set(s.phase,track);
      }
    }catch(e){wsError=e;}
  });
}
async function request(path,body,expected){
  const r=await fetch(base+path,{...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
  if(expected!==undefined)assert.equal(r.status,expected,`${path}: expected HTTP ${expected}, got ${r.status}`);
  else if(!r.ok)throw Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
async function until(label,fn,ms=90000){
  let last;const deadline=Date.now()+ms;
  while(Date.now()<deadline){if(wsError)throw wsError;try{const x=await fn();if(x)return x;}catch(e){last=e.message;}await sleep(700);}
  throw Error(`${label}: timed out${last?' ('+last+')':''}`);
}
async function check(name,fn){current=name;console.log(`\nRUN ${name}`);const t=Date.now();const detail=await fn();results.push({name,status:'PASS',seconds:(Date.now()-t)/1000,detail});console.log(`PASS ${name}`,detail??'');}
const state=id=>request('/api/missions/'+id+'/state');
const signal=(id,name,body)=>request('/api/missions/'+id+'/'+name,body,202);
async function launch(body, fleet=false){const {id}=await request(fleet?'/api/fleets':'/api/missions',body,202);assert.ok(id);created.push(id);console.log('Workflow ID:',id);return id;}
async function finish(id,status,timeout=180000){const s=await until(`terminal ${id}`,async()=>{const x=await state(id);return x.terminal?x:null;},timeout);assert.equal(s.status,status);assert.equal(s.steps.RETURN,'COMPLETED');return s;}
const onPhase=(id,phase)=>until(phase,async()=>{const s=await state(id);return s.phase===phase&&!s.terminal&&s.status==='RUNNING'?s:null;},700000);
async function fresh(){await until('healthy backend',async()=>{const h=await request('/api/health');return h.temporalFresh&&h.status==='UP';},90000);await until('WebSocket snapshot',()=>latest?.fresh&&Date.now()-latest.serverTime<5000,30000);}
async function fleetTest(numbers,count){
  // 20-second stages allow enough real simulator/WS samples at scale.
  const id=await launch({count,secondsPerStep:20,failDrop:false,...(numbers?{droneNumbers:numbers}:{})},true);
  const ids=(numbers||Array.from({length:count},(_,i)=>i+1)).map(n=>id+'-drone-'+n);
  await until('fleet all GPS moving',()=>ids.every(id=>{const t=observed.get(id)?.samples.get('NAVIGATE');return t&&t.count>=2&&t.range>10;}),150000);
  const done=await until('fleet terminal states',async()=>{const data=await request('/api/missions');const rows=data.missions.filter(m=>ids.includes(m.id));return rows.length===count&&rows.every(m=>m.terminal)?rows:null;},240000);
  assert.ok(done.every(m=>m.status==='COMPLETED'&&phases.every(p=>m.steps[p]==='COMPLETED')));
  // Observed movement is checked independently of the final workflow result.
  let returning=0;for(const id of ids){const t=observed.get(id)?.samples.get('RETURN');if(t&&t.count>=2&&t.range>10)returning++;}
  assert.equal(returning,count,'Every drone must provide moving RETURN telemetry');
  return {completed:count,navigateMoving:count,returnMoving:returning};
}
async function integration(){
  await check('HTTP validation and WebSocket JSON contract',async()=>{
    await request('/api/missions',{secondsPerStep:0,failDrop:false},400);
    await request('/api/fleets',{droneNumbers:[1,1],secondsPerStep:2},400);
    await request('/api/fleets',{count:3,droneNumbers:[1,4],secondsPerStep:2},400);
    await request('/api/telemetry',[{id:'invalid',latitude:100,longitude:78,altitude:0,timestamp:Date.now()}],400);
    assert.equal(latest.type,'snapshot');return 'Invalid requests rejected; valid snapshot received';
  });
  await check('Normal mission, state endpoint, GPS and four DAG phases',async()=>{
    const id=await launch({secondsPerStep:15,failDrop:false});
    const nav=await onPhase(id,'NAVIGATE');assert.equal(nav.steps.TAKEOFF,'COMPLETED');
    const legacy=await request('/api/missions/'+id);assert.equal(legacy.id,nav.id);
    const final=await finish(id,'COMPLETED');assert.ok(phases.every(p=>final.steps[p]==='COMPLETED'));
const seen = observed.get(id);
assert.ok(seen, 'No WebSocket observations received');

console.log('Expected phases:', phases);
console.log('Observed phases:', [...seen.phases]);

const missing = phases.filter(p => !seen.phases.has(p));

console.log('Missing phases:', missing);

for (const [phase, track] of seen.samples) {
    console.log(
        phase,
        'GPS samples:', track.count,
        'Distance:', track.range.toFixed(2), 'm'
    );
}

assert.equal(
    missing.length,
    0,
    'Missing WebSocket phases: ' + missing.join(', ')
);
    for(const p of ['NAVIGATE','RETURN']){const t=seen.samples.get(p);assert.ok(t&&t.count>=2&&t.range>10,p+' did not move');}
    // Stationary-phase tracks omit transition samples to avoid clock/state boundary races.
    for(const p of ['TAKEOFF','DROP']){const t=seen.samples.get(p);assert.ok(t&&t.count>=2,p+' lacks samples');assert.ok(t.range<2,p+' moved horizontally: '+t.range+' m');}
    return Object.fromEntries([...seen.samples].map(([p,t])=>[p,{samples:t.count,observedDisplacementM:Math.round(t.range)}]));
  });
  await check('Saga drop failure compensation',async()=>{const id=await launch({secondsPerStep:4,failDrop:true});const s=await finish(id,'COMPENSATED');assert.equal(s.steps.DROP,'FAILED');return s.status;});
  await check('Offline pause and resume',async()=>{const id=await launch({secondsPerStep:12,failDrop:false});await onPhase(id,'NAVIGATE');await signal(id,'connection',{online:false});const p=await until('paused',async()=>{const s=await state(id);return s.status==='PAUSED_OFFLINE'?s:null;});await sleep(6000);const q=await state(id);assert.equal(q.phase,p.phase);assert.equal(q.remainingMs,p.remainingMs);assert.equal(q.online,false);await signal(id,'connection',{online:true});return (await finish(id,'COMPLETED')).status;});
  await check('Emergency abort',async()=>{const id=await launch({secondsPerStep:10,failDrop:false});await onPhase(id,'NAVIGATE');await signal(id,'abort',{});return (await finish(id,'ABORTED')).status;});
  await check('Low battery',async()=>{const id=await launch({secondsPerStep:10,failDrop:false});await onPhase(id,'NAVIGATE');await signal(id,'battery',{percent:15});const s=await finish(id,'LOW_BATTERY_RETURNED');assert.equal(s.battery,15);return s.status;});
  await check('Custom drop and real duration',async()=>{const home=planFor(0);const [lon,lat]=destination([home.homeLongitude,home.homeLatitude],0,150);const plan={...home,dropLongitude:lon,dropLatitude:lat};const id=await launch({secondsPerStep:8,failDrop:false,flightPlan:plan});const s=await finish(id,'COMPLETED');assert.deepEqual(s.flightPlan,plan);assert.ok(s.navigationDurationMs>=9000&&s.navigationDurationMs<=10000);return {navigationMs:s.navigationDurationMs};});
  await check('10 selected drones and live GPS',()=>fleetTest([1,4,9,13,21,32,47,59,77,99],10));
  await check('60 concurrent drones and live GPS',()=>fleetTest(null,60));
}
async function resilience(){
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{await check('Worker kill/restart and WebSocket reconnection',async()=>{
    const id=await launch({secondsPerStep:150,failDrop:false});console.log('Four 150-second stages. Wait for NAVIGATE before killing the backend.');
    const before=await onPhase(id,'NAVIGATE');console.log('NAVIGATE:',before.phaseStartedAt,'duration:',before.phaseDurationMs,'workflow:',id);
    console.log('In a different PowerShell terminal, verify the listener PID is Java, then stop that Java process with Stop-Process -Force. Leave Temporal, PostgreSQL and the simulator running.');
    const disconnectCount=reconnects;
    await rl.question('After killing the backend, press Enter here (do NOT restart it yet): ');
    await until('backend unavailable',async()=>{try{await request('/api/health');return false;}catch{return true;}},15000);
    await until('WebSocket disconnected',()=>closed||reconnects>disconnectCount,15000);
    await sleep(15000);
    await rl.question('Restart the backend with mvn spring-boot:run in its terminal, then press Enter here: ');
    await fresh();assert.ok(reconnects>disconnectCount);
    const after=await state(id);assert.equal(after.id,before.id);assert.equal(after.steps.TAKEOFF,'COMPLETED');
    assert.ok(['NAVIGATE','DROP','RETURN'].includes(after.phase)||after.terminal);
    if(after.phase==='NAVIGATE')assert.equal(after.phaseStartedAt,before.phaseStartedAt,'Navigation timer restarted');
    const s=await finish(id,'COMPLETED',700000);assert.ok(phases.every(p=>s.steps[p]==='COMPLETED'));
    return {id,reconnects,phaseBefore:before.phase,phaseAfter:after.phase,status:s.status};
  });}finally{rl.close();}
}
async function longNav(){await check('Actual ten-minute navigation',async()=>{
  const home=planFor(0),[lon,lat]=destination([home.homeLongitude,home.homeLatitude],Math.PI/2,9990);
  const id=await launch({secondsPerStep:5,failDrop:false,flightPlan:{...home,dropLongitude:lon,dropLatitude:lat}});
  const s=await onPhase(id,'NAVIGATE');assert.equal(s.navigationDurationMs,600000);console.log('Inspect pending NavigationHeartbeat in Temporal UI now; this is a real 600-second navigation leg. Full mission includes return.');
  const final=await finish(id,'COMPLETED',1350000);return {navigationMs:final.navigationDurationMs,status:final.status};
});}
try{
  if(!['integration','resilience','long-nav'].includes(mode))throw Error('Mode must be integration, resilience or long-nav');
  connect();await check('Preflight health and fresh WebSocket',fresh);
  if(mode==='integration')await integration();else if(mode==='resilience')await resilience();else await longNav();
}catch(e){console.error('FAIL',current,e);results.push({name:current,status:'FAIL',error:String(e)});process.exitCode=1;}
finally{stop=true;clearTimeout(timer);socket?.close();const path=`audit-${mode}-${started.replace(/[:.]/g,'-')}.json`;writeFileSync(path,JSON.stringify({mode,started,ended:new Date().toISOString(),results,created},null,2));console.log(`\nSaved actual test results to ${path}. ${results.filter(r=>r.status==='PASS').length} passed. No workflows or volumes deleted.`);}
