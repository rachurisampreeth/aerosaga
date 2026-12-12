import React,{useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Globe from './Globe';
import useTelemetry from './useTelemetry';
import {request} from './api';
import './style.css';
import {activeOnly,dashboardScope,missionGroup,rememberGroups} from './fleet-view.mjs';
import {planFor,plannedHome,routeEstimate,validateDrop,customDrop,droneNumberFor} from './flight-geography.mjs';
const STEPS=['TAKEOFF','NAVIGATE','DROP','RETURN'];
const labels={TAKEOFF:'Takeoff',NAVIGATE:'Navigate',DROP:'Drop package',RETURN:'Return to base'};
const human=s=>String(s||'Not available').replaceAll('_',' ');
const short=(id,plan)=>id?.includes('-drone-')||plan?'Drone '+droneNumberFor(id,plan):'Mission '+id?.slice(8,16);
function App(){
  const {link,snapshot}=useTelemetry();const [selection,select]=useState(''),[count,setCount]=useState(60),[seconds,setSeconds]=useState(15),[fail,setFail]=useState(false),[filter,setFilter]=useState('ALL'),[fleet,setFleet]=useState('ALL'),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
  const [planning,setPlanning]=useState(false),[planSlot,setPlanSlot]=useState(0),[pickingDrop,setPickingDrop]=useState(false),[drafts,setDrafts]=useState({}),[planError,setPlanError]=useState('');
  const [sessionGroups,setSessionGroups]=useState(()=>new Set());
  const planCount=Math.max(1,Math.min(100,Math.floor(Number(count)||1)));
  const slot=Math.min(planSlot,planCount-1), plannedDrop=drafts[slot], launchHome=plannedHome(slot);
  const estimate=plannedDrop?routeEstimate(launchHome,plannedDrop):null;
  const assigned=Object.keys(drafts).filter(n=>Number(n)<planCount).length;
  function chooseSlot(i){setPlanSlot(i);setPlanning(true);setPickingDrop(false);setPlanError('');}
  function chooseDrop(coords){const problem=validateDrop(launchHome,coords);if(problem){setPlanError(problem);return;}setDrafts(prev=>({...prev,[slot]:coords}));setPickingDrop(false);setPlanError('');}
  function clearDrop(){setDrafts(prev=>{const next={...prev};delete next[slot];return next;});setPickingDrop(false);setPlanError('');}
  const missions=snapshot.missions,live=link==='CONNECTED'&&snapshot.fresh;
  useEffect(()=>{setSessionGroups(prev=>rememberGroups(prev,activeOnly(missions).map(m=>m.id)));},[missions]);
  const currentMissions=useMemo(()=>dashboardScope(missions,'ALL',sessionGroups),[missions,sessionGroups]);
  const groups=useMemo(()=>[...new Set(currentMissions.map(m=>missionGroup(m.id)))],[currentMissions]);
  const scoped=useMemo(()=>dashboardScope(missions,fleet,sessionGroups),[missions,fleet,sessionGroups]);
  const activeMissions=useMemo(()=>activeOnly(scoped),[scoped]);
  const visible=scoped.filter(m=>filter==='ALL'||(filter==='ACTIVE'&&!m.terminal)||(filter==='OFFLINE'&&!m.online&&!m.terminal)||(filter==='DONE'&&m.terminal));
  const state=scoped.find(s=>s.id===selection);const gps=snapshot.positions.find(p=>p.id===selection);
  useEffect(()=>{if(scoped.length&&!scoped.some(s=>s.id===selection))select((scoped.find(s=>!s.terminal)||scoped[0]).id);else if(!scoped.length&&(fleet==='ALL'||fleet==='HISTORY'))select('');},[scoped,selection,fleet]);
  async function perform(fn,message){setBusy(true);setError('');setNotice('');try{const result=await fn();setNotice(message(result));return result;}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function start(multi){
    const n=Number(count),duration=Number(seconds);
    if(!Number.isInteger(duration)||duration<2||duration>1800||(multi&&(!Number.isInteger(n)||n<1||n>100))){setError('Enter 1–100 drones and 2–1800 seconds per step.');return;}
    if(pickingDrop){setPlanError('Finish choosing the drop point or cancel selection before launch.');return;}
    const body={secondsPerStep:duration,failDrop:fail};
    if(multi){body.count=n;body.flightPlans=Object.fromEntries(Array.from({length:n},(_,i)=>[i+1,planFor(i,drafts[i])]));}
    else body.flightPlan=planFor(slot,drafts[slot]);
    const result=await perform(()=>request(multi?'/api/fleets':'/api/missions',body),r=>'Accepted: '+r.id+' · awaiting Temporal visibility');
    if(result){setSessionGroups(prev=>rememberGroups(prev,[result.id]));setFilter('ALL');setFleet(result.id);select(multi?result.id+'-drone-1':result.id);setPlanning(false);setPickingDrop(false);setDrafts({});setPlanError('');}
  }
  const signal=(path,body)=>perform(()=>request('/api/missions/'+encodeURIComponent(selection)+'/'+path,body),()=> 'Signal accepted. Waiting for durable workflow state…');
  const stats=[['Tracked missions',scoped.length],['Online missions',scoped.filter(s=>!s.terminal&&s.online).length],['Offline',scoped.filter(s=>!s.online&&!s.terminal).length],['Finished',scoped.filter(s=>s.terminal).length]];
  const canControl=live&&state&&!state.terminal&&!busy;
  return <main><header><div className="brand"><img className="brand-icon" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" aria-hidden="true"/><div><h1>AeroSaga <span>Mission control</span></h1><p>Autonomous drone fleet and mission monitoring</p></div></div><div className="connections"><span className={live?'connection good':'connection warn'}>Temporal {live?'synced':'stale'}</span><span className={link==='CONNECTED'?'connection good':'connection warn'}>WebSocket {human(link)}</span><a href="http://localhost:8233" target="_blank" rel="noreferrer">Temporal UI</a></div></header>
  <div className="workspace"><section className="map-card"><div className="card-title"><h2>Fleet map</h2><span>{live?'Workflow state synced':'Last known state (reconnecting)'}</span></div><Globe missions={activeMissions} positions={snapshot.positions} selected={selection} onSelect={select} live={live}
    planning={planning} previewCount={planCount} planningSelected={'preview-'+slot} onPreviewSelect={chooseSlot}
    pickingDrop={pickingDrop} onDropPick={chooseDrop} drafts={drafts}/></section>
  <aside className="side"><section className="panel"><h2>Launch mission</h2><div className="inputs"><label>Drones<input type="number" min="1" max="100" value={count} onChange={e=>setCount(e.target.value)}/></label><label>Seconds per step<input type="number" min="2" max="1800" value={seconds} onChange={e=>setSeconds(e.target.value)}/></label></div><div className="route-planner">
    <div className="route-planner-head"><b>Delivery locations</b><button type="button" onClick={()=>{setPlanning(v=>!v);setPickingDrop(false);setPlanError('');}}>{planning?'Close planner':'Plan drop locations'}</button></div>
    <p className="hint">{assigned} of {planCount} drones have custom drop points. Others use automatic routes.</p>
    {planning&&<><label>Drone to configure<select value={slot} onChange={e=>chooseSlot(Number(e.target.value))}>{Array.from({length:planCount},(_,i)=><option key={i} value={i}>Drone {i+1}{drafts[i]?' (custom drop)':''}</option>)}</select></label>
    <p className="hint">Launch: {launchHome[1].toFixed(5)}, {launchHome[0].toFixed(5)}</p>
    <div className="buttons"><button type="button" className={pickingDrop?'primary':''} onClick={()=>{setPickingDrop(v=>!v);setPlanError('');}}>{pickingDrop?'Cancel map selection':'Pick drop on map'}</button><button type="button" disabled={!plannedDrop} onClick={clearDrop}>Use automatic</button></div>
    {pickingDrop&&<p className="hint" role="status">Click the desired delivery location on the map for Drone {slot+1}.</p>}
    {estimate&&<div className="route-estimate"><b>Drop: {plannedDrop[1].toFixed(5)}, {plannedDrop[0].toFixed(5)}</b><span>{(estimate.metres/1000).toFixed(2)} km one way · {estimate.speedKph.toFixed(1)} km/h</span><span>Travel per leg: {Math.floor(estimate.seconds/60)}m {estimate.seconds%60}s</span><span>Mission: {2*estimate.seconds+2*(Number(seconds)||0)}s plus activity overhead</span></div>}
    <p className="hint">Custom travel time is based on distance. Takeoff and drop retain the configured step time. Single launch uses Drone {slot+1}'s route. Routes are fixed once launched. Drafts clear after a successful launch.</p>
    {planError&&<p className="error" role="alert">{planError}</p>}</>}
    </div><label className="check"><input type="checkbox" checked={fail} onChange={e=>setFail(e.target.checked)}/>Force drop failure</label><div className="buttons"><button disabled={!live||busy||pickingDrop} onClick={()=>start(false)}>Launch single</button><button className="primary" disabled={!live||busy||pickingDrop} onClick={()=>start(true)}>Launch fleet</button></div><p className="hint">Automatic routes: use 150 seconds per step for a 10-minute resiliency demo.</p></section>
  <section className="panel"><h2>Mission directory</h2><select value={fleet} onChange={e=>{setFleet(e.target.value);setFilter('ALL');select('');}}><option value="ALL">Current session / active missions</option><option value="HISTORY">Completed mission history</option>{fleet!=='ALL'&&fleet!=='HISTORY'&&!groups.includes(fleet)&&<option value={fleet}>New launch (waiting)</option>}{groups.map(g=><option key={g} value={g}>{g.startsWith('fleet-')?'Fleet '+g.slice(6,14):short(g)}</option>)}</select><p className="hint">Completed missions are kept in history, not on the live map.</p><div className="tabs">{['ALL','ACTIVE','OFFLINE','DONE'].map(f=><button className={f===filter?'chosen':''} key={f} onClick={()=>setFilter(f)}>{f}</button>)}</div><div className="directory">{visible.map(m=><button key={m.id} className={'drone-row '+(m.id===selection?'selected':'')} onClick={()=>select(m.id)}><span><b>{short(m.id,m.flightPlan)}</b><small>{m.id.slice(0,14)}</small></span><span className={'status '+m.status}>{human(m.status)}</span></button>)}{!visible.length&&<p className="hint">No missions in this view.</p>}</div></section>
  <section className="details panel"><div className="card-title"><h2>Mission steps (DAG) {state&&<span> / {short(state.id,state.flightPlan)}</span>}</h2>{state&&<span className={'status '+state.status}>{human(state.status)}</span>}</div>{!state?<p className="hint">Start or select a mission to inspect its durable execution state.</p>:<><div className="idline">{state.id}</div><div className="dag">{STEPS.map((step,i)=><React.Fragment key={step}>{i>0&&<span className="arrow">→</span>}<div className={'node '+state.steps[step]}><small>0{i+1}</small><b>{labels[step]}</b><span>{human(state.steps[step])}</span></div></React.Fragment>)}</div><div className="meta"><span>Battery <b>{state.battery}%</b></span><span>Connection <b>{state.online?'Online':'Offline'}</b></span><span>GPS <b>{gps?`${gps.latitude.toFixed(4)}, ${gps.longitude.toFixed(4)}`:'Awaiting telemetry'}</b></span><span>Reason <b>{human(state.reason)}</b></span>{customDrop(state.flightPlan)&&<span>Drop <b>{state.flightPlan.dropLatitude.toFixed(5)}, {state.flightPlan.dropLongitude.toFixed(5)}</b></span>}</div><div className="controls"><button disabled={!canControl} onClick={()=>signal('connection',{online:!state.online})}>{state.online?'Simulate disconnect':'Reconnect drone'}</button><button disabled={!canControl} onClick={()=>signal('battery',{percent:15})}>Low battery (15%)</button><button className="danger" disabled={!canControl} onClick={()=>signal('abort',{})}>Emergency abort</button></div>{!live&&<p className="hint">Controls are disabled while the workflow state is stale.</p>}</>}{notice&&<p className="notice" role="status">{notice}</p>}{error&&<p className="error" role="alert">{error}</p>}</section></aside></div>
  <section className="metrics">{stats.map(([name,value])=><div className="metric" key={name}><small>{name}</small><strong>{String(value)}</strong></div>)}</section></main>;
}
createRoot(document.getElementById('root')).render(<App/>);
