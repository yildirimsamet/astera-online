import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BOOST_PACES, partitionCombatFleet, type MissionPace } from '@astera/rules';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { usePending, usePlanet, useTraffic } from '../api/queries.js';
import type { PirateFleet } from '../api/schemas.js';
import { launchFault } from '../lib/faults.js';
import { flightModifiers } from '../lib/navigation.js';
import { pirateBlock, pirateHaul } from '../lib/pirateFleet.js';
import { countdown, useNow } from '../lib/time.js';
import { PirateFleetFocus } from '../galaxy/PirateFleetFocus.js';
import { StatusChip } from '../game-ui/index.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { useV2Base } from '../v2base/baseQuery.js';
import { treeNow } from '../v2base/hudModel.js';
import { baseLaunchPlan, wholeFleet } from '../v2base/launchPlan.js';
import { quitBans, raidStatus } from '../v2base/raidModel.js';

type Point = PirateFleet['position'];
const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The fleets that stand now, under the signal's chip (coordinator 2026-12-29: nobody found them by turning the galaxy). A press goes to the nearest, the next press to the next one out, and round. */
export function PirateFleetChip({ fleets, from, focusedId, onFocus }: { fleets: readonly PirateFleet[]; from: Point; focusedId: string | null; onFocus: (id: string) => void }) {
  const { t } = useTranslation();
  const last = useRef<string | null>(null);
  if (fleets.length === 0) return null;
  const line = t('base2.pirate.chip', { fleets: fleets.length });
  return (
    <span data-pirate-chip="" className="pointer-events-auto relative z-10 inline-grid">
      <StatusChip glyph="pirate" tone="hostile" named label={line} value={line} onPress={() => {
        const near = [...fleets].sort((a, b) => away(a.position, from) - away(b.position, from) || a.id.localeCompare(b.id));
        const next = near[(near.findIndex((fleet) => fleet.id === (focusedId ?? last.current)) + 1) % near.length]!;
        last.current = next.id;
        onFocus(next.id);
      }} />
    </span>
  );
}

/** What a pirate fleet's card needs from the base, the flights and the raids. It goes when the fleet does. */
export function PirateFleetFocusHost({ fleet, loaded, open, onToggle, onClose, onAttack }: {
  fleet: PirateFleet | undefined;
  /** The galaxy has been read: a fleet not in it is gone. */
  loaded: boolean;
  open: boolean; onToggle: () => void; onClose: () => void; onAttack: () => void;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const now = useNow();
  const game = useBaseGame();
  const planet = usePlanet().data;
  const base = useV2Base(true).data;
  const flights = usePending().data?.pending;
  const taken = useTraffic().data?.underAttack ?? [];
  const log = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog(), staleTime: 60_000 }).data;
  const gone = loaded && !fleet;
  useEffect(() => { if (gone) onClose(); }, [gone]);
  if (!fleet) return null;

  const ready = planet ? wholeFleet(planet.fleetCombatReady ?? partitionCombatFleet(planet.fleet, planet.fleetDamage).eligible) : {};
  const tree = base && treeNow(base, now);
  const flight = (ships: typeof ready, pace: MissionPace): number => (planet
    ? baseLaunchPlan({ position: planet.planet.position, ready, deuterium: 0, baysFree: 1, mods: flightModifiers(planet), ...(tree ? { tree } : {}) }, fleet.position, ships, pace).minutes : 0);
  // The first that could be there: its quickest type alone at full burn. Only when even that comes too late is the key closed.
  const soonest = SHIP_TYPES.flatMap((ship) => ((ready[ship] ?? 0) > 0 ? ([1, ...BOOST_PACES] as const).map((pace) => flight({ [ship]: 1 }, pace)) : []));
  const mine = game?.raids.find((raid) => raid.planetId === fleet.id && (raidStatus(raid, now).canAttack || raidStatus(raid, now).canJoin));
  const upset = quitBans(log ?? [], now).upsetUntil;
  const fault = launchFault(planet?.faults, 'fleet', planet?.silentSpace === true);
  const pad = base ? Math.max(0, ...base.doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? b.level : 0))) : 0;
  return (
    <PirateFleetFocus fleet={fleet} now={now} minutes={flight(ready, 1)}
      haul={base ? pirateHaul(fleet.km, { km: base.km, pad, tree }) : null}
      block={planet ? pirateBlock(fleet, { now, taken: taken.includes(fleet.id), mine: (flights ?? []).some((f) => f.targetPlanetId === fleet.id && f.kind === 'fleet'), minutes: soonest.length > 0 ? Math.min(...soonest) : 0 }) : null}
      launchBlock={fault !== null ? t(`faults.launchBlock.${fault}`) : upset !== null ? t('focus.planet.attackUpset', { duration: countdown(upset - now) }) : null}
      over={mine && game ? { label: t(raidStatus(mine, now).canJoin ? 'base2.auto.join' : 'base2.live.attack'), onPress: () => { game.attack(mine); } } : null}
      open={open} onToggle={onToggle} onClose={onClose} onAttack={onAttack} />
  );
}
