// Node 20+. Poll authoritative workflow state and publish simulated GPS to Spring Boot.
import {createFlightPath} from './flight-path.mjs';
const api=(process.env.API_URL||'http://localhost:8081').replace(/\/$/,'');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const point=createFlightPath();
let states=[],lastRead=0,lastLog=0;
console.log(`AeroSaga live GPS simulator: ${api}. Start a mission in the dashboard. Ctrl+C to stop.`);
while(true){
  try{
    if(Date.now()-lastRead>700){
      const res=await fetch(`${api}/api/missions`,{signal:AbortSignal.timeout(4000)});
      if(!res.ok)throw Error(`GET /api/missions: HTTP ${res.status}`);
      const data=await res.json();
      if(!data.fresh)throw Error('Temporal state is stale; holding GPS until synchronization recovers');
      if(!Array.isArray(data.missions))throw Error('Invalid mission snapshot');
      states=data.missions;lastRead=Date.now();
    }
    const pings=states.filter(s=>s.online).map(s=>point(s));
    let accepted=0;
    for(let i=0;i<pings.length;i+=100){
      const batch=pings.slice(i,i+100);
      const res=await fetch(`${api}/api/telemetry`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(batch),signal:AbortSignal.timeout(4000)});
      if(!res.ok)throw Error(`POST /api/telemetry: HTTP ${res.status}`);
      const reply=await res.json();
      if(reply.accepted!==batch.length)throw Error(`Gateway accepted ${reply.accepted} of ${batch.length} GPS pings`);
      accepted+=reply.accepted;
    }
    if(Date.now()-lastLog>3000){
      const active=states.filter(s=>!s.terminal), sample=active.find(s=>s.online), gps=sample&&pings.find(p=>p.id===sample.id);
      console.log(`${accepted} GPS accepted | ${active.length} active | ${active.filter(s=>!s.online).length} offline`+(gps?` | ${sample.id} ${sample.phase}: ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}, ${Math.round(gps.altitude)} m`:active.length?' | Waiting for online drones':' | No active missions; parked'));
      lastLog=Date.now();
    }
  }catch(e){if(Date.now()-lastLog>3000){console.log(`Waiting for backend: ${e.message}`);lastLog=Date.now();}lastRead=0;}
  await delay(350);
}
