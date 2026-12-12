// Tests a RUNNING real Temporal cluster and Spring server. Creates 65 missions.
import assert from 'node:assert/strict';
const base=process.env.API_URL||'http://localhost:8081';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(path,body){const res=await fetch(base+path,{...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error(`${path}: ${res.status} ${await res.text()}`);return res.json();}
async function until(fn,ms=90000){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await sleep(500);}throw Error('Timeout: '+JSON.stringify(last));}
const state=id=>call('/api/missions/'+id);
const signal=(id,name,body)=>call('/api/missions/'+id+'/'+name,body);
const start=async(sec=3,failDrop=false)=>(await call('/api/missions',{secondsPerStep:sec,failDrop})).id;
async function finish(id,status){const s=await until(async()=>{const s=await state(id);return s.terminal?s:null;});assert.equal(s.status,status);assert.equal(s.steps.RETURN,'COMPLETED');return s;}
await until(async()=> (await call('/api/health')).temporalFresh,60000);
const normal=await start();await finish(normal,'COMPLETED');console.log('PASS normal');
const failure=await start(3,true);assert.equal((await finish(failure,'COMPENSATED')).steps.DROP,'FAILED');console.log('PASS compensation');
const offline=await start(5);await until(async()=> (await state(offline)).phase==='TAKEOFF');await signal(offline,'connection',{online:false});const paused=await until(async()=>{const s=await state(offline);return s.status==='PAUSED_OFFLINE'?s:null;});await sleep(6000);const later=await state(offline);assert.equal(later.phase,paused.phase);assert.equal(later.remainingMs,paused.remainingMs);await signal(offline,'connection',{online:true});await finish(offline,'COMPLETED');console.log('PASS offline pause/resume');
const abort=await start(10);await until(async()=> (await state(abort)).status==='RUNNING');await signal(abort,'abort',{});await finish(abort,'ABORTED');console.log('PASS abort');
const battery=await start(10);await until(async()=> (await state(battery)).status==='RUNNING');await signal(battery,'battery',{percent:15});await finish(battery,'LOW_BATTERY_RETURNED');console.log('PASS battery');
const {id}=await call('/api/fleets',{count:60,secondsPerStep:5,failDrop:false});await until(async()=>{const {missions}=await call('/api/missions');const fleet=missions.filter(s=>s.id.startsWith(id+'-drone-'));return fleet.length===60&&fleet.every(s=>s.terminal&&s.status==='COMPLETED');},180000);console.log('PASS fleet 60/60');
console.log('All API smoke scenarios passed. Browser visuals and process-kill recovery still require the manual review checklist.');
