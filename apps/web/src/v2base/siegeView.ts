import { destructionPercent, lootTaken, starsOf, type LayoutItem, type LootTable, type ShipType, type StoredResource } from '@astera/rules/base2d';
import { SIEGE, siegeResult, type SiegeState } from '@astera/rules/siege2d';
import { sceneItems, type SceneItem } from './baseView.js';
import { KIT_OBSTACLES } from './kitModels.js';
import type { Motion } from './machines.js';

/**
 * WHAT THE LIVE RAID DRAWS (notebook §10.7, step 4.7b). The field from the siege as it stands:
 * a fallen building is rubble (the kit's rubble pile), a broken wall is gone, an armed trap and an
 * unrevealed defense are not there until they act. `SiegeWatcher` names the moments the effects
 * tell; `unitSprites` the ships on the field.
 */
const RUBBLE = KIT_OBSTACLES.DEBRIS!.node;
const N = 42;

export function fieldItems(layout: readonly LayoutItem[], siege: SiegeState | null): SceneItem[] {
  const items = sceneItems(layout);
  if (!siege) return items;
  const byId = new Map(siege.buildings.map((b) => [b.id, b]));
  const traps = new Map(siege.traps.map((t) => [t.id, t]));
  return items.flatMap((item): SceneItem[] => {
    if (item.kind === 'WALL') return siege.walls[item.y * N + item.x]! > 0 ? [item] : [];
    if (item.kind === 'TRAP') return traps.get(item.id)?.armed === false ? [{ ...item, ruin: true }] : [];
    if (item.kind !== 'BUILDING') return [item];
    const b = byId.get(item.id);
    if (!b) return [item];
    if (!b.alive) return [{ ...item, ruin: true, node: RUBBLE, yaw: 0, scale: item.size / 2 }];
    return b.revealed ? [item] : [];
  });
}

/** SHOT: a defense (or a defending ship) fires; BLOW: an attacking ship strikes; HIT: a building (`id`) loses health; TRAP: a trap goes off; FALL: a building falls. */
export interface SiegeMoment { kind: 'SHOT' | 'BLOW' | 'HIT' | 'TRAP' | 'FALL'; id?: string; x0: number; y0: number; x1: number; y1: number }

/** Compares each frame with the last: a defense that just fired, a trap that just went off, a building that just fell. */
export class SiegeWatcher {
  private cooldown: number[] = [];
  private unitCooldown: number[] = [];
  private armed: boolean[] = [];
  private alive: boolean[] = [];
  private hp: number[] = [];

  observe(s: SiegeState): SiegeMoment[] {
    const out: SiegeMoment[] = [];
    for (const b of s.buildings) {
      const target = s.units[b.targetIdx];
      if (b.isDefense && b.cooldown > (this.cooldown[b.idx] ?? 0) && target) out.push({ kind: 'SHOT', x0: b.cx, y0: b.cy, x1: target.x, y1: target.y });
      this.cooldown[b.idx] = b.cooldown;
    }
    for (const u of s.units) {
      const at = u.alive && !u.healer && u.cooldown > (this.unitCooldown[u.idx] ?? 0) ? aimOf(s, u.target) : null;
      if (at) out.push({ kind: u.team === 'ATTACK' ? 'BLOW' : 'SHOT', x0: u.x, y0: u.y, x1: at.x, y1: at.y });
      this.unitCooldown[u.idx] = u.cooldown;
    }
    for (const t of s.traps) {
      if ((this.armed[t.idx] ?? true) && !t.armed) out.push({ kind: 'TRAP', x0: t.cx, y0: t.cy, x1: t.cx, y1: t.cy });
      this.armed[t.idx] = t.armed;
    }
    for (const b of s.buildings) {
      if (b.alive && b.hp < (this.hp[b.idx] ?? b.hp)) out.push({ kind: 'HIT', id: b.id, x0: b.cx, y0: b.cy, x1: b.cx, y1: b.cy });
      this.hp[b.idx] = b.hp;
      if ((this.alive[b.idx] ?? true) && !b.alive) out.push({ kind: 'FALL', x0: b.cx, y0: b.cy, x1: b.cx, y1: b.cy });
      this.alive[b.idx] = b.alive;
    }
    return out;
  }
}

/** Where a ship's target stands: a building's centre, a wall tile's centre, a ship. */
function aimOf(s: SiegeState, target: SiegeState['units'][number]['target']): { x: number; y: number } | null {
  if (!target) return null;
  if (target.kind === 'BUILDING') { const b = s.buildings[target.idx]; return b ? { x: b.cx, y: b.cy } : null; }
  if (target.kind === 'WALL') return { x: (target.idx % N) + 0.5, y: Math.floor(target.idx / N) + 0.5 };
  const u = s.units[target.idx];
  return u ? { x: u.x, y: u.y } : null;
}

/** A hurt building still standing (CoC shows its bar only once it is hit); at half health or less it smokes, at a quarter it burns. */
export interface BuildingBar { id: string; x: number; y: number; size: number; health: number; smoking: boolean; burning: boolean }

export function buildingBars(s: SiegeState): BuildingBar[] {
  return s.buildings.filter((b) => b.alive && b.revealed && b.hp < b.maxHp).map((b) => {
    const health = b.maxHp > 0 ? b.hp / b.maxHp : 0;
    return { id: b.id, x: b.cx, y: b.cy, size: b.size, health, smoking: health <= 0.5, burning: health <= 0.25 };
  });
}

export interface UnitSprite { idx: number; ship: ShipType; team: 'ATTACK' | 'DEFENSE'; x: number; y: number; health: number; faded: boolean }

export function unitSprites(s: SiegeState): UnitSprite[] {
  return s.units.filter((u) => u.alive).map((u) => ({
    idx: u.idx, ship: u.ship, team: u.team, x: u.x, y: u.y, health: u.maxHp > 0 ? u.hp / u.maxHp : 0, faded: u.stealth > 0,
  }));
}

/** The live score: destruction, stars, and the battle's seconds left (3 minutes from the first drop). */
export function liveScore(s: SiegeState): { percent: number; stars: number; secondsLeft: number } {
  const percent = destructionPercent(s.buildings.filter((b) => !b.alive).length, s.countedBuildings);
  const cc = s.buildings.some((b) => b.type === 'COMMAND_CENTER' && !b.alive);
  return { percent, stars: starsOf(percent, cc), secondsLeft: Math.max(0, Math.ceil((SIEGE.maxTicks - s.tick) / SIEGE.tickRate)) };
}

/** A turn's speed: most of the way round in a fifth of a second. */
const TURN_RATE = 12;

/** Which way each ship points (the kit's noses point down +z): where it flies, or what it strikes when it hardly moves. */
export class Headings {
  private at = new Map<number, { x: number; y: number; yaw: number }>();

  observe(s: SiegeState, seconds: number): void {
    const k = 1 - Math.exp(-TURN_RATE * seconds);
    for (const u of s.units) {
      if (!u.alive) { this.at.delete(u.idx); continue; }
      const was = this.at.get(u.idx);
      const dx = u.x - (was?.x ?? u.x);
      const dy = u.y - (was?.y ?? u.y);
      const aim = aimOf(s, u.target);
      const moving = Math.hypot(dx, dy) > 0.002;
      const want = moving ? Math.atan2(dx, dy) : aim ? Math.atan2(aim.x - u.x, aim.y - u.y) : was?.yaw ?? Math.PI;
      const turn = was ? Math.atan2(Math.sin(want - was.yaw), Math.cos(want - was.yaw)) * k : 0;
      const yaw = was ? (seconds >= 1 ? want : was.yaw + turn) : want;
      this.at.set(u.idx, { x: u.x, y: u.y, yaw });
    }
  }

  yaw(idx: number): number {
    return this.at.get(idx)?.yaw ?? 0;
  }
}

/** Where each defense with a target points, by building id. */
export function gunAims(s: SiegeState): Map<string, number> {
  const out = new Map<string, number>();
  for (const b of s.buildings) {
    const target = s.units[b.targetIdx];
    if (b.isDefense && b.alive && b.revealed && target?.alive) out.set(b.id, Math.atan2(target.x - b.cx, target.y - b.cy));
  }
  return out;
}

/** What the attacker has taken so far: the server's own sum on the siege as it stands. */
export function liveLoot(s: SiegeState, table: LootTable): Record<StoredResource, number> {
  return lootTaken(table, siegeResult(s).destroyed).total;
}

/** Guns painted in several directions; the rest shoot up or all round. */
const TURNS: readonly string[] = ['BASTION', 'HARPOON'];
const HIT_MS = 160;

/** How the buildings move in battle: guns swing to their targets, and one just struck dips and comes back. */
export class SiegeMotion {
  private hits = new Map<string, number>();
  private yaw = new Map<string, { yaw: number; at: number }>();
  private aims: { siege: SiegeState; tick: number; units: number; map: Map<string, number> } | null = null;

  hit(id: string, ms: number): void {
    this.hits.set(id, ms);
  }

  /** `seconds` is the scene's clock, `ms` the one `hit` is told. */
  of(siege: SiegeState | null): (item: Pick<SceneItem, 'id' | 'type'>, seconds: number, ms: number) => Motion | null {
    return (item, seconds, ms) => {
      const since = ms - (this.hits.get(item.id) ?? -Infinity);
      const stretch = since >= 0 && since < HIT_MS ? 1 - 0.09 * Math.sin((since / HIT_MS) * Math.PI) : 1;
      const turns = siege !== null && TURNS.includes(item.type);
      if (!turns) return stretch === 1 ? null : { stretch };
      if (this.aims?.siege !== siege || this.aims.tick !== siege.tick || this.aims.units !== siege.units.length) this.aims = { siege, tick: siege.tick, units: siege.units.length, map: gunAims(siege) };
      const want = this.aims.map.get(item.id);
      const was = this.yaw.get(item.id);
      if (want === undefined) return was ? { heading: was.yaw, stretch } : stretch === 1 ? null : { stretch };
      const from = was ?? { yaw: 0, at: seconds };
      const k = 1 - Math.exp(-TURN_RATE * Math.max(0, Math.min(0.1, seconds - from.at)));
      const yaw = from.yaw + Math.atan2(Math.sin(want - from.yaw), Math.cos(want - from.yaw)) * k;
      this.yaw.set(item.id, { yaw, at: seconds });
      return { heading: yaw, stretch };
    };
  }
}

/** What `fieldItems` depends on: the same key, the same field (a raid's field only ever loses walls and gains reveals). */
export function fieldKey(s: SiegeState): string {
  let walls = 0;
  for (const hp of s.walls) if (hp > 0) walls++;
  const fallen = s.buildings.filter((b) => !b.alive).length;
  const revealed = s.buildings.filter((b) => b.revealed).length;
  const armed = s.traps.filter((t) => t.armed).length;
  return [fallen, revealed, walls, armed].join(':');
}
