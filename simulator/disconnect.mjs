// Device-side simulated network disconnect/reconnect event, independent of the browser.
const [id,seconds='15']=process.argv.slice(2);
if(!id||!Number.isFinite(Number(seconds))||Number(seconds)<1){console.error('Usage: node disconnect.mjs WORKFLOW_ID SECONDS');process.exit(1);}
const base=process.env.API_URL||'http://localhost:8081';
async function signal(online){const r=await fetch(`${base}/api/missions/${encodeURIComponent(id)}/connection`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({online}),signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error(`${r.status}: ${await r.text()}`);}
await signal(false);console.log(`${id} disconnected; no GPS pings for ${seconds}s.`);
await new Promise(r=>setTimeout(r,Number(seconds)*1000));
for(;;){try{await signal(true);console.log(`${id} reconnected. Temporal can resume.`);break;}catch(e){console.error('Reconnect failed:',e.message);await new Promise(r=>setTimeout(r,3000));}}
