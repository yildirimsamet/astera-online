import { destructionPercent, starsOf, type LayoutItem, type ShipType } from '@astera/rules/base2d';
import { SIEGE, type SiegeState } from '@astera/rules/siege2d';
import { sceneItems, type SceneItem } from './baseView.js';
import { KIT_OBSTACLES } from './kitModels.js';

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
    if (item.kind === 'TRAP') return traps.get(item.id)?.armed === false ? [item] : [];
    if (item.kind !== 'BUILDING') return [item];
    const b = byId.get(item.id);
    if (!b) return [item];
    if (!b.alive) return [{ ...item, node: RUBBLE, yaw: 0 }];
    return b.revealed ? [item] : [];
  });
}

/** SHOT: a defense (or a defending ship) fires; BLOW: an attacking ship strikes; TRAP: a trap goes off; FALL: a building falls. */
export interface SiegeMoment { kind: 'SHOT' | 'BLOW' | 'TRAP' | 'FALL'; x0: number; y0: number; x1: number; y1: number }

/** Compares each frame with the last: a defense that just fired, a trap that just went off, a building that just fell. */
export class SiegeWatcher {
  private cooldown: number[] = [];
  private unitCooldown: number[] = [];
  private armed: boolean[] = [];
  private alive: boolean[] = [];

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

/** A hurt building still standing (CoC shows its bar only once it is hit); at half health or less it smokes. */
export interface BuildingBar { id: string; x: number; y: number; size: number; health: number; smoking: boolean }

export function buildingBars(s: SiegeState): BuildingBar[] {
  return s.buildings.filter((b) => b.alive && b.revealed && b.hp < b.maxHp).map((b) => {
    const health = b.maxHp > 0 ? b.hp / b.maxHp : 0;
    return { id: b.id, x: b.cx, y: b.cy, size: b.size, health, smoking: health <= 0.5 };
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
