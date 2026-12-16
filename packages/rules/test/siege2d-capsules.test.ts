import { describe, expect, it } from 'vitest';
import {
  ASTERA_BUILDINGS, CAPSULES, CAPSULE_LAB_LEVELS, CAPSULE_TYPES, LAB_CAPSULES, applyCommand, baseDueAt, capsuleCapacity,
  capsuleSlots, deployMask, isAsteraBuilding, isBaseItemType, levelsOf, limitAt, returnCapsules, spanOf,
  settleDoc, starterBase, takeCapsules, templateBase, type BaseBuilding, type BaseDoc,
} from '../src/base2d/index.js';
import {
  SIEGE, capsulesAfter, createSiege, deployShip, hashSiege, queueCapsuleDrops, queueDrops, siegeResult,
  stepSiege, validateCapsuleDrops, validateDrops, wallAt, type CapsuleDrop, type SiegeLayoutItem, type SiegeState,
} from '../src/siege2d/index.js';

const T0 = 1_000_000;
const B = (id: string, type: SiegeLayoutItem['type'], level: number, x: number, y: number): SiegeLayoutItem =>
  ({ id, kind: 'BUILDING', type: type as Extract<SiegeLayoutItem, { kind: 'BUILDING' }>['type'], level, x, y });
const W = (id: string, level: number, x: number, y: number, gate?: true): SiegeLayoutItem =>
  ({ id, kind: 'WALL', type: 'ENERGY_WALL', level, x, y, ...(gate ? { gate } : {}) });

function baseWithLab(labLevel: number, resources = { ALLOY: 1_000_000, CRYSTAL: 1_000_000, DEUTERIUM: 1_000 }): BaseDoc {
  const doc = starterBase(T0);
  const extra: BaseBuilding[] = labLevel > 0 ? [{ id: 'cl', type: 'CAPSULE_LAB', level: labLevel }] : [];
  return {
    ...doc,
    econ: {
      ...doc.econ,
      buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 8 } : b)), ...extra],
      resources,
    },
  };
}

/** A bare hull: this test is about the gun, trap or capsule, not the ship's armour or barrier (siege2d-one-ship). */
const bare = (s: SiegeState): void => { for (const u of s.units) Object.assign(u, { armor: 0, barrier: 0, barrierMax: 0 }); };

describe('Capsule Lab and capsule production rules', () => {
  it('defines CAPSULE_LAB as a 3x3 Astera building with 5 levels (KM 3..7, owner 2026-12-16), slots 2/3/4/4/5, placed in templates', () => {
    expect(isAsteraBuilding('CAPSULE_LAB')).toBe(true);
    expect(isBaseItemType('CAPSULE_LAB')).toBe(true);
    expect(spanOf('CAPSULE_LAB')).toEqual({ w: 3, h: 3 });
    expect(ASTERA_BUILDINGS.CAPSULE_LAB.footprint).toBe(3);
    expect(limitAt('CAPSULE_LAB', 2)).toBe(0);
    expect(limitAt('CAPSULE_LAB', 3)).toBe(1);
    expect(limitAt('CAPSULE_LAB', 8)).toBe(1);

    expect(CAPSULE_LAB_LEVELS).toHaveLength(5);
    expect(levelsOf('CAPSULE_LAB').map((l) => l.km)).toEqual([3, 4, 5, 6, 7]);
    expect(levelsOf('CAPSULE_LAB').map((l) => l.cost)).toEqual([15_000, 60_000, 200_000, 500_000, 1_200_000]);
    expect(levelsOf('CAPSULE_LAB').map((l) => l.seconds)).toEqual([3_600, 21_600, 43_200, 86_400, 172_800]);
    expect(levelsOf('CAPSULE_LAB').map((l) => l.hp)).toEqual([450, 500, 550, 600, 650]);
    expect(levelsOf('CAPSULE_LAB').every((l) => l.resource === 'CRYSTAL')).toBe(true);
    expect([0, 1, 2, 3, 4, 5].map(capsuleSlots)).toEqual([0, 2, 3, 4, 4, 5]);
    expect(capsuleCapacity(baseWithLab(3).econ.buildings)).toBe(4);

    expect(templateBase(2, 7).filter((i) => i.type === 'CAPSULE_LAB')).toHaveLength(0);
    expect(templateBase(3, 7).filter((i) => i.type === 'CAPSULE_LAB')).toHaveLength(1);
    expect(templateBase(8, 7).filter((i) => i.type === 'CAPSULE_LAB')).toHaveLength(1);
  });

  // Faz 5 (owner 2026-12-16): half the price, 3 min to make, the old five a little stronger, SMOKE and a free FIELD_MEND.
  it('defines every capsule spec with exact prices, unlock levels and durations', () => {
    expect(CAPSULE_TYPES).toEqual(['RAGE', 'MEND', 'PLASMA', 'BLIGHT', 'BREAKER', 'SMOKE', 'FIELD_MEND']);
    expect(LAB_CAPSULES).toEqual(['RAGE', 'MEND', 'PLASMA', 'BLIGHT', 'BREAKER', 'SMOKE']);
    expect(CAPSULES.RAGE).toMatchObject({ labLevel: 1, cost: 2_000, resource: 'CRYSTAL', seconds: 180, durationSeconds: 8, radius: 3, damagePct: 35, speedPct: 25 });
    expect(CAPSULES.MEND).toMatchObject({ labLevel: 1, cost: 2_000, resource: 'CRYSTAL', seconds: 180, durationSeconds: 8, radius: 3, healPctPerSecond: 5 });
    expect(CAPSULES.PLASMA).toMatchObject({ labLevel: 2, cost: 2_500, resource: 'CRYSTAL', seconds: 180, radius: 1.5, bolts: 3, boltIntervalSeconds: 0.4, boltMaxHpPct: 12 });
    expect(CAPSULES.PLASMA).not.toHaveProperty('boltDamage');
    expect(CAPSULES.SMOKE).toMatchObject({ labLevel: 2, cost: 2_500, resource: 'CRYSTAL', seconds: 180, durationSeconds: 8, radius: 3.5 });
    expect(CAPSULES.BLIGHT).toMatchObject({ labLevel: 3, cost: 30, resource: 'DEUTERIUM', seconds: 180, durationSeconds: 10, radius: 3, damagePctPerSecond: 6, slowPct: 30, fireSlowPct: 20 });
    expect(CAPSULES.BREAKER).toMatchObject({ labLevel: 4, cost: 40, resource: 'DEUTERIUM', seconds: 180, radius: 3.5, wallMaxHpPct: 40, buildingMaxHpPct: 10 });
    expect(CAPSULES.FIELD_MEND).toMatchObject({ labLevel: 0, cost: 0, seconds: 0, durationSeconds: 6, radius: 2.5, healPctPerSecond: 2 });
  });

  it('MAKE_CAPSULE checks lab, unlock level, room and resources; settles sequentially; CANCEL_CAPSULE refunds half and shifts queue', () => {
    expect(applyCommand(baseWithLab(0), { kind: 'MAKE_CAPSULE', capsule: 'RAGE' }, T0)).toEqual({ ok: false, code: 'NO_LAB' });
    expect(applyCommand(baseWithLab(1), { kind: 'MAKE_CAPSULE', capsule: 'PLASMA' }, T0)).toEqual({ ok: false, code: 'LOCKED', params: { level: 2 } });
    expect(applyCommand(baseWithLab(1, { ALLOY: 0, CRYSTAL: 100, DEUTERIUM: 0 }), { kind: 'MAKE_CAPSULE', capsule: 'RAGE' }, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });

    const r1 = applyCommand(baseWithLab(1), { kind: 'MAKE_CAPSULE', capsule: 'RAGE' }, T0);
    if (!r1.ok) throw new Error(r1.code);
    expect(r1.doc.econ.resources.CRYSTAL).toBe(1_000_000 - 2_000);
    expect(r1.doc.capsuleQueue).toHaveLength(1);
    expect(r1.doc.capsuleQueue![0]!.readyAt).toBe(T0 + 180_000);
    expect(baseDueAt(r1.doc)).toBe(T0 + 180_000);

    const r2 = applyCommand(r1.doc, { kind: 'MAKE_CAPSULE', capsule: 'MEND' }, T0);
    if (!r2.ok) throw new Error(r2.code);
    expect(r2.doc.capsuleQueue!.map((q) => q.readyAt)).toEqual([T0 + 180_000, T0 + 360_000]);
    // Lab level 1 has 2 slots; 3rd is refused
    expect(applyCommand(r2.doc, { kind: 'MAKE_CAPSULE', capsule: 'RAGE' }, T0)).toEqual({ ok: false, code: 'NO_ROOM' });

    // Cancel first item 60 s in: half of its 2000 crystal back (owner 2026-12-05), second pulls forward by remaining 120 s
    const cancelled = applyCommand(r2.doc, { kind: 'CANCEL_CAPSULE', index: 0 }, T0 + 60_000);
    if (!cancelled.ok) throw new Error(cancelled.code);
    expect(cancelled.doc.econ.resources.CRYSTAL).toBe(1_000_000 - 4_000 + 1_000);
    // A waiting one: half its price, rounded down.
    const odd = { ...r2.doc, capsuleQueue: r2.doc.capsuleQueue!.map((q, i) => (i === 1 ? { ...q, paid: 2_001 } : q)) };
    const waiting = applyCommand(odd, { kind: 'CANCEL_CAPSULE', index: 1 }, T0 + 60_000);
    if (!waiting.ok) throw new Error(waiting.code);
    expect(waiting.doc.econ.resources.CRYSTAL).toBe(1_000_000 - 4_000 + 1_000);
    expect(cancelled.doc.capsuleQueue).toHaveLength(1);
    expect(cancelled.doc.capsuleQueue![0]!.capsule).toBe('MEND');
    expect(cancelled.doc.capsuleQueue![0]!.readyAt).toBe(T0 + 60_000 + 180_000);
    expect(applyCommand(cancelled.doc, { kind: 'CANCEL_CAPSULE', index: 5 }, T0)).toEqual({ ok: false, code: 'NO_SUCH_ITEM' });

    // Settle finishes queued capsules
    const done = settleDoc(r2.doc, T0 + 180_000);
    expect(done.capsules).toEqual({ RAGE: 1 });
    expect(done.capsuleQueue).toHaveLength(1);
    const allDone = settleDoc(r2.doc, T0 + 360_000);
    expect(allDone.capsules).toEqual({ RAGE: 1, MEND: 1 });
    expect(allDone.capsuleQueue).toEqual([]);
    // Ready capsules count toward room
    expect(applyCommand(allDone, { kind: 'MAKE_CAPSULE', capsule: 'RAGE' }, T0 + 360_000)).toEqual({ ok: false, code: 'NO_ROOM' });

    // takeCapsules and returnCapsules
    const taken = takeCapsules(allDone, { RAGE: 1 });
    if (!taken.ok) throw new Error(taken.code);
    expect(taken.taken).toEqual({ RAGE: 1 });
    expect(taken.doc.capsules).toEqual({ MEND: 1 });
    expect(takeCapsules(taken.doc, { RAGE: 1 })).toEqual({ ok: false, code: 'NOT_ENOUGH_CAPSULES' });
    const returned = returnCapsules(taken.doc, { RAGE: 1 });
    expect(returned.capsules).toEqual({ MEND: 1, RAGE: 1 });
  });
});

describe('siege2d capsules validation and effects', () => {
  it('validates drops: refuses before commit, allows over buildings (no red zone), enforces count limit', () => {
    // Before commit (no ship drop)
    expect(validateCapsuleDrops([{ tick: 0, capsule: 'RAGE', x: 20, y: 20 }], { RAGE: 1 }, null))
      .toEqual({ ok: false, index: 0, code: 'NOT_COMMITTED' });
    // Before first ship drop tick
    expect(validateCapsuleDrops([{ tick: 5, capsule: 'RAGE', x: 20, y: 20 }], { RAGE: 1 }, 10))
      .toEqual({ ok: false, index: 0, code: 'NOT_COMMITTED' });
    // Over a building (no red zone) at or after first ship drop tick
    expect(validateCapsuleDrops([{ tick: 10, capsule: 'RAGE', x: 21, y: 21 }], { RAGE: 1 }, 10))
      .toEqual({ ok: true, drops: [{ tick: 10, capsule: 'RAGE', x: 21, y: 21 }] });
    // Count limit
    expect(validateCapsuleDrops([
      { tick: 10, capsule: 'RAGE', x: 20, y: 20 },
      { tick: 15, capsule: 'RAGE', x: 20, y: 20 },
    ], { RAGE: 1 }, 10)).toEqual({ ok: false, index: 1, code: 'NO_CAPSULE_LEFT' });
    // Out of bounds
    expect(validateCapsuleDrops([{ tick: 10, capsule: 'RAGE', x: 42, y: 20 }], { RAGE: 1 }, 10))
      .toEqual({ ok: false, index: 0, code: 'BAD_POSITION' });
    // Out of order
    expect(validateCapsuleDrops([
      { tick: 20, capsule: 'RAGE', x: 20, y: 20 },
      { tick: 10, capsule: 'RAGE', x: 20, y: 20 },
    ], { RAGE: 2 }, 0)).toEqual({ ok: false, index: 1, code: 'OUT_OF_ORDER' });
  });

  it('RAGE gives attacking ships +35% damage and +25% speed inside radius 3, lost outside and after 8 s', () => {
    // Compare distance moved in 1 tick with vs without RAGE
    const layout: SiegeLayoutItem[] = [B('cc', 'COMMAND_CENTER', 5, 30, 20)];
    const plain = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(plain, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 5, y: 22 }]);
    const raged = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(raged, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 5, y: 22 }]);
    queueCapsuleDrops(raged, [{ tick: 0, capsule: 'RAGE', x: 5, y: 22 }]);

    stepSiege(plain);
    stepSiege(raged);
    const uPlain = plain.units[0]!;
    const uRaged = raged.units[0]!;
    const dPlain = Math.hypot(uPlain.x - 5, uPlain.y - 22);
    const dRaged = Math.hypot(uRaged.x - 5, uRaged.y - 22);
    expect(dRaged).toBeCloseTo(dPlain * 1.25, 6);

    // Damage test: attacker right next to CC, compare first blow hp loss
    const dmgLayout: SiegeLayoutItem[] = [B('cc', 'COMMAND_CENTER', 5, 20, 20)];
    const pDmg = createSiege({ layout: dmgLayout, seed: 1, reserve: 1 });
    queueDrops(pDmg, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 19.5, y: 22 }]);
    const rDmg = createSiege({ layout: dmgLayout, seed: 1, reserve: 1 });
    queueDrops(rDmg, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 19.5, y: 22 }]);
    queueCapsuleDrops(rDmg, [{ tick: 0, capsule: 'RAGE', x: 19.5, y: 22 }]);

    const maxHp = pDmg.buildings[0]!.maxHp;
    while (pDmg.buildings[0]!.hp === maxHp && pDmg.tick < 60) stepSiege(pDmg);
    while (rDmg.buildings[0]!.hp === maxHp && rDmg.tick < 60) stepSiege(rDmg);
    const lossPlain = maxHp - pDmg.buildings[0]!.hp;
    const lossRaged = maxHp - rDmg.buildings[0]!.hp;
    expect(lossPlain).toBeGreaterThan(0);
    expect(lossRaged).toBeCloseTo(lossPlain * 1.35, 6);

    // RAGE ends after exactly 8 s (240 ticks)
    const expLayout: SiegeLayoutItem[] = [B('cc', 'COMMAND_CENTER', 5, 20, 20)];
    const exp = createSiege({ layout: expLayout, seed: 1, reserve: 1 });
    queueDrops(exp, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 19.5, y: 22 }]);
    queueCapsuleDrops(exp, [{ tick: 0, capsule: 'RAGE', x: 19.5, y: 22 }]);
    for (let i = 0; i < 240; i++) stepSiege(exp);
    expect(exp.tick).toBe(240);
    // On tick 240, stepSiege expires the zone before unit acts
    const hpBefore = exp.buildings[0]!.hp;
    exp.units[0]!.cooldown = 0;
    exp.units[0]!.aim = 0;
    stepSiege(exp);
    expect(exp.zones).toHaveLength(0);
    expect(hpBefore - exp.buildings[0]!.hp).toBeCloseTo(lossPlain, 6);

    // Leaving circle loses boost: place RAGE far away (radius 3)
    const far = createSiege({ layout: dmgLayout, seed: 1, reserve: 1 });
    queueDrops(far, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 19.5, y: 22 }]);
    queueCapsuleDrops(far, [{ tick: 0, capsule: 'RAGE', x: 10, y: 10 }]);
    while (far.buildings[0]!.hp === maxHp && far.tick < 60) stepSiege(far);
    expect(maxHp - far.buildings[0]!.hp).toBeCloseTo(lossPlain, 6);
  });

  it('MEND heals attacking ships 5% maxHp/s (Swarm drones each) for 8 s and never overheals', () => {
    const layout: SiegeLayoutItem[] = [B('cc', 'COMMAND_CENTER', 5, 35, 35)];
    const s = createSiege({ layout, seed: 1, reserve: 2 });
    // Wounded Swarm (5 drones, each wounded by 50%) and full-HP Shield
    queueDrops(s, [
      { tick: 0, ship: 'SWARM', level: 1, hpLost: 20, x: 10, y: 10 },
      { tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 10, y: 10 },
    ]);
    queueCapsuleDrops(s, [{ tick: 0, capsule: 'MEND', x: 10, y: 10 }]);

    stepSiege(s);
    const drones = s.units.filter((u) => u.ship === 'SWARM');
    const shield = s.units.find((u) => u.ship === 'SHIELD')!;
    expect(drones).toHaveLength(5);
    const expectedTickHeal = (drones[0]!.maxHp * 0.05) / SIEGE.tickRate;
    for (const d of drones) {
      expect(d.hp).toBeCloseTo(d.maxHp - 20 + expectedTickHeal, 6);
    }
    // Full-HP Shield never overheals
    expect(shield.hp).toBe(shield.maxHp);

    // After 1 second (30 ticks total), pin drone at (10,10) so it stays in circle
    const s2 = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 5, 11, 10)], seed: 1, reserve: 1 });
    queueDrops(s2, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 200, x: 10.5, y: 11.5 }]);
    queueCapsuleDrops(s2, [{ tick: 0, capsule: 'MEND', x: 10.5, y: 11.5 }]);
    const startHp = s2.units[0]?.hp ?? 0;
    for (let i = 0; i < 30; i++) stepSiege(s2);
    const sh = s2.units[0]!;
    expect(startHp).toBe(0);
    expect(sh.hp).toBeCloseTo(sh.maxHp - 200 + sh.maxHp * 0.05, 6);
    // Run rest of 8 s (210 more ticks = 240 total) and check capped at maxHp
    for (let i = 0; i < 210; i++) stepSiege(s2);
    expect(sh.hp).toBeCloseTo(Math.min(sh.maxHp, sh.maxHp - 200 + sh.maxHp * 0.4), 5);
    // Next tick: zone expired, no more healing
    const hpAfter8s = sh.hp;
    stepSiege(s2);
    expect(s2.zones).toHaveLength(0);
    expect(sh.hp).toBe(hpAfter8s);
  });

  // Faz 5 (owner 2026-12-16): a bolt takes a share of what it hits, so one capsule matters as much at KM 8 as at KM 3.
  it('PLASMA strikes 3 bolts 0.4 s apart, each 12% of max hp, to buildings (not walls) and DEFENDING ships within 1.5 tiles', () => {
    const layout: SiegeLayoutItem[] = [
      B('cc', 'COMMAND_CENTER', 5, 30, 30),
      B('hut', 'BUILDER_DOCK', 1, 18, 18), // 2x2 at 18..20
      W('w1', 4, 19, 20), // wall adjacent to drop point (19, 19.5) -> must NOT take damage
    ];
    const s = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 19, y: 19 }]);
    queueCapsuleDrops(s, [{ tick: 1, capsule: 'PLASMA', x: 19, y: 19 }]);
    deployShip(s, { ship: 'SHIELD', level: 2, x: 19.5, y: 19.5, team: 'DEFENSE' });

    stepSiege(s); // tick 0 -> attacker lands
    const atk = s.units.find((u) => u.team === 'ATTACK')!;
    const def = s.units.find((u) => u.team === 'DEFENSE')!;
    atk.x = 19; atk.y = 19;
    atk.hitDamage = 0; // only the bolts touch the hut
    const wallBefore = wallAt(s, 19, 20);
    const hut = s.buildings.find((b) => b.id === 'hut')!;
    const hutMax = hut.maxHp;
    const defHpBefore = def.hp;
    const atkHpBefore = atk.hp;

    // Tick 1: bolt 1 takes 12% of each one's max hp
    stepSiege(s);
    expect(hut.hp).toBeCloseTo(hutMax * 0.88, 6);
    expect(def.hp).toBeLessThanOrEqual(defHpBefore - def.maxHp * 0.12 + 1e-9);
    expect(wallAt(s, 19, 20)).toBe(wallBefore);
    expect(atk.hp).toBeGreaterThanOrEqual(atkHpBefore - def.hitDamage);

    // Tick 2..12: no bolt between tick 1 and tick 13 (0.4 s = 12 ticks)
    const hutAfterBolt1 = hut.hp;
    for (let t = 2; t < 13; t++) stepSiege(s);
    expect(hut.hp).toBe(hutAfterBolt1);

    // Tick 13 (+0.4 s): bolt 2, then bolt 3: 36% in all, the wall untouched
    stepSiege(s);
    expect(hut.hp).toBeCloseTo(hutMax * 0.76, 6);
    for (let t = 14; t < 26; t++) stepSiege(s);
    expect(hut.hp).toBeCloseTo(hutMax * 0.64, 6);
    expect(wallAt(s, 19, 20)).toBe(wallBefore);
    expect(siegeResult(s).capsulesUsed).toEqual({ PLASMA: 1 });
  });

  it('BLIGHT damages defending ships 6% maxHp/s, slows move 30% and fire 20% for 10 s, never touches attackers', () => {
    const layout: SiegeLayoutItem[] = [B('cc', 'COMMAND_CENTER', 5, 35, 35)];
    const plain = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(plain, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 5, y: 5 }]);
    deployShip(plain, { ship: 'SHIELD', level: 2, x: 20, y: 20, team: 'DEFENSE' });

    const blighted = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(blighted, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 5, y: 5 }]);
    deployShip(blighted, { ship: 'SHIELD', level: 2, x: 20, y: 20, team: 'DEFENSE' });
    queueCapsuleDrops(blighted, [
      { tick: 0, capsule: 'BLIGHT', x: 20, y: 20 },
      { tick: 0, capsule: 'BLIGHT', x: 5, y: 5 }, // right on attacker -> must NOT touch attacker
    ]);

    stepSiege(plain);
    stepSiege(blighted);
    const pDef = plain.units.find((u) => u.team === 'DEFENSE')!;
    const bDef = blighted.units.find((u) => u.team === 'DEFENSE')!;
    const pAtk = plain.units.find((u) => u.team === 'ATTACK')!;
    const bAtk = blighted.units.find((u) => u.team === 'ATTACK')!;

    // Attacker completely untouched (same position and HP)
    expect(bAtk.hp).toBe(pAtk.hp);
    expect(bAtk.x).toBe(pAtk.x);
    expect(bAtk.y).toBe(pAtk.y);

    // Defender loses 6%/s = 0.06/30 per tick and moves 30% slower (0.7x)
    expect(bDef.hp).toBeCloseTo(bDef.maxHp - (bDef.maxHp * 0.06) / SIEGE.tickRate, 6);
    const dPlain = Math.hypot(pDef.x - 20, pDef.y - 20);
    const dBlight = Math.hypot(bDef.x - 20, bDef.y - 20);
    expect(dBlight).toBeCloseTo(dPlain * 0.7, 6);

    // Fire rate 20% slower: place defender adjacent to attacker, count blows over 200 ticks
    const firePlain = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(firePlain, [{ tick: 0, ship: 'SHIELD', level: 5, hpLost: 0, x: 10, y: 10 }]);
    deployShip(firePlain, { ship: 'SNIPER', level: 1, x: 12, y: 10, team: 'DEFENSE' });

    const fireBlight = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(fireBlight, [{ tick: 0, ship: 'SHIELD', level: 5, hpLost: 0, x: 10, y: 10 }]);
    deployShip(fireBlight, { ship: 'SNIPER', level: 1, x: 12, y: 10, team: 'DEFENSE' });
    queueCapsuleDrops(fireBlight, [{ tick: 0, capsule: 'BLIGHT', x: 12, y: 10 }]);

    // Freeze attacker HP high so it doesn't die and doesn't kill sniper
    stepSiege(firePlain);
    stepSiege(fireBlight);
    bare(firePlain); bare(fireBlight);
    const atkP = firePlain.units.find((u) => u.team === 'ATTACK')!;
    const atkB = fireBlight.units.find((u) => u.team === 'ATTACK')!;
    const snpP = firePlain.units.find((u) => u.team === 'DEFENSE')!;
    const snpB = fireBlight.units.find((u) => u.team === 'DEFENSE')!;
    atkP.hitDamage = 0; atkB.hitDamage = 0;
    atkP.hp = 100_000; atkP.maxHp = 100_000;
    atkB.hp = 100_000; atkB.maxHp = 100_000;
    snpB.hp = 100_000; snpB.maxHp = 100_000;
    snpP.cooldown = 0; snpB.cooldown = 0;
    snpP.aim = 0; snpB.aim = 0;
    // One blow a second, so 5 s show the 20 % slower fire (a Sniper reloads in 3 s).
    snpP.attackTicks = 30; snpB.attackTicks = 30;

    for (let i = 0; i < 150; i++) stepSiege(firePlain);
    for (let i = 0; i < 150; i++) stepSiege(fireBlight);
    const hitsPlain = Math.round((100_000 - atkP.hp) / snpP.hitDamage);
    const hitsBlight = Math.round((100_000 - atkB.hp) / snpB.hitDamage);
    expect(hitsPlain).toBeGreaterThan(3);
    expect(hitsBlight).toBeLessThan(hitsPlain);
    expect(hitsBlight / hitsPlain).toBeCloseTo(0.8, 1);
  });

  it('BREAKER takes 40% maxHp from walls and gates and 10% maxHp from buildings (never below 1 hp)', () => {
    const layout: SiegeLayoutItem[] = [
      B('cc', 'COMMAND_CENTER', 5, 19, 19),
      W('w1', 4, 18, 20),
      W('g1', 4, 18, 21, true),
    ];
    const s = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 1, y: 1 }]);
    queueCapsuleDrops(s, [{ tick: 0, capsule: 'BREAKER', x: 18.5, y: 20.5 }]);

    const wMax = s.wallMaxHp[20 * SIEGE.size + 18]!;
    const gMax = s.wallMaxHp[21 * SIEGE.size + 18]!;
    const cc = s.buildings[0]!;
    const ccMax = cc.maxHp;

    stepSiege(s);
    expect(wallAt(s, 18, 20)).toBeCloseTo(wMax * 0.6, 6);
    expect(wallAt(s, 18, 21)).toBeCloseTo(gMax * 0.6, 6);
    expect(cc.hp).toBeCloseTo(ccMax * 0.9, 6);

    // Drop 3 more BREAKERs on the gate and low-HP building: gate breaks (0), building clamps at 1 hp
    cc.hp = 20;
    queueCapsuleDrops(s, [
      { tick: 1, capsule: 'BREAKER', x: 18.5, y: 20.5 },
      { tick: 2, capsule: 'BREAKER', x: 18.5, y: 20.5 },
      { tick: 3, capsule: 'BREAKER', x: 18.5, y: 20.5 },
    ]);
    stepSiege(s);
    stepSiege(s);
    stepSiege(s);
    expect(wallAt(s, 18, 20)).toBe(0);
    expect(wallAt(s, 18, 21)).toBe(0);
    expect(cc.alive).toBe(true);
    expect(cc.hp).toBe(1);
    expect(siegeResult(s).capsulesUsed).toEqual({ BREAKER: 4 });
  });

  it('is deterministic: two runs produce the same hash, hash includes zones, and capsulesAfter returns unused', () => {
    const layout: SiegeLayoutItem[] = [B('cc', 'COMMAND_CENTER', 5, 19, 19)];
    const run = (drops: CapsuleDrop[]) => {
      const s = createSiege({ layout, seed: 7, reserve: 1 });
      const v = validateDrops([{ tick: 0, ship: 'SHIELD', x: 1, y: 20 }], [{ ship: 'SHIELD', level: 2, hpLost: 0 }], deployMask(layout));
      if (!v.ok) throw new Error(v.code);
      queueDrops(s, v.drops);
      queueCapsuleDrops(s, drops);
      for (let i = 0; i < 20; i++) stepSiege(s);
      return hashSiege(s);
    };
    const h1 = run([{ tick: 2, capsule: 'RAGE', x: 5, y: 20 }]);
    const h2 = run([{ tick: 2, capsule: 'RAGE', x: 5, y: 20 }]);
    const hFar = run([{ tick: 2, capsule: 'RAGE', x: 35, y: 35 }]);
    const hNone = run([]);
    expect(h1).toBe(h2);
    // Active zone far from units still changes the hash
    expect(hFar).not.toBe(hNone);

    expect(capsulesAfter({ RAGE: 2, MEND: 1 }, { RAGE: 1 })).toEqual({ RAGE: 1, MEND: 1 });
    expect(capsulesAfter({ RAGE: 1 }, { RAGE: 1 })).toEqual({});
    expect(capsulesAfter({ RAGE: 1, FIELD_MEND: 1 }, {})).toEqual({ RAGE: 1 });
  });
});
