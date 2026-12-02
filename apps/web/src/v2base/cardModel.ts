import {
  OBSTACLES, applyCommand, collectorResource, isTrap, levelsOf, speedUpGems, stockOf,
  type BaseCommand, type BaseDoc, type StoredResource,
} from '@astera/rules/base2d';

/**
 * A TAPPED THING'S CARD (notebook §10.7, step 4.4). The refusal is what the same command would
 * get from the server (`applyCommand` on the settled base), so the card never promises a press
 * the server will refuse. `doc` must be settled to `now`.
 */
export interface Card {
  id: string;
  type: string;
  kind: 'BUILDING' | 'WALL' | 'TRAP' | 'OBSTACLE';
  level: number;
  upgrading: { endsAt: number; totalMs: number; finishGems: number } | null;
  /** The next level; null at the last one (and for debris). */
  next: { level: number; km: number; cost: number; resource: string; seconds: number; refusal: string | null } | null;
  collect: { resource: StoredResource; amount: number } | null;
  clear: { cost: number; resource: StoredResource; seconds: number; refusal: string | null } | null;
}

const refusalOf = (doc: BaseDoc, cmd: BaseCommand, now: number): string | null => {
  const r = applyCommand(doc, cmd, now);
  return r.ok ? null : r.code;
};

export function cardOf(doc: BaseDoc, id: string, now: number): Card | null {
  const obstacle = doc.obstacles.find((o) => o.id === id);
  if (obstacle) {
    const kind = OBSTACLES[obstacle.type];
    return {
      id, type: obstacle.type, kind: 'OBSTACLE', level: 0, upgrading: null, next: null, collect: null,
      clear: kind ? { cost: kind.cost, resource: kind.resource, seconds: kind.seconds, refusal: refusalOf(doc, { kind: 'CLEAR', id }, now) } : null,
    };
  }
  const b = doc.econ.buildings.find((x) => x.id === id);
  if (!b) return null;
  const levels = levelsOf(b.type);
  const upcoming = levels[b.level];
  const kind = b.type === 'ENERGY_WALL' ? 'WALL' : isTrap(b.type) ? 'TRAP' : 'BUILDING';
  const upgrading = b.upgradeEndsAt !== undefined && b.upgradeEndsAt > now && upcoming
    ? { endsAt: b.upgradeEndsAt, totalMs: upcoming.seconds * 1000, finishGems: speedUpGems(Math.ceil((b.upgradeEndsAt - now) / 1000)) }
    : null;
  const resource = collectorResource(b.type);
  const held = stockOf(b);
  return {
    id, type: b.type, kind, level: b.level, upgrading,
    next: upcoming && !upgrading
      ? { level: upcoming.level, km: upcoming.km, cost: upcoming.cost, resource: upcoming.resource, seconds: upcoming.seconds, refusal: refusalOf(doc, { kind: 'UPGRADE', id }, now) }
      : null,
    collect: resource !== undefined && held > 0 ? { resource, amount: held } : null,
    clear: null,
  };
}
