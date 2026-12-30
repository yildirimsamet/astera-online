import { createCombatSim, simulateBattle, stepCombatSim } from '../../packages/rules/src/combat2d/index.js';
import { detAtan2 } from '../../packages/rules/src/combat2d/detMath.js';
import { SCENARIOS } from '../../packages/rules/test/fixtures/combat2dScenarios.js';
import { deployMask } from '../../packages/rules/src/base2d/grid.js';
import { createSiege, hashSiege, queueCapsuleDrops, queueDrops, stepSiege, validateCapsuleDrops, validateDrops } from '../../packages/rules/src/siege2d/index.js';
import { SIEGE_SCENARIOS } from '../../packages/rules/test/fixtures/siegeScenarios.js';
import { createBattle, hashBattle, stepBattle } from '../../packages/rules/src/siege2d/index.js';
import { BATTLE_SCENARIOS } from '../../packages/rules/test/fixtures/battleScenarios.js';

/**
 * EVERY TICK, EVERY BIT. Hashes the exact IEEE 754 bits of each ship's position, velocity,
 * heading, hull and shield and both domes after every tick, plus the recorded replay bytes.
 * Runs unchanged in Node and in each browser; the tool compares the outputs.
 */
const view = new DataView(new ArrayBuffer(8));
function trace(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, build] of Object.entries(SCENARIOS)) {
    let h = 0x811c9dc5;
    const mix = (n: number): void => { h = Math.imul(h ^ n, 0x01000193); };
    const bits = (v: number): void => { view.setFloat64(0, v); mix(view.getUint32(0)); mix(view.getUint32(4)); };
    const state = createCombatSim(build());
    while (!state.finished) {
      stepCombatSim(state);
      bits(state.aegis.A.shield); bits(state.aegis.B.shield);
      for (const s of state.ships) { bits(s.x); bits(s.y); bits(s.vx); bits(s.vy); bits(s.angle); bits(s.hp); bits(s.shield); mix(s.alive ? 1 : 0); }
    }
    const replay = JSON.stringify(simulateBattle(build(), { record: true }).replay);
    for (let i = 0; i < replay.length; i++) mix(replay.charCodeAt(i));
    out[name] = `${(h >>> 0).toString(16).padStart(8, '0')}@${String(state.tick)}`;
  }
  // v2 base sieges: the exact bits of the whole field after every tick (siege2d/hash.ts).
  for (const [name, build] of Object.entries(SIEGE_SCENARIOS)) {
    const sc = build();
    const drops = validateDrops(sc.drops, sc.fleet, deployMask(sc.layout));
    if (!drops.ok) throw new Error(`${name}: ${drops.code}`);
    const state = createSiege({ layout: sc.layout, seed: 7, reserve: drops.drops.length });
    queueDrops(state, drops.drops);
    if (sc.capsuleDrops && sc.capsuleDrops.length > 0) {
      const capDrops = validateCapsuleDrops(sc.capsuleDrops, sc.capsules ?? {}, drops.drops[0]?.tick ?? null);
      if (!capDrops.ok) throw new Error(`${name}: ${capDrops.code}`);
      queueCapsuleDrops(state, capDrops.drops);
    }
    let h = 0x811c9dc5;
    while (!state.finished) {
      stepSiege(state);
      h = Math.imul(h ^ Number.parseInt(hashSiege(state), 16), 0x01000193);
    }
    out[`siege ${name}`] = `${(h >>> 0).toString(16).padStart(8, '0')}@${String(state.tick)}`;
  }
  // v2 two-phase battles (R2 D1): the field, then the siege, every bit after every tick.
  // And the same with a Commander Ship on both sides, each hull once a side, using its ability by itself (phase 14).
  const { fieldAndSiege } = BATTLE_SCENARIOS;
  const withShips = Object.fromEntries(([['HISAR', 'AKINCI'], ['AKINCI', 'KILAVUZ'], ['KILAVUZ', 'HISAR']] as const).map(([a, d]) => [`${a} v ${d}`, () =>
    ({ ...fieldAndSiege(), attackerCommander: { hull: a, level: 5 }, defenderCommander: { hull: d, level: 5 }, autoCommanderFrom: 0 })]));
  for (const [name, build] of Object.entries({ ...BATTLE_SCENARIOS, ...withShips })) {
    const b = createBattle(build());
    let h = 0x811c9dc5;
    while (!b.finished) { stepBattle(b); h = Math.imul(h ^ Number.parseInt(hashBattle(b), 16), 0x01000193); }
    out[`battle ${name}`] = `${(h >>> 0).toString(16).padStart(8, '0')}@${String(b.tick)}`;
  }
  // The raw Math.atan2 of these same inputs differs across the four engines (measured 2026-12-02).
  let seed = 12345, h = 0x811c9dc5;
  const next = (): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed / 4294967296) * 2000 - 1000; };
  for (let i = 0; i < 200_000; i++) {
    view.setFloat64(0, detAtan2(next(), next()));
    h = Math.imul(h ^ view.getUint32(0), 0x01000193);
    h = Math.imul(h ^ view.getUint32(4), 0x01000193);
  }
  out['detAtan2 200k'] = (h >>> 0).toString(16).padStart(8, '0');
  return out;
}
(globalThis as { __combat2dTrace?: () => Record<string, string> }).__combat2dTrace = trace;
