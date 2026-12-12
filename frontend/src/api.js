const BASE=(import.meta.env.VITE_API_URL||'http://localhost:8081').replace(/\/$/,'');
export const SOCKET=BASE.replace(/^http/,'ws')+'/ws/telemetry';
export async function request(path,body){
  const res=await fetch(BASE+path,{...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
  const data=await res.json();if(!res.ok)throw Error(data.error||`HTTP ${res.status}`);return data;
}
