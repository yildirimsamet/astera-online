import { describe, expect, it } from 'vitest';
import { ccBlockers, limitAt, starterBase, startUpgrade, type BaseBuilding, type BaseState } from '../src/base2d/index.js';

/**
 * THE COMMAND CENTER WAITS FOR ITS BASE (owner 2026-12-15: "Komuta merkezi seviye atlatabilmek için: komuta merkezi seviye
 * atlamasıyla kilidi açılan binaların ... en azından seviye 1 bile olsa hepsinin yapılmış olması gerek"). Every building
 * its level allows, every copy, stands at level 1 or more before it rises; walls, traps, the gem-bought builder docks and
 * what the shop does not sell never hold it back.
 */
const T0 = 1_000_000;
const rich = (buildings: BaseBuilding[]): BaseState => ({
  ...starterBase(T0).econ, buildings, resources: { ALLOY: 10_000_000, CRYSTAL: 10_000_000, DEUTERIUM: 10_000_000 },
});
/** Every building a Command Center level allows, built at level 1 (walls, traps and gem docks left out). */
function fullBase(km: number): BaseBuilding[] {
  const out: BaseBuilding[] = [{ id: 'cc', type: 'COMMAND_CENTER', level: km }, { id: 'dock0', type: 'BUILDER_DOCK', level: 1 }];
  for (const b of ccBlockers({ ...rich(out) })) for (let i = 0; i < b.missing; i++) out.push({ id: `${b.type}${String(i)}`, type: b.type, level: 1 });
  return out;
}

describe('the Command Center rises only over a built base', () => {
  for (const km of [1, 2, 3, 5]) {
    it(`at Command Center ${String(km)}: blocked while anything is missing, free once all stand`, () => {
      const full = fullBase(km);
      expect(ccBlockers(rich(full))).toEqual([]);
      expect(startUpgrade(rich(full), 'cc', T0).ok).toBe(true);
      const [gone] = full.filter((b) => b.type !== 'COMMAND_CENTER' && b.type !== 'BUILDER_DOCK');
      const missing = full.filter((b) => b !== gone);
      expect(ccBlockers(rich(missing))).toEqual([{ type: gone!.type, missing: 1 }]);
      expect(startUpgrade(rich(missing), 'cc', T0)).toEqual({ ok: false, code: 'BUILD_FIRST' });
    });
  }

  it('a building still going up (level 0) does not count; one upgrading from 1 does', () => {
    const full = fullBase(2);
    const i = full.findIndex((b) => b.type !== 'COMMAND_CENTER' && b.type !== 'BUILDER_DOCK');
    const rising = full.map((b, n) => (n === i ? { ...b, level: 0, upgradeEndsAt: T0 + 60_000 } : b));
    expect(startUpgrade(rich(rising), 'cc', T0)).toEqual({ ok: false, code: 'BUILD_FIRST' });
    const upgrading = full.map((b, n) => (n === i ? { ...b, level: 1, upgradeEndsAt: T0 + 60_000 } : b));
    expect(ccBlockers(rich(upgrading))).toEqual([]);
  });

  it('walls, traps and builder docks never hold it back', () => {
    const types = ccBlockers(rich([{ id: 'cc', type: 'COMMAND_CENTER', level: 8 }])).map((b) => b.type);
    expect(types).not.toContain('ENERGY_WALL');
    expect(types).not.toContain('BUILDER_DOCK');
    expect(types).not.toContain('PLASMA_MINE');
    // Not sold now: the Clan Hangar (owner 2026-12-04) and the strategic weapons while they are off.
    expect(types).not.toContain('CLAN_HANGAR');
    expect(types).not.toContain('WEAPONS_WORKSHOP');
    expect(types).not.toContain('INTERCEPT_RAMP');
    expect(types.length).toBeGreaterThan(0);
    for (const b of ccBlockers(rich([{ id: 'cc', type: 'COMMAND_CENTER', level: 8 }]))) expect(b.missing).toBe(limitAt(b.type, 8));
  });

  it('holds back only the Command Center: any other building still upgrades', () => {
    const base = rich([{ id: 'cc', type: 'COMMAND_CENTER', level: 3 }, { id: 'dock0', type: 'BUILDER_DOCK', level: 1 }, { id: 'r1', type: 'ALLOY_REFINERY', level: 1 }]);
    expect(ccBlockers(base).length).toBeGreaterThan(0);
    expect(startUpgrade(base, 'r1', T0).ok).toBe(true);
  });
});
