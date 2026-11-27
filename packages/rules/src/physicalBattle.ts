import {
  DEFAULT_SHIP_BLUEPRINTS,
  createStackInput,
  emptyFleetCounts,
  simulateBattle,
  type CombatReplayV2,
  type CombatSimConfig,
  type Combat2DStackOutcome,
  type FleetStackInput,
  type FormationPresetId,
  type RetreatThreshold,
  type ShipTypeId,
  type TeamId,
} from './combat2d/index.js';
import {
  gradeDefence,
  type BattleResult,
  type DefenderOutcome,
  type DefenderStack,
  type JointAttackerStack,
  type JointContributionOutcome,
} from './combat.js';
import { COMBAT } from './constants.js';
import { HULLS, fleetCount, fleetDiff, fleetEntries, fleetValue } from './hulls.js';
import type { HpDamageLot, HpDamageLots } from './radiationHp.js';
import { partitionCombatFleet, shipHealthGroups } from './shipMaintenance.js';
import type { Fleet, HullId } from './types.js';

/**
 * A PHYSICAL-SEASON BATTLE IN THE LIVE SHAPE (step 2.2, plan §8.9). Ruleset 22 fights in the
 * 2D engine; this takes the live inputs and returns the live `BattleResult`, so the server
 * settles it — loot, Honor, Dominion, reports — with the code it already runs.
 *
 * - The eight physical warships and the ground guns fight in the engine.
 * - A defender too wounded to fight (≤ 5%) stays home, as in the live `partitionCombatFleet`.
 * - Cargo (every SUPPORT hull) and an attacker too wounded to fight fly behind the line: safe
 *   while their side still has a standing armed ship or the enemy has none; lost when the
 *   enemy is left standing over nothing; gone with their stack if it fled.
 * - The grade is the live one (`gradeDefence`): a retreated ship has left the line.
 */
export interface PhysicalBattleOptions {
  /** Each side's formation, chosen by its leader. STANDARD when absent. */
  formations?: { attack?: FormationPresetId; defence?: FormationPresetId };
  /** Retreat threshold per stack (contribution id or defender stack id). Absent: fight to the end. */
  retreatThresholds?: Readonly<Record<string, RetreatThreshold>>;
  record?: boolean;
  /** False hands back a redacted replay (live INSUFFICIENT_FORCE rule). */
  attackerVisible?: boolean;
}

interface Seat {
  id: string;
  playerId: string;
  team: TeamId;
  /** What the stack put on the field (a defender's unfit ships stayed home). */
  sent: Fleet;
  /** Behind the line: cargo, and an attacker's ships too wounded to fight. */
  rear: HpDamageLot[];
  input: FleetStackInput;
}

const isEngineShip = (hull: HullId): hull is ShipTypeId => Object.hasOwn(DEFAULT_SHIP_BLUEPRINTS, hull);
const isWound = (lot: HpDamageLot): boolean => lot.damageBp > 0 || (lot.remainderBp ?? 0) > 0;

function addFleet(into: Fleet, from: Fleet): void {
  for (const [hull, n] of fleetEntries(from)) into[hull] = (into[hull] ?? 0) + n;
}

function lotsFleet(lots: readonly HpDamageLot[]): Fleet {
  const fleet: Fleet = {};
  for (const lot of lots) fleet[lot.hull] = (fleet[lot.hull] ?? 0) + lot.count;
  return fleet;
}

function seatStack(
  team: TeamId,
  id: string,
  playerId: string,
  fleet: Fleet,
  damage: HpDamageLots | undefined,
  keepUnfitHome: boolean,
  threshold: RetreatThreshold,
): Seat {
  const attacking = team === 'A';
  for (const [hull] of fleetEntries(fleet)) {
    if (HULLS[hull].cls === 'SUPPORT') continue;
    if (!isEngineShip(hull)) throw new RangeError(`${hull} does not fight in a physical season`);
    if (attacking && HULLS[hull].ground) throw new RangeError(`a ${hull} cannot join an attack`);
  }
  const { eligible, damage: fit, excluded, excludedDamage } = partitionCombatFleet(fleet, damage);
  const counts = emptyFleetCounts();
  const wounds: HpDamageLot[] = [];
  const rear: HpDamageLot[] = [];
  for (const lot of shipHealthGroups(eligible, fit)) {
    if (!isEngineShip(lot.hull)) {
      rear.push(lot);
      continue;
    }
    counts[lot.hull] += lot.count;
    if (isWound(lot)) wounds.push(lot);
  }
  if (!keepUnfitHome) rear.push(...shipHealthGroups(excluded, excludedDamage));
  const sent: Fleet = {};
  addFleet(sent, keepUnfitHome ? eligible : fleet);
  return {
    id,
    playerId,
    team,
    sent,
    rear,
    input: createStackInput(team, playerId, id, counts, { retreatThreshold: threshold, wounds }),
  };
}

interface StackFate {
  survivors: Fleet;
  retreated: Fleet;
  losses: Fleet;
  survivorDamage: HpDamageLot[];
}

export function resolvePhysicalBattle(
  stacks: readonly JointAttackerStack[],
  defendingLine: readonly DefenderStack[],
  shield: number,
  options: PhysicalBattleOptions = {},
): { result: BattleResult; replay?: CombatReplayV2 } {
  if (stacks.length === 0 || defendingLine.length === 0) throw new RangeError('a battle needs both sides');
  if (!Number.isFinite(shield) || shield < 0) throw new RangeError('bad planet shield');
  const threshold = (id: string): RetreatThreshold => options.retreatThresholds?.[id] ?? 1;
  const seats: Seat[] = [
    ...stacks.map((s) => seatStack('A', s.contributionId, s.playerId, s.fleet, s.damage, false, threshold(s.contributionId))),
    ...defendingLine.map((s) => seatStack('B', s.stackId, s.playerId, s.fleet, s.damage, !s.maintenanceExempt, threshold(s.stackId))),
  ];

  const formations: CombatSimConfig['formations'] = {};
  if (options.formations?.attack) formations.A = options.formations.attack;
  if (options.formations?.defence) formations.B = options.formations.defence;
  const { result: battle, replay } = simulateBattle(
    { stacks: seats.map((s) => s.input), formations, aegis: { B: { maxShield: shield } } },
    { record: options.record ?? false, attackerVisible: options.attackerVisible ?? true },
  );

  const engine: readonly Combat2DStackOutcome[] = battle.stacks;
  const standing = (team: TeamId): boolean =>
    engine.some((o) => o.team === team && fleetCount(fleetDiff(o.survivors, o.retreated)) > 0);
  const shieldLeft = Math.max(0, battle.summary.teams.B.aegisRemaining);

  const fates: StackFate[] = seats.map((seat, i) => {
    const o = engine[i]!;
    const survivors: Fleet = { ...o.survivors };
    const retreated: Fleet = { ...o.retreated };
    const losses: Fleet = { ...o.losses };
    const survivorDamage: HpDamageLot[] = [...o.survivorDamage];
    const rear = lotsFleet(seat.rear);
    const fled = o.retreatTriggeredSec !== null && fleetCount(o.retreated) > 0;
    const enemy: TeamId = seat.team === 'A' ? 'B' : 'A';
    // No dome clause: past 60 s the overheat (E9) takes any dome down while an attacker stands.
    const covered = standing(seat.team) || !standing(enemy);
    if (fled || covered) {
      addFleet(survivors, rear);
      if (fled) addFleet(retreated, rear);
      survivorDamage.push(...seat.rear.filter(isWound));
    } else {
      addFleet(losses, rear);
    }
    return { survivors, retreated, losses, survivorDamage };
  });

  const merged = (team: TeamId, pick: (f: StackFate, s: Seat) => Fleet): Fleet => {
    const out: Fleet = {};
    seats.forEach((s, i) => { if (s.team === team) addFleet(out, pick(fates[i]!, s)); });
    return out;
  };
  const attackerSurvivors = merged('A', (f) => f.survivors);
  const defenderSurvivors = merged('B', (f) => f.survivors);
  const attackerLosses = merged('A', (f) => f.losses);
  const defenderLosses = merged('B', (f) => f.losses);
  const defenderSent = merged('B', (_, s) => s.sent);
  const defenderRetreated = merged('B', (f) => f.retreated);

  const defenceSalvage: Fleet = {};
  for (const [hull, n] of fleetEntries(defenderLosses)) {
    if (!HULLS[hull].ground) continue;
    const back = Math.floor(n * COMBAT.defenceSalvage);
    if (back > 0) defenceSalvage[hull] = back;
  }
  // Live maintenance rule: an attack with no ship fit to fight cannot take the world.
  const unableToFight = !seats.some((s) => s.team === 'A' && Object.values(s.input.counts).some((n) => n > 0));
  const { grade, lossRatio } = gradeDefence(
    fleetValue(defenderSent),
    fleetDiff(defenderSurvivors, defenderRetreated),
    shieldLeft,
    unableToFight,
  );

  const contributions: JointContributionOutcome[] = [];
  const defenders: DefenderOutcome[] = [];
  seats.forEach((s, i) => {
    const f = fates[i]!;
    if (s.team === 'A') {
      contributions.push({
        contributionId: s.id, playerId: s.playerId, sent: s.sent, survivors: f.survivors, retreated: f.retreated,
        losses: f.losses, lossValue: fleetValue(f.losses), hullDamage: engine[i]!.hullDamage, survivorDamage: f.survivorDamage,
      });
    } else {
      defenders.push({
        stackId: s.id, playerId: s.playerId, sent: s.sent, survivors: f.survivors, retreated: f.retreated, losses: f.losses,
        lossValue: Math.max(0, fleetValue(f.losses) - (defenders.length === 0 ? fleetValue(defenceSalvage) : 0)),
        survivorDamage: f.survivorDamage,
      });
    }
  });

  const result: BattleResult = {
    grade,
    lossRatio,
    rounds: [],
    shieldLeft,
    shieldProtectedArmed: Math.min(shield, battle.summary.teams.B.aegisAbsorbedWhileArmed),
    attackerSurvivors,
    defenderSurvivors,
    attackerRetreated: merged('A', (f) => f.retreated),
    defenderRetreated,
    attackerLosses,
    defenderLosses,
    attackerLossValue: fleetValue(attackerLosses),
    defenderLossValue: Math.max(0, fleetValue(defenderLosses) - fleetValue(defenceSalvage)),
    defenceSalvage,
    attackerDamage: contributions.flatMap((o) => o.survivorDamage),
    defenderDamage: defenders.flatMap((o) => o.survivorDamage),
    contributions,
    defenders,
  };
  return replay ? { result, replay } : { result };
}
