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
  // 2026-12-16 (v4.1, Faz 5 step 5.2): a ship is its field ship in the siege (hp, blow, reload, armour, barrier, reach
  // × 0.25, pace × 0.75); no class multipliers, no Guardian aura. Defences and buildings are retuned in step 5.4.
  // 2026-12-16 (owner: the siege's garrison code is gone): no home ship leaves a hangar in the siege any more; the
  // home fleet fights on the field (battle-golden). These raids now meet guns, walls and traps only.
  // 2026-12-16 (step 5.5): guns at B 40 (GUN_BASE), walls at 950 (WALL_BASE), from the realistic-fleet tournament (G5).
  km5Mixed: '9b512d50@5032 70% 2★',
  specialsRaid: '33cc3313@2356 22% 0★',
  capsulesRaid: '3483cb40@4793 61% 2★',
  g9SynergyRaid: '8e0cf0dd@4794 61% 1★',
};

describe('siege2d golden sieges', () => {
  for (const [name, build] of Object.entries(SIEGE_SCENARIOS)) {
    it(`${name} is a lawful KM 5 raid and ends the same way every time`, () => {
      const sc = build();
      expect(validateLayout(sc.layout, 5)).toEqual({ ok: true });
      const drops = validateDrops(sc.drops, sc.fleet, deployMask(sc.layout));
      if (!drops.ok) throw new Error(`${drops.code} at ${String(drops.index)}`);
      const s = createSiege({ layout: sc.layout, seed: 7, reserve: drops.drops.length });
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
