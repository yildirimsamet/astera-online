import { describe, expect, it } from 'vitest';
import { deployMask, validateLayout } from '../src/base2d/grid.js';
import { createSiege, hashSiege, queueCapsuleDrops, queueDrops, siegeResult, stepSiege, validateCapsuleDrops, validateDrops } from '../src/siege2d/index.js';
import { SIEGE_SCENARIOS } from './fixtures/siegeScenarios.js';

/**
 * v2 STEP 2.11 (MP-05). Golden sieges: these hashes pin every bit of the final field, so a
 * refactor that changes any battle shows up here, and the same scenarios run in four JS engines
 * (`node tools/combat2d-cross-engine.mjs`). Re-pin only for an intended rule change.
 */
const GOLDEN: Record<string, string> = {
  // 2026-12-11 (v3.7): the Fleet Hangar is 4 × 3; a Guardian flies back only to the edge of its slack (g9 alone).
  km5Mixed: '1b56aa58@4642 100% 3★',
  specialsRaid: '0f62a95b@1592 100% 3★',
  capsulesRaid: '3aae0ac1@4176 51% 2★',
  g9SynergyRaid: 'f154aa2d@2284 100% 3★',
};

describe('siege2d golden sieges', () => {
  for (const [name, build] of Object.entries(SIEGE_SCENARIOS)) {
    it(`${name} is a lawful KM 5 raid and ends the same way every time`, () => {
      const sc = build();
      expect(validateLayout(sc.layout, 5)).toEqual({ ok: true });
      const drops = validateDrops(sc.drops, sc.fleet, deployMask(sc.layout));
      if (!drops.ok) throw new Error(`${drops.code} at ${String(drops.index)}`);
      const s = createSiege({ layout: sc.layout, garrisons: sc.garrisons, seed: 7, reserve: drops.drops.length });
      queueDrops(s, drops.drops);
      if (sc.capsuleDrops && sc.capsuleDrops.length > 0) {
        const capDrops = validateCapsuleDrops(sc.capsuleDrops, sc.capsules ?? {}, drops.drops[0]?.tick ?? null);
        if (!capDrops.ok) throw new Error(`${capDrops.code} at ${String(capDrops.index)}`);
        queueCapsuleDrops(s, capDrops.drops);
      }
      while (!s.finished) stepSiege(s);
      const r = siegeResult(s);
      expect(`${hashSiege(s)}@${String(s.tick)} ${String(r.percent)}% ${String(r.stars)}★`).toBe(GOLDEN[name]);
    });
  }
});
