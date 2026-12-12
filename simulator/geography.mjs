// Synthetic launch sites around Greater Hyderabad. Coordinates are approximate
// neighbourhood centres, not actual drone bases or approved flight locations.
export const HUB = [78.48, 17.43]; // camera centre only
export const EARTH_RADIUS_M = 6371008.8;
export const MAX_HOME_OFFSET_M = 1050;
export const ZONES = Object.freeze([
  {name:'Gachibowli', centre:[78.3489,17.4401]},
  {name:'Kompally', centre:[78.4880,17.5380]},
  {name:'Uppal', centre:[78.5590,17.4058]},
  {name:'Chandrayangutta', centre:[78.4735,17.3115]},
  {name:'Miyapur', centre:[78.3579,17.4968]},
  {name:'Alwal', centre:[78.5077,17.4973]},
  {name:'LB Nagar', centre:[78.5525,17.3457]},
  {name:'Mehdipatnam', centre:[78.4399,17.3959]},
  {name:'Kukatpally', centre:[78.4102,17.4849]},
  {name:'ECIL', centre:[78.5666,17.4762]},
  {name:'Dilsukhnagar', centre:[78.5258,17.3688]},
  {name:'Attapur', centre:[78.4270,17.3672]},
  {name:'Banjara Hills', centre:[78.4350,17.4156]},
  {name:'Secunderabad', centre:[78.5011,17.4399]},
  {name:'Ameerpet', centre:[78.4483,17.4375]}
]);
const rad = Math.PI / 180;
function hash(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function destination([lon, lat], bearing, metres) {
  if (metres === 0) return [lon, lat];
  const phi = lat * rad, lambda = lon * rad, delta = metres / EARTH_RADIUS_M;
  const p = Math.asin(Math.sin(phi)*Math.cos(delta) + Math.cos(phi)*Math.sin(delta)*Math.cos(bearing));
  const l = lambda + Math.atan2(Math.sin(bearing)*Math.sin(delta)*Math.cos(phi), Math.cos(delta)-Math.sin(phi)*Math.sin(p));
  return [((l/rad + 540) % 360)-180, p/rad];
}
export function distanceMeters(a,b) {
  const dLat=(b[1]-a[1])*rad,dLon=(b[0]-a[0])*rad;
  const x=Math.sin(dLat/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLon/2)**2;
  return 2*EARTH_RADIUS_M*Math.asin(Math.min(1,Math.sqrt(x)));
}
function slotFor(id) {
  const preview = /^preview-(\d+)$/.exec(id);
  const fleet = /-drone-(\d+)$/.exec(id);
  const index = preview ? Number(preview[1]) : fleet ? Number(fleet[1])-1 : hash(id);
  return Number.isSafeInteger(index) && index >= 0 ? index : hash(id);
}
function legacyZoneFor(id) { return ZONES[slotFor(id)%ZONES.length]; }
function legacyHomeFor(id) {
  const slot=slotFor(id), h=hash(id), ring=Math.floor(slot/ZONES.length);
  // Four staggered points per sector in a 60-drone fleet. Small deterministic
  // variations prevent identical launch points across different fleet missions.
  const bearing = ((ring%4)*90 + (Math.floor(ring/4)%2)*45 + (h%21)-10)*rad;
  const radius = 650 + ((h >>> 12) % 401);
  return destination(legacyZoneFor(id).centre, bearing, radius);
}
function legacyFleetRadiusMeters(seconds=30) {
  const spread=Math.max(...ZONES.map(z=>distanceMeters(HUB,z.centre)))+MAX_HOME_OFFSET_M;
  return spread+80/3.6*Math.max(0,seconds)+1500;
}
function legacyRouteFor(id) {
  const h = hash(id);
  return {home: legacyHomeFor(id), bearing: ((h >>> 5) % 3600) * rad / 10,
    speedKph: 40 + ((h >>> 16) % 41)};
}

// Stable, randomized, individually separated launch sites; no neighbourhood clusters.
export const CITY_BOUNDS = Object.freeze({west:78.30,east:78.66,south:17.29,north:17.57});
const HOMES = Object.freeze([
  [78.528939, 17.364989],
  [78.329539, 17.423609],
  [78.421330, 17.326773],
  [78.372511, 17.386828],
  [78.498252, 17.392027],
  [78.542651, 17.356464],
  [78.454146, 17.439253],
  [78.414954, 17.386353],
  [78.548877, 17.440852],
  [78.337744, 17.477018],
  [78.523936, 17.543632],
  [78.437864, 17.457169],
  [78.544374, 17.378493],
  [78.412936, 17.469491],
  [78.492754, 17.541050],
  [78.509591, 17.496032],
  [78.484656, 17.441109],
  [78.414529, 17.353829],
  [78.567435, 17.341822],
  [78.505293, 17.354838],
  [78.477833, 17.544071],
  [78.533508, 17.408137],
  [78.458913, 17.361109],
  [78.465395, 17.318631],
  [78.460341, 17.537904],
  [78.453850, 17.506296],
  [78.336716, 17.395324],
  [78.361330, 17.488072],
  [78.594974, 17.458964],
  [78.508208, 17.537623],
  [78.503658, 17.339925],
  [78.526300, 17.328248],
  [78.430688, 17.472910],
  [78.535763, 17.471919],
  [78.478705, 17.495007],
  [78.604561, 17.470159],
  [78.586867, 17.376793],
  [78.388040, 17.448174],
  [78.473070, 17.345060],
  [78.464195, 17.522466],
  [78.611537, 17.489608],
  [78.521716, 17.417026],
  [78.432832, 17.534660],
  [78.472250, 17.383522],
  [78.543563, 17.340104],
  [78.505186, 17.457929],
  [78.403393, 17.332115],
  [78.449032, 17.425943],
  [78.363661, 17.451406],
  [78.486658, 17.527567],
  [78.550977, 17.495281],
  [78.530688, 17.494324],
  [78.413488, 17.455219],
  [78.566396, 17.392396],
  [78.474757, 17.414533],
  [78.503951, 17.324987],
  [78.627929, 17.408486],
  [78.477407, 17.474756],
  [78.566467, 17.521060],
  [78.432299, 17.370885],
  [78.431349, 17.507655],
  [78.397409, 17.355606],
  [78.459044, 17.415438],
  [78.395144, 17.498237],
  [78.421366, 17.545625],
  [78.374982, 17.513136],
  [78.428475, 17.441779],
  [78.442707, 17.408567],
  [78.427048, 17.398401],
  [78.338153, 17.438274],
  [78.352884, 17.474377],
  [78.569750, 17.425583],
  [78.392595, 17.422937],
  [78.552027, 17.400262],
  [78.610764, 17.425142],
  [78.585337, 17.488229],
  [78.460557, 17.452068],
  [78.623207, 17.438324],
  [78.568923, 17.485910],
  [78.595030, 17.347558],
  [78.365880, 17.434603],
  [78.519860, 17.350362],
  [78.496530, 17.472203],
  [78.413096, 17.512403],
  [78.580785, 17.401145],
  [78.392266, 17.376353],
  [78.527896, 17.450221],
  [78.399993, 17.519362],
  [78.584733, 17.516266],
  [78.395963, 17.404862],
  [78.361847, 17.409370],
  [78.598238, 17.510344],
  [78.623168, 17.471844],
  [78.533569, 17.508067],
  [78.379871, 17.349726],
  [78.630387, 17.458287],
  [78.445795, 17.388065],
  [78.617403, 17.382226],
  [78.635236, 17.424080],
  [78.410268, 17.535675]
]);
function citySlot(id){
  const preview=/^preview-(\d+)$/.exec(id),fleet=/-drone-(\d+)$/.exec(id);
  const index=preview?Number(preview[1]):fleet?Number(fleet[1])-1:hash(id);
  return ((index%HOMES.length)+HOMES.length)%HOMES.length;
}
export function homeFor(id, plan) {
  if(plan) return [plan.homeLongitude,plan.homeLatitude];
  // Historical missions retain their original launch site.
  return id.startsWith('preview-') ? [...HOMES[citySlot(id)]] : legacyHomeFor(id);
}
export function droneNumberFor(id,plan){
  const fleet=/-drone-(\d+)$/.exec(id), preview=/^preview-(\d+)$/.exec(id);
  if(fleet)return Number(fleet[1]);
  if(preview)return Number(preview[1])+1;
  const slot=plan?HOMES.findIndex(([lon,lat])=>Math.abs(lon-plan.homeLongitude)<1e-7&&Math.abs(lat-plan.homeLatitude)<1e-7):-1;
  return slot<0?1:slot+1;
}
export function plannedHome(slot) {return [...HOMES[((slot%HOMES.length)+HOMES.length)%HOMES.length]];}
export function inCity([lon,lat]) {return Number.isFinite(lon)&&Number.isFinite(lat)&&lon>=CITY_BOUNDS.west&&lon<=CITY_BOUNDS.east&&lat>=CITY_BOUNDS.south&&lat<=CITY_BOUNDS.north;}
export function planFor(slot, drop=null){
  const [homeLongitude,homeLatitude]=plannedHome(slot);
  return {homeLongitude,homeLatitude,dropLongitude:drop?.[0]??null,dropLatitude:drop?.[1]??null};
}
export function customDrop(plan){return plan&&Number.isFinite(plan.dropLongitude)&&Number.isFinite(plan.dropLatitude)?[plan.dropLongitude,plan.dropLatitude]:null;}
export function routeEstimate(home,drop){
  const metres=distanceMeters(home,drop),seconds=Math.ceil(metres/(60/3.6));
  return {metres,seconds,speedKph:seconds?metres/seconds*3.6:0};
}
export function validateDrop(home, drop){
  if(!inCity(drop))return 'Choose a drop point inside the Hyderabad simulation area.';
  if(distanceMeters(home,drop)<50)return 'Choose a drop point at least 50 m from this drone’s launch site.';
  return '';
}
export function bearingBetween(a,b){
  const p=a[1]*rad,q=b[1]*rad,d=(b[0]-a[0])*rad;
  return Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d));
}
export function routeFor(id,plan,travelMs){
  const legacy=legacyRouteFor(id),home=homeFor(id,plan),drop=customDrop(plan);
  if(!drop)return {...legacy,home,drop:null};
  const estimate=routeEstimate(home,drop),seconds=travelMs>0?travelMs/1000:estimate.seconds;
  return {home,drop,bearing:bearingBetween(home,drop),speedKph:estimate.metres/seconds*3.6,distance:estimate.metres};
}
export function fleetRadiusMeters(seconds=30){
  const spread=Math.max(...HOMES.map(p=>distanceMeters(HUB,p)),...[[CITY_BOUNDS.west,CITY_BOUNDS.south],[CITY_BOUNDS.east,CITY_BOUNDS.north],[CITY_BOUNDS.west,CITY_BOUNDS.north],[CITY_BOUNDS.east,CITY_BOUNDS.south]].map(p=>distanceMeters(HUB,p)));
  return Math.max(legacyFleetRadiusMeters(seconds),spread+80/3.6*Math.max(0,seconds)+1000);
}
