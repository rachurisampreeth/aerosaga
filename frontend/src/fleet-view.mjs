import {planFor} from './flight-geography.mjs';

export const missionGroup = id => id.replace(/-drone-\d+$/, '');
export const activeOnly = missions => missions.filter(m => !m.terminal);

// Keep completed runs from this dashboard session inspectable, but never
// restore historical runs into the default dashboard after a page reload.
export function rememberGroups(previous, ids) {
  const next = new Set(previous);
  for (const id of ids) next.add(missionGroup(id));
  return next.size === previous.size ? previous : next;
}
export function dashboardScope(missions, fleet, sessionGroups) {
  if (fleet === 'HISTORY') return missions.filter(m => m.terminal);
  if (fleet !== 'ALL') return missions.filter(m => missionGroup(m.id) === fleet);
  return missions.filter(m => !m.terminal || sessionGroups.has(missionGroup(m.id)));
}
export function markerRows(missions, planning, count) {
  const active = activeOnly(missions);
  if (!planning && active.length) return active;
  return Array.from({length:count}, (_, i) => ({
    id:`preview-${i}`, status:'PENDING', online:true, terminal:false,
    flightPlan:planFor(i)
  }));
}
