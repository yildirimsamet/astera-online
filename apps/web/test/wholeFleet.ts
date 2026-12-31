import { commanderSpot, formationPlaces, landPlaces } from '@astera/rules/siege2d';
import { commitPlan, type LiveRaid } from '../src/v2base/liveRaid.js';

/** Sets every ship not placed by hand on its standard place, the Commander Ship too, then attacks: for a test that is not about the line-up. */
export function commitWhole(s: LiveRaid): ReturnType<typeof commitPlan> {
  const standard = formationPlaces(s.fleet, 'STANDARD', 'ATTACK');
  const places = landPlaces(s.fleet, s.places, standard) ?? standard;
  s.places = places;
  if (s.commander) s.commanderPlace ??= commanderSpot(s.commander.hull, s.fleet, places, 'ATTACK');
  return commitPlan(s);
}
