import {
  CAPSULES, SHIPS, SHIP_TYPES, armyCapacity, capsuleSlots, levelsOf, researchStep, templateBase, withFreeCapsules,
  type CapsuleCounts, type CapsuleType, type ShipType,
} from '../../src/base2d/index.js';
import { battleResult, createBattle, formationPlaces, queueBattleCapsules, stepBattle, type BattleState, type FleetShip } from '../../src/siege2d/index.js';

/**
 * THE FAZ 5 TOURNAMENT (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md step 5.5). A KM's realistic fleet, with the
 * capsules its lab holds, raids that KM's template base held by a home fleet of half its room: field, then siege. A
 * simple player throws one capsule every few seconds where a player would. Only raids that win the field count.
 */
const MIX: Partial<Record<ShipType, number>> = { SHIELD: 0.18, BULWARK: 0.12, SNIPER: 0.3, SWARM: 0.1, REPAIR: 0.1, BOMBER: 0.1, SHREDDER: 0.05, HUNTER: 0.05 };
const HOME: Partial<Record<ShipType, number>> = { SHIELD: 0.2, BULWARK: 0.15, SNIPER: 0.35, SWARM: 0.1, REPAIR: 0.1, SHREDDER: 0.05, HUNTER: 0.05 };
const HOME_SHARE = 0.5;
const GUNS: ReadonlySet<string> = new Set(['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON']);
const SIDES = ['N', 'E', 'S', 'W'] as const;

const labAt = (km: number): number => levelsOf('RESEARCH_LAB').filter((l) => l.km <= km).length;

function levelAt(ship: ShipType, km: number): number {
  const lab = labAt(km);
  let level = 1;
  for (;;) {
    const step = researchStep(ship, level);
    if (!step || step.lab > lab) return level;
    level++;
  }
}

/** Ships of `mix` (shares of room) open at `km`, at the level its lab reaches; Snipers fill what is left. */
function fleetOf(mix: Partial<Record<ShipType, number>>, room: number, km: number): FleetShip[] {
  const open = SHIP_TYPES.filter((t) => (mix[t] ?? 0) > 0 && SHIPS[t].unlockKm <= km);
  const sum = open.reduce((n, t) => n + mix[t]!, 0);
  const out: FleetShip[] = [];
  let left = room;
  for (const t of open) {
    const n = Math.floor((room * mix[t]!) / sum / SHIPS[t].housing);
    for (let i = 0; i < n; i++) out.push({ ship: t, level: levelAt(t, km), hpLost: 0 });
    left -= n * SHIPS[t].housing;
  }
  const filler = open.find((t) => t === 'SNIPER') ?? open[0]!;
  while (left >= SHIPS[filler].housing) { out.push({ ship: filler, level: levelAt(filler, km), hpLost: 0 }); left -= SHIPS[filler].housing; }
  return out;
}

/** The capsules a player brings at `km`: the lab's slots filled in this order, plus the free one. */
function loadout(km: number): CapsuleCounts {
  const lab = levelsOf('CAPSULE_LAB').filter((l) => l.km <= km).length;
  const order: CapsuleType[] = ['RAGE', 'BREAKER', 'MEND', 'SMOKE', 'RAGE', 'PLASMA', 'RAGE'];
  const open = order.filter((c) => CAPSULES[c].labLevel <= lab);
  const out: CapsuleCounts = {};
  for (let i = 0; i < capsuleSlots(lab) && open.length > 0; i++) { const c = open[i % open.length]!; out[c] = (out[c] ?? 0) + 1; }
  return withFreeCapsules(out);
}

/** In the siege, one capsule every 3 s at most: mend a hurt fleet, break the wall it hits, smoke or burn the near gun, rage a fight. */
function throwSome(b: BattleState, left: CapsuleCounts, last: { t: number }): void {
  if (b.phase !== 'SIEGE' || b.tick - last.t < 90 || b.tick % 15 !== 0) return;
  const s = b.siege;
  const us = s.units.filter((u) => u.alive && u.team === 'ATTACK');
  if (us.length === 0) return;
  const cx = us.reduce((n, u) => n + u.x, 0) / us.length, cy = us.reduce((n, u) => n + u.y, 0) / us.length;
  const hp = us.reduce((n, u) => n + u.hp, 0) / us.reduce((n, u) => n + u.maxHp, 0);
  const guns = s.buildings.filter((x) => x.alive && x.isDefense);
  let near: (typeof guns)[number] | null = null, nearD = Number.POSITIVE_INFINITY;
  for (const g of guns) { const d = Math.hypot(g.cx - cx, g.cy - cy); if (d < nearD) { near = g; nearD = d; } }
  const fight = us.filter((u) => u.target).length / us.length;
  const wall = us.find((u) => u.target?.kind === 'WALL')?.target;
  const use = (c: CapsuleType, x: number, y: number): boolean => {
    if ((left[c] ?? 0) <= 0) return false;
    left[c]!--;
    last.t = b.tick;
    queueBattleCapsules(b, [{ tick: b.tick, capsule: c, x, y }]);
    return true;
  };
  if (hp < 0.7 && (use('MEND', cx, cy) || use('FIELD_MEND', cx, cy))) return;
  if (wall && use('BREAKER', (wall.idx % 42) + 0.5, Math.floor(wall.idx / 42) + 0.5)) return;
  if (guns.some((g) => g.targetIdx >= 0) && near && nearD < 9 && use('SMOKE', near.cx, near.cy)) return;
  if (fight > 0.5 && use('RAGE', cx, cy)) return;
  if (near && nearD < 9) use('PLASMA', near.cx, near.cy);
}

export interface TournamentRaid { km: number; seed: number; stars: number; percent: number }

/** Every field-winning raid at `km` over seeds 1..`seeds`; `lower` takes the base's guns, walls and traps one level down. */
export function tournament(km: number, seeds: number, lower = false): TournamentRaid[] {
  const out: TournamentRaid[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const layout = templateBase(km, seed).map((i) =>
      lower && (GUNS.has(i.type) || i.kind === 'WALL' || i.kind === 'TRAP') ? { ...i, level: Math.max(1, i.level - 1) } : i);
    const hangars = layout.filter((i) => i.type === 'FLEET_HANGAR').map((h) => ({ id: h.id, type: 'FLEET_HANGAR' as const, level: h.level }));
    const room = armyCapacity(hangars);
    const fleet = fleetOf(MIX, room, km);
    const home = fleetOf(HOME, Math.round(room * HOME_SHARE), km);
    const b = createBattle({
      layout, seed, fleet, plan: { side: SIDES[seed % 4]!, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') },
      held: [{ buildingId: hangars[0]!.id, ships: home }], formation: 'STANDARD',
    });
    const left = loadout(km);
    const last = { t: -999 };
    while (!b.finished) { throwSome(b, left, last); stepBattle(b); }
    if (b.field.winner !== 'ATTACK') continue;
    const r = battleResult(b);
    out.push({ km, seed, stars: r.stars, percent: r.percent });
  }
  return out;
}
