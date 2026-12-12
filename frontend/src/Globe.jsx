import React, {useEffect, useRef, useState} from 'react';
import * as C from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './GlobeMap.css';
import {activeOnly,markerRows} from './fleet-view.mjs';
import {HUB, homeFor, customDrop, fleetRadiusMeters, droneNumberFor} from './flight-geography.mjs';

const colors = {RUNNING:'#176d94', PAUSED_OFFLINE:'#b36b12', RETURNING_TO_BASE:'#c24e18', COMPLETED:'#23804b', COMPENSATED:'#c24e18', ABORTED:'#b82e3b', LOW_BATTERY_RETURNED:'#b36b12', RETURN_FAILED:'#b82e3b', PENDING:'#64748b'};
const hub = C.Cartesian3.fromDegrees(...HUB, 0);
function home(id,plan) { return [...homeFor(id,plan), 0]; }
function title(id,plan) {
  if (id.startsWith('preview-')) return `Drone ${Number(id.slice(8))+1} (preview)`;
  return id.includes('-drone-') ? `Drone ${id.split('-drone-').at(-1)}` : `Drone ${droneNumberFor(id,plan)} (single mission)`;
}
function fleetCamera(v, duration=0, missions=[]) {
  // Frame all Hyderabad sectors and the longest current flight leg.
  const seconds=Math.max(30,...missions.filter(s=>!s.terminal&&!customDrop(s.flightPlan)).map(s=>(s.navigationDurationMs||s.phaseDurationMs||0)/1000));
  const radius=fleetRadiusMeters(seconds);
  v.camera.flyToBoundingSphere(new C.BoundingSphere(hub,radius), {
    offset:new C.HeadingPitchRange(0,C.Math.toRadians(-75),radius*2.2), duration
  });
}

export default function Globe({missions, positions, selected, onSelect, live, planning=false,previewCount=60,planningSelected,onPreviewSelect,pickingDrop=false,onDropPick,drafts={}}) {
  const shell=useRef(null), host=useRef(null), credits=useRef(null), viewer=useRef(null), points=useRef(null), labels=useRef(null);
  const items=useRef(new Map()), pick=useRef(onSelect), lastTick=useRef(0), planningRef=useRef({}), targets=useRef(null), targetItems=useRef(new Map());
  const [ready,setReady]=useState(false), [error,setError]=useState(''), [mapError,setMapError]=useState('');
  const [mode,setMode]=useState('streets');
  const [previewSelection,setPreviewSelection]=useState('');
  const activeMissions=activeOnly(missions);
  const showPreview=planning||!activeMissions.length;
  const activeSelection=planning?planningSelected:showPreview?previewSelection:selected;
  useEffect(()=>{setPreviewSelection('');},[showPreview]);
  useEffect(()=>{if(previewSelection&&Number(previewSelection.slice(8))>=previewCount)setPreviewSelection('');},[previewCount,previewSelection]);
  const hasFreshGps=p=>!!p&&Number.isFinite(p.longitude)&&Number.isFinite(p.latitude)&&Number.isFinite(p.altitude)&&Date.now()-p.timestamp<=6000;
  pick.current=onSelect;
  planningRef.current={planning,pickingDrop,onDropPick,onPreviewSelect};

  useEffect(()=>{
    let v, dead=false, remove, handler;
    try {
      v=new C.Viewer(host.current,{creditContainer:credits.current,creditViewport:shell.current,baseLayer:false,baseLayerPicker:false,animation:false,timeline:false,geocoder:false,homeButton:false,sceneModePicker:false,navigationHelpButton:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,terrainProvider:new C.EllipsoidTerrainProvider()});
      viewer.current=v;
      v.scene.globe.baseColor=C.Color.fromCssColorString('#8eaec1');
      v.scene.backgroundColor=C.Color.fromCssColorString('#111e2b');
      v.scene.globe.showGroundAtmosphere=true;
      // Always retain the bundled low-resolution Earth beneath the online imagery.
      C.TileMapServiceImageryProvider.fromUrl(C.buildModuleUrl('Assets/Textures/NaturalEarthII')).then(provider=>{
        if(!dead) v.imageryLayers.addImageryProvider(provider,0);
      }).catch(()=>{if(!dead)setError('Bundled Earth imagery unavailable.');});
      points.current=v.scene.primitives.add(new C.PointPrimitiveCollection());
      labels.current=v.scene.primitives.add(new C.LabelCollection());
      targets.current=v.scene.primitives.add(new C.PointPrimitiveCollection());
      fleetCamera(v);
      handler=new C.ScreenSpaceEventHandler(v.scene.canvas);
      handler.setInputAction(e=>{
        const planner=planningRef.current;
        if(planner.planning&&planner.pickingDrop){
          const ray=v.camera.getPickRay(e.position), hit=ray&&v.scene.globe.pick(ray,v.scene);
          if(hit){const p=C.Cartographic.fromCartesian(hit);planner.onDropPick?.([C.Math.toDegrees(p.longitude),C.Math.toDegrees(p.latitude)]);}
          return;
        }
        const p=v.scene.pick(e.position);
        if(typeof p?.id==='string'&&items.current.has(p.id)){
          if(p.id.startsWith('preview-')){setPreviewSelection(p.id);planner.onPreviewSelect?.(Number(p.id.slice(8)));}
          else pick.current(p.id);
        }
      },C.ScreenSpaceEventType.LEFT_CLICK);
      remove=v.scene.preRender.addEventListener(()=>{
        const now=performance.now(), dt=Math.min(100,now-(lastTick.current||now)); lastTick.current=now;
        for(const item of items.current.values()){
          // Never animate horizontal travel during stationary phases. Only
          // interpolate the live navigation/return samples.
          if(item.moving) C.Cartesian3.lerp(item.primitive.position,item.target,Math.min(1,dt/180),item.scratch);
          else C.Cartesian3.clone(item.target,item.scratch);
          item.primitive.position=item.scratch;
          if(item.label.show)item.label.position=item.scratch;
        }
      });
      setReady(true);
    } catch(e) {setError('3D globe could not initialize: '+e.message);}
    return()=>{dead=true;remove?.();handler?.destroy();items.current.clear();targetItems.current.clear();targets.current=null;if(v&&!v.isDestroyed())v.destroy();viewer.current=null;points.current=null;labels.current=null;};
  },[]);

  // Imagery can change independently of live telemetry and Cesium's marker collections.
  useEffect(()=>{
    const v=viewer.current;
    if(!ready||!v||v.isDestroyed())return;
    let cancelled=false, layer, unsubscribe, failures=0;
    setMapError('');
    if(mode==='offline')return;
    async function load(){
      try {
        const provider=new C.OpenStreetMapImageryProvider({url:import.meta.env.VITE_OSM_TILE_URL||'https://tile.openstreetmap.org/'});
        if(cancelled||v.isDestroyed())return;
        unsubscribe=provider.errorEvent.addEventListener(()=>{
          if(cancelled)return;
          if(++failures===3)setMapError('Some online tiles could not load. Try another map layer or Offline Earth.');
        });
        layer=v.imageryLayers.addImageryProvider(provider);
      } catch(e){
        if(!cancelled)setMapError('Online imagery unavailable. Showing the bundled Earth. Try another layer.');
      }
    }
    load();
    return()=>{cancelled=true;unsubscribe?.();if(layer&&!v.isDestroyed())v.imageryLayers.remove(layer,true);};
  },[ready,mode]);

  useEffect(()=>{
    if(!ready||!points.current||!labels.current)return;
    const gps=new Map(positions.map(p=>[p.id,p]));
    const rows=markerRows(missions,planning,previewCount);
    const active=new Set(rows.map(r=>r.id));
    for(const [id,item] of items.current)if(!active.has(id)){
      points.current.remove(item.primitive);labels.current.remove(item.label);items.current.delete(id);
    }
    for(const s of rows){
      const p=showPreview?undefined:gps.get(s.id), valid=hasFreshGps(p), xyz=valid?[p.longitude,p.latitude,p.altitude]:home(s.id,s.flightPlan), target=C.Cartesian3.fromDegrees(...xyz);
      let item=items.current.get(s.id); const isSelected=s.id===activeSelection;
      const stale=!valid||!live;
      const color=C.Color.fromCssColorString(!s.online?'#b36b12':stale?'#64748b':colors[s.status]||'#64748b');
      if(!item){
        const primitive=points.current.add({id:s.id,position:target,color,pixelSize:10,outlineWidth:2,outlineColor:C.Color.WHITE,disableDepthTestDistance:Infinity});
        const label=labels.current.add({id:s.id,position:target,text:'',font:'600 12px Segoe UI, sans-serif',fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.fromCssColorString('#1c2c3b').withAlpha(.94),backgroundPadding:new C.Cartesian2(7,4),pixelOffset:new C.Cartesian2(0,-15),verticalOrigin:C.VerticalOrigin.BOTTOM,disableDepthTestDistance:Infinity,show:false});
        item={primitive,label,target,scratch:new C.Cartesian3()};items.current.set(s.id,item);
      }
      // Only real, fresh simulator telemetry changes the target. Hold last position offline.
      if(valid&&s.online&&live)item.target=target;
      else if(!valid||!s.online||!live){
        item.target=C.Cartesian3.clone(item.primitive.position);
      }
      item.moving=valid&&live&&s.online&&!s.terminal&&(s.phase==='NAVIGATE'||s.phase==='RETURN');
      item.primitive.color=color;item.primitive.pixelSize=isSelected?17:10;
      item.primitive.outlineWidth=isSelected?3:2;item.primitive.outlineColor=isSelected?C.Color.fromCssColorString('#102f48'):C.Color.WHITE;
      item.label.show=isSelected;
      item.label.position=item.primitive.position;
      item.label.text=title(s.id,s.flightPlan)+'\n'+(s.id.startsWith('preview-')?'Static preview':!s.online?'Offline | last known position':stale?'No fresh GPS':`${s.phase||s.status} | ${Math.round(p.altitude)} m`);
    }
  },[ready,missions,positions,activeSelection,live,planning,previewCount,showPreview]);

  // Display assigned drop points during planning and the selected mission's durable destination in live view.
  useEffect(()=>{
    if(!ready||!targets.current)return;
    const desired=new Map();
    if(planning){for(const [i,coords] of Object.entries(drafts))if(Number(i)<previewCount)desired.set('preview-'+i,coords);}
    else {const m=activeMissions.find(s=>s.id===selected),drop=customDrop(m?.flightPlan);if(drop)desired.set(m.id,drop);}
    for(const [id,item] of targetItems.current)if(!desired.has(id)){targets.current.remove(item.point);labels.current.remove(item.label);targetItems.current.delete(id);}
    for(const [id,coords] of desired){
      const pos=C.Cartesian3.fromDegrees(...coords,1), isSelected=id===activeSelection;
      let item=targetItems.current.get(id);
      if(!item){
        const point=targets.current.add({position:pos,color:C.Color.fromCssColorString('#c45513'),pixelSize:12,outlineWidth:2,outlineColor:C.Color.WHITE,disableDepthTestDistance:Infinity});
        const label=labels.current.add({position:pos,text:'Drop location',font:'600 12px Segoe UI, sans-serif',fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.fromCssColorString('#923b0d'),pixelOffset:new C.Cartesian2(0,-18),verticalOrigin:C.VerticalOrigin.BOTTOM,disableDepthTestDistance:Infinity,show:false});
        item={point,label};targetItems.current.set(id,item);
      }
      item.point.position=pos;item.point.pixelSize=isSelected?15:9;item.label.position=pos;item.label.show=isSelected;
    }
  },[ready,planning,drafts,previewCount,missions,selected,activeSelection]);


  useEffect(()=>{
    const v=viewer.current;
    if(planning&&ready&&v&&!v.isDestroyed())fleetCamera(v,.6,[]);
  },[planning,ready]);

  useEffect(()=>{
    const v=viewer.current;
    if(ready&&showPreview&&!planning&&v&&!v.isDestroyed())fleetCamera(v,.6,[]);
  },[ready,showPreview,planning]);

  function center(global=false){
    const v=viewer.current;if(!v||v.isDestroyed())return;
    if(global)v.camera.flyTo({destination:C.Cartesian3.fromDegrees(78.4867,17.385,17000000),orientation:{heading:0,pitch:-C.Math.PI_OVER_TWO,roll:0},duration:1.1});
    else fleetCamera(v,1.1,showPreview?[]:activeMissions);
  }
  function focus(){
    const v=viewer.current, item=items.current.get(activeSelection);if(!v||v.isDestroyed()||!item)return;
    v.camera.flyToBoundingSphere(new C.BoundingSphere(item.primitive.position,100),{offset:new C.HeadingPitchRange(0,C.Math.toRadians(-55),1500),duration:1});
  }
  function zoom(inward){
    const camera=viewer.current?.camera;if(!camera)return;
    const amount=Math.max(100,camera.positionCartographic.height*.28);
    if(inward)camera.zoomIn(amount);else camera.zoomOut(amount);
  }
  async function fullscreen(){
    try{if(document.fullscreenElement===shell.current)await document.exitFullscreen();else await shell.current?.requestFullscreen();}
    catch{setMapError('Fullscreen is unavailable in this browser.');}
  }
  return <div className="globe-shell aero-map" ref={shell}>
    <div className="map-stage">
    <div className="globe" ref={host}/>
    <div className="map-tools aero-map-tools">
      <select aria-label="Map imagery" value={mode} onChange={e=>setMode(e.target.value)}>
        <option value="streets">Street map</option><option value="offline">Offline Earth</option>
      </select>
      <button disabled={!ready} onClick={()=>center(false)}>Fleet view</button><button disabled={!ready} onClick={()=>center(true)}>Earth view</button>
    </div>
    <div className="aero-camera-controls"><button aria-label="Zoom in" onClick={()=>zoom(true)} disabled={!ready}>+</button><button aria-label="Zoom out" onClick={()=>zoom(false)} disabled={!ready}>−</button><button disabled={!activeSelection||!ready} onClick={focus}>Focus drone</button><button onClick={fullscreen}>Fullscreen</button></div>
    {(error||mapError)&&<div className="map-error" role="status">{error||mapError}</div>}
    <div className="legend">{(planning||customDrop(activeMissions.find(s=>s.id===selected)?.flightPlan))&&<span><i style={{background:'#c45513'}}/>Custom drop</span>}<span><i style={{background:'#176d94'}}/>Active</span><span><i style={{background:'#b36b12'}}/>Offline / low battery</span><span><i style={{background:'#c24e18'}}/>Returning to base</span><span><i style={{background:'#64748b'}}/>Idle preview / no fresh GPS</span></div>
    </div>
    <div className="map-attribution" aria-label="Map data attribution">
      <div className="map-native-credits" ref={credits}/>
      {mode==='streets'&&<a className="aero-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>}
    </div>
  </div>;
}
