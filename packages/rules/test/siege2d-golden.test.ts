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
  // 2026-12-16 (v4.0.4): softer walls (WALL_HP) and buildings (×0.85); ships keep their aim at corners, strike a wall
  // in their way to an ordered building, stand off breaches (owner 2026-12-16). Over 16 seeds: 100 %, 100 %, 47.6 %
  // (47.1 % before), 100 %; the raids end sooner (km5Mixed 70 s from 93 s).
  km5Mixed: '22322743@2071 100% 3★',
  specialsRaid: '0689442a@1696 100% 3★',
  capsulesRaid: 'a08b1feb@4374 48% 0★',
  g9SynergyRaid: 'abfd55fd@2052 100% 3★',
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
