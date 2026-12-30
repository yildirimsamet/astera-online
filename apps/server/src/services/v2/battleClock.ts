import type { CapsuleCounts, LayoutItem, SiegeBoosts } from '@astera/rules/base2d';
import { CHALLENGE, SCOUT_WINDOW_S, challengeWeek, isPlanCommand, runBattle, validateBattle, type BattleCommand, type BattleCommander, type BattleState, type FleetShip, type Formation, type HeldShips } from '@astera/rules/siege2d';
import { GameError } from '../planet.js';

/**
 * THE BATTLE'S CLOCK AND THE CHEAT CHECKS BY IT, shared by a raid (`siege.ts`, `raids.ts`) and a mock battle
 * (`mockBattles.ts`): what the server takes from a client and when, when a battle is over, and the second fight that
 * decides it (EN-21).
 */
const TICK_MS = 1000 / 30;
/** Commands may run this far ahead of the server's clock (network and frame jitter). */
const SLACK_TICKS = 60;
const LATE_TICKS = 150;
/** The rules' scout window (60 s to choose the field, 90 to line up, 15 grace), then the fleet turns home unspent. */
export const SCOUT_MS = SCOUT_WINDOW_S * 1000;
/** Plan §4.3-5: a live battle is resolved 30 s after the attacker's last word, or 225 s after the first drop. */
export const SILENCE_MS = 30_000;
export const TTL_MS = 225_000;
/** A battle that still cannot be settled this long after its end is called off (owner 2026-12-22). */
export const CALL_OFF_MS = 60_000;

/** What the clock reads of a stored battle. */
interface Clocked { committedAt: Date | null; lastHeartbeatAt: Date | null }
/** What its commands are checked against. */
interface Commanded {
  fleet: readonly FleetShip[];
  capsules: CapsuleCounts | null;
  commands: readonly BattleCommand[];
  commander?: BattleCommander | null;
  snapshot: { garrisons: readonly HeldShips[]; attackerCommander?: BattleCommander; defenderCommander?: BattleCommander } | null;
}
/** What it is fought on, frozen at the scout. */
export interface BattleGround {
  layout: LayoutItem[];
  garrisons: readonly HeldShips[];
  formation?: Formation;
  silenced?: boolean;
  boosts?: SiegeBoosts;
  fieldOnly?: true;
  attackerCommander?: BattleCommander;
  defenderCommander?: BattleCommander;
}

export const badCommands = (index: number, code: string) => new GameError('BAD_COMMANDS', `Command ${String(index)} refused: ${code}`, 409, { index, code });

export const elapsed = (battle: Pick<Clocked, 'committedAt'>, now: Date): number => Math.floor((now.getTime() - (battle.committedAt ?? now).getTime()) / TICK_MS);
/** How long a battle of that many ticks lasts. */
export const lengthMs = (ticks: number): number => Math.ceil(ticks * TICK_MS);
/** The battle's tick when the commander was last heard (a checkpoint, the commit). */
export const heard = (battle: Clocked): number => (battle.lastHeartbeatAt ? elapsed(battle, battle.lastHeartbeatAt) : 0);

/** A live battle nobody will add to any more: past its TTL, or 30 s without a word. */
export const battleOver = (battle: Pick<Clocked, 'lastHeartbeatAt'> & { ttlAt: Date | null }, now: Date): boolean =>
  (battle.ttlAt !== null && battle.ttlAt <= now) || (battle.lastHeartbeatAt !== null && battle.lastHeartbeatAt.getTime() + SILENCE_MS <= now.getTime());

/**
 * New commands (the plan, orders, capsules) checked against the clock, the fleet and the carried capsules. None ahead of
 * the clock, and none older than the last word heard from the commander (R2 S2: the client sends what it has every
 * 2 s, so an older one would rewrite the battle with hindsight); `LATE_TICKS` covers a slow line.
 */
export function addCommands(battle: Commanded, next: readonly BattleCommand[], elapsedTicks: number, heardTicks: number): BattleCommand[] {
  const ahead = next.findIndex((d) => d.tick > elapsedTicks + SLACK_TICKS);
  if (ahead >= 0) throw badCommands(ahead, 'FUTURE');
  const late = next.findIndex((d) => d.tick < heardTicks - LATE_TICKS);
  if (late >= 0) throw badCommands(late, 'LATE');
  const all = [...battle.commands, ...next];
  const checked = validateBattle(all, battle.fleet, battle.capsules ?? {}, battle.snapshot?.garrisons ?? [], shipsOf(battle));
  if (!checked.ok) throw badCommands(Math.max(0, checked.index - battle.commands.length), checked.code);
  return all;
}

/** Every command of a battle its commander ends now, the end itself checked too: not before the last command, not ahead of the clock. */
export function endCommands(battle: Clocked & Commanded, input: { commands: readonly BattleCommand[]; endTick?: number }, now: Date): BattleCommand[] {
  const clockTicks = elapsed(battle, now);
  const commands = addCommands(battle, input.commands, clockTicks, heard(battle));
  const last = commands.reduce((m, c) => Math.max(m, c.tick), 0);
  if (input.endTick !== undefined && (input.endTick < last || input.endTick > clockTicks + SLACK_TICKS)) {
    throw new GameError('BAD_END', 'The battle cannot end at that moment', 409);
  }
  return commands;
}

/** The Commander Ships of a battle, as `validateBattle` and the engine take them. */
const shipsOf = (battle: Commanded): { attacker?: BattleCommander; defender?: BattleCommander } => {
  const attacker = battle.snapshot?.attackerCommander ?? battle.commander ?? undefined, defender = battle.snapshot?.defenderCommander;
  return { ...(attacker ? { attacker } : {}), ...(defender ? { defender } : {}) };
};

/** The battle again from its stored inputs alone, to its end or to the surrender at `endTick`. From `aloneFrom` on nobody commands its Commander Ship. */
export function fightAgain(battle: Commanded & { id: string; seed: number; snapshot: BattleGround }, endTick: number | null, aloneFrom: number | null = null): BattleState {
  const { snapshot: snap } = battle;
  const ships = shipsOf(battle);
  const checked = validateBattle(battle.commands, battle.fleet, battle.capsules ?? {}, snap.garrisons, ships);
  if (!checked.ok) throw new Error(`battle ${battle.id} stored an invalid command: ${checked.code}`);
  return runBattle({
    layout: snap.layout, seed: battle.seed, fleet: battle.fleet, held: snap.garrisons, formation: snap.formation ?? 'STANDARD',
    silenced: snap.silenced ?? false, ...(snap.boosts ? { boosts: snap.boosts } : {}), ...(snap.fieldOnly ? { fieldOnly: true } : {}),
    ...(ships.attacker ? { attackerCommander: ships.attacker } : {}), ...(ships.defender ? { defenderCommander: ships.defender } : {}),
    ...(aloneFrom === null ? {} : { autoCommanderFrom: aloneFrom }),
  }, battle.commands, endTick);
}

/** From when nobody commanded a battle that ended without its commander: after the last word heard and the last command given (phase 14, B4). */
export const aloneSince = (battle: Clocked & Commanded): number => Math.max(heard(battle), ...battle.commands.map((c) => c.tick + (isPlanCommand(c) ? 0 : 1)));

/** The commands of a battle with the ability uses its Commander Ship chose itself before `until`: what was seen, to be fought and watched again. */
export const withSoloCasts = (commands: readonly BattleCommand[], fought: BattleState, until = Infinity): BattleCommand[] =>
  [...commands, ...fought.soloCasts.filter((tick) => tick < until).map((tick) => ({ tick, hero: true as const }))];

/** The last challenge week that is final at `now`; 0 before the first one is. */
export const finalWeek = (now: Date): number => challengeWeek(now.getTime() - CHALLENGE.finalMs) - 1;
