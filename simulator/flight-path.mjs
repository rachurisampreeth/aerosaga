// Temporal determines mission phases and time. This module only models GPS.
import {destination, routeFor} from './geography.mjs';
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const mix = (a,b,t) => a+(b-a)*t;

export function createFlightPath() {
  const routes = new Map();
  return function point(s, now = Date.now()) {
    const {home, bearing, speedKph, drop, distance: customDistance} = routeFor(s.id,s.flightPlan,s.navigationDurationMs);
    const speed = speedKph / 3.6; // metres per second
    const duration = Math.max(0, s.phaseDurationMs || 0) / 1000;
    const elapsed = s.phaseStartedAt && s.online !== false ? Math.max(0, now-s.phaseStartedAt) : 0;
    const seconds = clamp(duration - ((s.remainingMs || 0)-elapsed)/1000, 0, duration);
    const t = duration ? seconds/duration : 0;
    const navDuration = (s.navigationDurationMs || s.phaseDurationMs || 0)/1000;
    const outbound = drop ? customDistance : speed * navDuration;
    // Scale vertical travel for short demonstrations; cap simulated cruise height at 60 m.
    const cruise = Math.min(60, (s.secondsPerStep || duration)*2);
    const dropHeight = Math.min(10, cruise/4);
    const last = routes.get(s.id);
    let distance = 0, altitude = 0, origin = last?.returnOrigin;

    switch(s.phase) {
      case 'TAKEOFF':
        altitude = cruise*t; // climb vertically at the launch point
        break;
      case 'NAVIGATE':
        distance = Math.min(outbound,speed*seconds);
        altitude = cruise;
        break;
      case 'DROP':
        distance = outbound; // descend vertically at the delivery point
        altitude = mix(cruise, dropHeight, t);
        break;
      case 'RETURN': {
        if (last?.phase !== 'RETURN' || !origin) {
          // A completed navigation leg has a known endpoint. For an interrupted
          // navigation leg, use the last observed distance, never a full invented leg.
          const reached = s.steps?.NAVIGATE === 'COMPLETED';
          const delivered = s.steps?.DROP === 'COMPLETED' || s.steps?.DROP === 'FAILED';
          origin = {
            distance: reached ? outbound : clamp(Number.isFinite(s.navigationElapsedMs)?speed*s.navigationElapsedMs/1000:last?.distance || 0, 0, outbound),
            altitude: delivered ? dropHeight : last?.altitude ?? (reached || s.steps?.TAKEOFF === 'COMPLETED' ? cruise : 0)
          };
        }
        // Return along the same geodesic at the chosen speed. A short diversion
        // reaches base early and remains above/at base for the remaining phase.
        distance = Math.max(0, origin.distance-speed*seconds);
        if (origin.distance === 0) altitude = mix(origin.altitude, 0, t);
        else if (t < .25) altitude = mix(origin.altitude, cruise, t/.25);
        else if (t < .7) altitude = cruise;
        else altitude = mix(cruise, 0, (t-.7)/.3);
        break;
      }
    }
    if (s.terminal && s.status !== 'RETURN_FAILED') { distance=0; altitude=0; }
    if (s.terminal && s.status === 'RETURN_FAILED' && last) { distance=last.distance; altitude=last.altitude; }
    // Retain the observed position on offline snapshots, if one is available.
    if (s.online === false && last && !s.terminal) { distance=last.distance; altitude=last.altitude; }
    if (distance<1e-6) distance=0;
    altitude=clamp(altitude,0,cruise);
    if (altitude<1e-6) altitude=0;
    const [longitude, latitude] = drop && Math.abs(distance-outbound)<1e-6 ? drop : destination(home, bearing, distance);
    routes.set(s.id, {distance, altitude, phase:s.phase, returnOrigin:origin});
    return {id:s.id, longitude, latitude, altitude, timestamp:now};
  };
}
