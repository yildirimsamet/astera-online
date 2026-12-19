import { describe, expect, it } from 'vitest';
import {
  isAsteraBuilding,
  COC_BUILDINGS, COC_COUNTS_PER_KM, V2_HIDDEN_BUILDINGS, V2_WALLS_ENABLED, canLeave, gateLimit, isBaseItemType, levelsOf, limitAt, spanAt, templateBase, validateLayout,
  type BaseItemType, type LayoutItem,
} from '../src/base2d/index.js';
import { sampleKm5Base } from '../src/siege2d/samples.js';

/**
 * v2 STEP 5.1 (notebook §10.7; plan Faz 5 "KM 1–8 hazır üs şablonları"). A ready base for any
 * Command Center level, grown from a seed: legal by the same layout rule a player's base meets,
 * every building, wall and trap the level allows, each at a level that Command Center allows, the
 * Command Center and storages inside some defense's reach. The same seed gives the same base.
 */
const KMS = [1, 2, 3, 4, 5, 6, 7, 8];
const SEEDS = [1, 7, 42, 9001];

/** The highest level of a type a Command Center at `km` allows. */
function maxLevel(type: BaseItemType, km: number): number {
  if (type === 'COMMAND_CENTER') return km;
  let top = 0;
  levelsOf(type).forEach((l, i) => { if (l.km <= km) top = i + 1; });
  return top;
}
const centre = (i: LayoutItem) => { const { w, h } = spanAt(i); return { x: i.x + w / 2, y: i.y + h / 2 }; };

describe('v2 base templates', () => {
  it('is a legal base at every Command Center level, for any seed', () => {
    for (const km of KMS) for (const seed of SEEDS) {
      const base = templateBase(km, seed);
      expect(validateLayout(base, km), `km ${String(km)} seed ${String(seed)}`).toEqual({ ok: true });
    }
  });

  it('holds everything the level allows, each at a level it allows', () => {
    for (const km of KMS) {
      const base = templateBase(km, 3);
      for (const type of Object.keys(COC_COUNTS_PER_KM[km] ?? {}).filter(isBaseItemType)) {
        // A type whose first level the Command Center does not yet allow cannot stand (CoC's Clan Castle at TH1); a hidden one never does.
        expect(base.filter((i) => i.type === type).length, `km ${String(km)} ${type}`).toBe(!V2_HIDDEN_BUILDINGS.has(type) && maxLevel(type, km) > 0 ? limitAt(type, km) : 0);
      }
      expect(base.filter((i) => i.type === 'REPAIR_YARD').length).toBe(limitAt('REPAIR_YARD', km));
      for (const i of base) {
        if (i.kind === 'OBSTACLE') continue;
        expect(i.level, `${i.type} at km ${String(km)}`).toBeGreaterThanOrEqual(1);
        expect(i.level, `${i.type} at km ${String(km)}`).toBeLessThanOrEqual(maxLevel(i.type, km));
      }
      expect(base.find((i) => i.type === 'COMMAND_CENTER')?.level).toBe(km);
    }
  });

  it('grows the same base from the same seed, another from another', () => {
    expect(templateBase(5, 11)).toEqual(templateBase(5, 11));
    expect(templateBase(5, 11)).not.toEqual(templateBase(5, 12));
  });

  it('keeps the Command Center and every storage inside some defense reach', () => {
    for (const km of KMS) for (const seed of SEEDS) {
      const base = templateBase(km, seed);
      const guns = base.flatMap((i) => {
        const combat = i.kind === 'BUILDING' && !isAsteraBuilding(i.type) ? COC_BUILDINGS[i.type].combat : undefined;
        return combat ? [{ at: centre(i), max: combat.range / 100, min: combat.minRange / 100 }] : [];
      });
      for (const kept of base.filter((i) => i.type === 'COMMAND_CENTER' || i.type.endsWith('_STORAGE'))) {
        const c = centre(kept);
        const covered = guns.some((g) => { const d = Math.hypot(g.at.x - c.x, g.at.y - c.y); return d <= g.max && d >= g.min; });
        expect(covered, `${kept.type} at km ${String(km)} seed ${String(seed)}`).toBe(true);
      }
    }
  });

  it('lays its walls as lines, not scattered blocks', () => {
    for (const km of KMS.filter((k) => maxLevel('ENERGY_WALL', k) > 0 && limitAt('ENERGY_WALL', k) > 0)) {
      const walls = templateBase(km, 5).filter((i) => i.kind === 'WALL');
      const at = new Set(walls.map((w) => `${String(w.x)},${String(w.y)}`));
      const alone = walls.filter((w) => ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at.has(`${String(w.x + dx!)},${String(w.y + dy!)}`)));
      expect(alone.length, `km ${String(km)}`).toBe(0);
    }
  });

  it('places gates within limit on KM 3..8 templates (none while walls are hidden) and lets every FLEET_HANGAR reach (0,0)', () => {
    for (const km of [3, 4, 5, 6, 7, 8]) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const base = templateBase(km, seed);
      const gates = base.filter((i) => i.kind === 'WALL' && i.gate === true);
      expect(gates.length > 0, `km ${String(km)} seed ${String(seed)}`).toBe(V2_WALLS_ENABLED);
      expect(gates.length, `km ${String(km)} seed ${String(seed)}`).toBeLessThanOrEqual(gateLimit(km));
      for (const h of base.filter((i) => i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR')) {
        expect(canLeave(base, h.id), `km ${String(km)} seed ${String(seed)} ${h.id}`).toBe(true);
      }
    }
    const sample = sampleKm5Base();
    const sampleGates = sample.filter((i) => i.kind === 'WALL' && i.gate === true);
    expect(sampleGates.length).toBeGreaterThan(0);
    expect(sampleGates.length).toBeLessThanOrEqual(gateLimit(5));
    for (const h of sample.filter((i) => i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR')) {
      expect(canLeave(sample, h.id), `sampleKm5Base ${h.id}`).toBe(true);
    }
  });
});
