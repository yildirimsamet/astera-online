import { useTranslation } from 'react-i18next';
import { fleetCount, hpRadiationApplies, type WorldBody } from '@astera/rules';
import type { FlightRecallInput } from '../api/client.js';
import { useGalaxy, useMining, useMonuments, usePending, usePlanet, useTraffic } from '../api/queries.js';
import { useWorld } from '../api/world.js';
import { useMoonT } from '../i18n/moon.js';
import { threadKey } from '../galaxy/threadKey.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { myRaids, raidStatus } from '../v2base/raidModel.js';
import {
  arrivalOf,
  contactFor,
  escortLine,
  flightFocus,
  flightRecallInput,
  flightTitle,
  incomingDetail,
  runArrival,
  runTitle,
  type FlightFocus,
} from './flights.js';
import { monumentPendingThreads } from './monumentFlights.js';
import { useNow } from './time.js';

/*
  Moved out of `shell/PendingStrip.tsx` (G1-d2, 2026-11-14): the live game reads these — the
  Fleet page, the Outline, the shell — and the strip itself is drawn only by the old Academy.
*/

/**
 * WHAT THIS STRIP CAN ASK THE CAMERA TO LOOK AT. D162.
 *
 * Your own craft (a thread), your own drills (a run) — and, since the inbound
 * warning became pressable, somebody else's craft as a public CONTACT. The third
 * is not a craft you own, so it is not a `CraftFocus`; it is the same focus state
 * the disc already uses when a player taps a foreign fleet.
 */
export type StripFocus = FlightFocus;

/**
 * EVERYTHING OF YOURS IN THE AIR, AND THE ENEMY COMING FOR YOU, SOONEST FIRST.
 *
 * Mission threads and mining runs meet here even though the API keeps them
 * separate. Read by the strip and by the v2 Fleet page, so both list the same rows.
 */
export function useAirborne(): { items: AirborneItem[]; now: number } {
  const { t } = useTranslation();
  const tMoon = useMoonT();
  const { data } = usePending();
  const mining = useMining();
  /**
   * THE DISC'S OWN CONTACT LIST, READ HERE FOR ONE THING ONLY. D162.
   *
   * An inbound warning carries no path, so the only way this strip can offer to
   * LOOK at the fleet coming for you is to check whether the caller's circles are
   * covering it — and the honest answer to that is the contact list itself, not a
   * second sight calculation on the client. Present means focusable; absent means
   * the row stays a statement.
   */
  const traffic = useTraffic();
  const galaxy = useGalaxy();
  const now = useNow(1000);
  const origin = usePlanet();
  const { worlds } = useWorld();
  const monuments = useMonuments(hpRadiationApplies(origin.data?.rulesetVersion ?? 0));
  const threads = [...data?.pending ?? [], ...monumentPendingThreads(monuments.data, now)];
  const runs = (mining.data?.runs ?? []).filter((run) => run.status !== 'done');
  const seen = traffic.data?.contacts ?? [];
  const baseGame = useBaseGame();
  /** Your fleets over a base: the flight is spent, and the orbit's clock is the one that counts (owner 2026-12-23). */
  const overTarget = new Map(myRaids(baseGame?.raids ?? []).map((raid) => [raid.missionId, raid]));
  const moonPlanetIds = new Set(galaxy.data?.moons?.list.map((m) => m.planetId) ?? []);
  const worldKindById = new Map(galaxy.data?.planets.map((w) => [w.id, w.kind]) ?? []);
  const worldNameById = new Map(galaxy.data?.planets.map((w) => [w.id, w.name]) ?? []);

  // Collect active Planet <-> Moon hops & Moon Gate jumps across all owned worlds (deduped by move id)
  const moonMovesById = new Map<string, {
    id: string;
    kind: 'HOP_UP' | 'HOP_DOWN' | 'JUMP';
    fromPlanetId: string;
    toPlanetId: string;
    ships: number;
    departAt: number;
    arriveAt: number;
  }>();
  const allOwned = origin.data ? [origin.data, ...worlds] : worlds;
  for (const w of allOwned) {
    if (!w.moon) continue;
    for (const mv of w.moon.moves) {
      if (mv.arriveAt.getTime() <= now || moonMovesById.has(mv.id)) continue;
      moonMovesById.set(mv.id, {
        id: mv.id,
        kind: mv.kind,
        fromPlanetId: mv.fromPlanetId,
        toPlanetId: mv.toPlanetId,
        ships: fleetCount(mv.fleet),
        departAt: mv.departAt.getTime(),
        arriveAt: mv.arriveAt.getTime(),
      });
    }
  }

  const items: AirborneItem[] = [
    ...threads.map((thread, index): AirborneItem => {
      const focus = flightFocus(thread, index, seen);
      const recallMission = flightRecallInput(thread, now);
      const canRetarget = thread.kind === 'fleet' && thread.leg !== 'return'
        && thread.id !== undefined && thread.targetPlanetId !== undefined
        && moonPlanetIds.has(thread.targetPlanetId)
        && worldKindById.get(thread.targetPlanetId) !== 'NEUTRAL'
        && thread.arriveAt.getTime() > now;
      const over = thread.id === undefined ? undefined : overTarget.get(thread.id);
      const raid = over && raidStatus(over, now);
      return {
        key: `thread:${threadKey(thread, index)}`,
        title: flightTitle(thread),
        // A probe flies with an empty fleet: a count of nothing is no line (owner 2026-11-17).
        detail: [incomingDetail(thread, contactFor(thread, seen)) ?? (thread.fleet
          ? fleetCount(thread.fleet) > 0 ? t('pendingStrip.craftCount', { count: fleetCount(thread.fleet) }) : null
          : t('pendingStrip.craftUnknown')), escortLine(thread, baseGame !== null)].filter(part => part !== null).join(' '),
        ...(raid ? { state: t(raid.waiting ? 'base2.raid.waiting' : `base2.raid.phase.${raid.phase}`) } : {}),
        arrival: raid ? raid.endsAt ?? now : arrivalOf(thread),
        ...(raid?.endsAt === null ? { clockless: true as const } : {}),
        leg: thread.leg,
        ...(thread.pace === undefined || raid ? {} : { pace: thread.pace }),
        incoming: thread.kind === 'incoming',
        engages: thread.kind === 'fleet' && thread.leg === 'outbound',
        mark: thread.kind,
        span: raid ? raid.endsAt === null ? null : { from: raid.endsAt - raid.totalMs, to: raid.endsAt } : thread.path
          ? { from: thread.path.departAt.getTime(), to: thread.path.arriveAt.getTime() }
          : null,
        ...(focus ? { focus } : {}),
        ...(recallMission ? { recallMission } : {}),
        ...(canRetarget && thread.id ? { retarget: { missionId: thread.id, currentBody: thread.targetBody ?? 'PLANET' } } : {}),
        ...(thread.monumentRecall ? { recallMinutes: thread.monumentRecall.minutes } : {}),
      };
    }),
    ...runs.map((run): AirborneItem => ({
      key: `run:${run.id}`,
      title: runTitle(run),
      detail: t('pendingStrip.drillCount', { count: run.craft }),
      arrival: runArrival(run),
      leg: run.status === 'returning' ? 'return' : 'outbound',
      incoming: false,
      engages: false,
      mark: run.targetKind === 'debris' ? 'salvage' : 'mining',
      /*
        A RUN HAS TWO LEGS AND THEY ARE DIFFERENT SPANS. Out is depart → arrive;
        home is arrive → `homeAt`, which is only set once the rock has been
        worked. Reusing the outbound span for the return would draw a craft
        already home the moment it started back.
      */
      span: run.status === 'returning'
        ? run.homeAt
          ? { from: run.arriveAt.getTime(), to: run.homeAt.getTime() }
          : null
        : { from: run.departAt.getTime(), to: run.arriveAt.getTime() },
      focus: { kind: 'run', id: run.id },
      ...(run.status === 'outbound' && run.recalledAt === null && run.arriveAt.getTime() > now
        ? { recall: { runId: run.id, originPlanetId: run.planetId } }
        : {}),
    })),
    ...[...moonMovesById.values()].map((mv): AirborneItem => {
      const fromName = worldNameById.get(mv.fromPlanetId) ?? '';
      const toName = worldNameById.get(mv.toPlanetId) ?? '';
      const actionLabel = mv.kind === 'HOP_UP'
        ? tMoon('hop.movingUp')
        : mv.kind === 'HOP_DOWN'
          ? tMoon('hop.movingDown')
          : tMoon('gate.jumping');
      const title = mv.kind === 'JUMP' && fromName && toName
        ? `${fromName} → ${toName} · ${actionLabel}`
        : fromName
          ? `${fromName} · ${actionLabel}`
          : actionLabel;
      return {
        key: `moon_move:${mv.id}`,
        title,
        detail: t('pendingStrip.craftCount', { count: mv.ships }),
        arrival: mv.arriveAt,
        leg: 'outbound',
        incoming: false,
        engages: false,
        mark: 'moon_move',
        span: { from: mv.departAt, to: mv.arriveAt },
      };
    }),
  ].sort((a, b) => a.arrival - b.arrival || a.key.localeCompare(b.key));
  return { items, now };
}

export interface AirborneItem {
  key: string;
  title: string;
  detail: string;
  /** Over its target: what the raid is doing there. */
  state?: string;
  /** When it lands; over its target, when the orbit ends. */
  arrival: number;
  /** Over its target with no clock running: someone else fights there, or the battle is on. */
  clockless?: true;
  leg?: 'outbound' | 'return';
  /** The pace this leg flies at, 1 = full speed; your own threads only (S1). */
  pace?: number;
  incoming: boolean;
  engages: boolean;
  /** Ay S13: outbound single raid that may switch between planet and moon mid-flight. */
  retarget?: { missionId: string; currentBody: WorldBody };
  /** Which of the seven things this is, so the row can wear its own glyph. */
  mark: FlightMark;
  /** The leg's departure and arrival instants, or null where it is fogged. */
  span: { from: number; to: number } | null;
  focus?: StripFocus;
  recall?: { runId: string; originPlanetId: string | undefined };
  recallMission?: FlightRecallInput;
  /** Native return forecast; radiation and surviving hull speeds can change the way home. */
  recallMinutes?: number;
}

/**
 * WHAT KIND OF FLIGHT THIS IS, AS A PICTURE. Owner instruction.
 *
 * The roster listed a raid, a probe, a settlement fleet, a transfer, a Death
 * Star, a mining run and an inbound attack as seven grey sentences that differed
 * only in their wording — so the one question a player scanning the list has,
 * which is *what am I looking at*, was the one thing they had to read for. Each
 * now leads with the glyph the rest of the game already uses for that act.
 */
export type FlightMark =
  | 'monument' | 'unknown_signal'
  | 'fleet' | 'probe' | 'incoming' | 'transfer' | 'settlement' | 'death_star' | 'radiation_bomb'
  | 'mining' | 'salvage' | 'pirate' | 'trade' | 'intergalactic_convoy' | 'moon_move';
