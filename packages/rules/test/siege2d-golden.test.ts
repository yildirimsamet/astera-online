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
  // 2026-12-17 (v4.2): a ship keeps the point it aims at through a breach whose way turns back round a wall beyond
  // (flow `aimAlong` judges "ahead" by the way left to go, not by the far end of its path).
  // 2026-12-17 (owner K2, docs/savas-zekasi-plani-2026-12-16.md §6 G3): the Guardian's dome takes the guns' shots at
  // the ships under it (g9: 61 % 1★ → 100 % 3★ with a pool of 220; calibrated in a step of its own).
  // 2026-12-17 (F6, same plan §6): the siege's menders and Guardians take the field's commander (mind/siegeCommander.ts):
  // menders spread over the hurt, a Guardian sits by the most valuable group (owner B); a mend lands as on the field
  // (`mendLanding`). Results alike, times moved.
  // 2026-12-22 (docs/gemi-zekasi-incelemesi-2026-12-22.md): a Guardian strikes the building its ship strikes where its dome
  // loses nobody by it, looks the way it flies, and does not wait on a Repair ship: only the raid with one moves.
  // 2026-12-22 (v4.2.1, owner): a Swarm lands as four drones, not five, each with a blow of 11.5, not 11.
  // 2026-12-25 (v4.5, owner: three drones, never stronger than before): a Swarm is three drones of 78 hull and a blow each 0.75 s.
  // 2026-12-24 (v5.0): the EMP's wider pulse and heavier shot, the wider well and the frailer Lancer move all four.
  // 2026-12-29 (v5.1): the guns deal and stand a tenth more (GUN_DAMAGE_TUNE, GUN_HP_TUNE); with the two at 1 and 0.85 all four end as before.
  km5Mixed: '5959e86a@5037 67% 2★',
  specialsRaid: '52a7f66e@2133 16% 0★',
  capsulesRaid: '0e91cffa@5400 48% 0★',
  g9SynergyRaid: '43fc1eda@4075 74% 2★',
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
