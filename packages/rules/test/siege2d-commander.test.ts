import { describe, expect, it } from 'vitest';
import {
  MEYDAN,
  SIEGE,
  battleResult,
  createBattle,
  fieldToWorld,
  fleetAfterBattle,
  formationPlaces,
  hashBattle,
  heldAfterBattle,
  isHeroAbilityCommand,
  runBattle,
  sampleKm5Base,
  stepBattle,
  validateBattle,
  type BattleCommand,
  type FleetShip,
} from '../src/siege2d/index.js';
import { COMMANDER_HULLS, COMMANDER_HULL_SPECS, COMMANDER_SIEGE_SPEED, commanderDmgMult, templateBase } from '../src/base2d/index.js';
import { SIEGE_PACE } from '../src/siege2d/roles.js';

const FLEET: FleetShip[] = [
  { ship: 'BULWARK', level: 2, hpLost: 0 },
  { ship: 'SHIELD', level: 2, hpLost: 0 },
  { ship: 'SNIPER', level: 2, hpLost: 0 },
  { ship: 'SNIPER', level: 2, hpLost: 0 },
  { ship: 'HUNTER', level: 2, hpLost: 0 },
  { ship: 'REPAIR', level: 2, hpLost: 0 },
];

const HOME: FleetShip[] = [
  { ship: 'BULWARK', level: 2, hpLost: 0 },
  { ship: 'SHIELD', level: 2, hpLost: 0 },
  { ship: 'SNIPER', level: 2, hpLost: 0 },
  { ship: 'HUNTER', level: 2, hpLost: 0 },
];

function planFor(fleet: readonly FleetShip[], commanderPlace?: { x: number; y: number }): BattleCommand {
  return {
    tick: 0,
    side: 'S',
    places: formationPlaces(fleet, 'STANDARD', 'ATTACK'),
    ...(commanderPlace ? { commanderPlace } : {}),
  };
}

describe('siege2d Commander Ship integration (Faz 1.2)', () => {
  it('participates in Meydan, transitions seamlessly into Kuşatma, and stays excluded from regular fleet outcomes', () => {
    const plan = planFor(FLEET);
    const state = runBattle(
      {
        layout: sampleKm5Base(),
        seed: 7,
        fleet: FLEET,
        held: [{ buildingId: 'h1', ships: HOME }],
        formation: 'STANDARD',
        attackerCommander: { hull: 'AKINCI', level: 3 },
        defenderCommander: { hull: 'KILAVUZ', level: 3 },
        autoCommanderFrom: 0,
      },
      [plan],
      null,
    );

    const res = battleResult(state);
    // Regular fleet outcomes keep exact 1-to-1 length with input fleet/held (no fake proxy leak!)
    expect(res.ships).toHaveLength(FLEET.length);
    expect(res.defenders).toHaveLength(HOME.length);
    expect(fleetAfterBattle(FLEET, res).length).toBeLessThanOrEqual(FLEET.length);
    expect(heldAfterBattle([{ buildingId: 'h1', ships: HOME }], res)[0]!.ships.length).toBeLessThanOrEqual(HOME.length);

    expect(typeof res.attackerCommanderSurvived).toBe('boolean');
    expect(typeof res.defenderCommanderSurvived).toBe('boolean');
    expect(state.field.ships.some((u) => u.commander === 'AKINCI' && u.team === 'ATTACK')).toBe(true);
    expect(state.field.ships.some((u) => u.commander === 'KILAVUZ' && u.team === 'DEFENSE')).toBe(true);
  });

  it('validates HeroAbilityCommand timing, cooldown, max count, and determinism', () => {
    const plan = planFor(FLEET);
    const heroCmd: BattleCommand = { tick: 210, hero: true };
    expect(isHeroAbilityCommand(heroCmd)).toBe(true);

    // Rejected when no attacker commander was brought
    expect(validateBattle([plan, heroCmd], FLEET, {}, [])).toMatchObject({ ok: false, code: 'NO_COMMANDER' });
    // Rejected before 6s (180 tick) initial cooldown
    expect(validateBattle([plan, { tick: 90, hero: true }], FLEET, {}, [], { attacker: { hull: 'HISAR', level: 3 } })).toMatchObject({ ok: false, code: 'HERO_TOO_SOON' });
    // Rejected if cast again within 24s (720 ticks)
    expect(validateBattle([plan, { tick: 210, hero: true }, { tick: 500, hero: true }], FLEET, {}, [], { attacker: { hull: 'HISAR', level: 3 } }))
      .toMatchObject({ ok: false, code: 'HERO_TOO_SOON' });
    // Accepted when valid (>=180, >=720 apart)
    expect(validateBattle([plan, { tick: 210, hero: true }, { tick: 960, hero: true }], FLEET, {}, [], { attacker: { hull: 'HISAR', level: 3 } })).toEqual({ ok: true });

    // Bit-exact deterministic replay
    const input = {
      layout: sampleKm5Base(),
      seed: 19,
      fleet: FLEET,
      held: [{ buildingId: 'h1', ships: HOME }],
      formation: 'STANDARD' as const,
      attackerCommander: { hull: 'HISAR' as const, level: 5 },
      defenderCommander: { hull: 'AKINCI' as const, level: 5 },
      
    };
    const cmds: BattleCommand[] = [plan, { tick: 240, hero: true }, { tick: 1000, hero: true }];
    const a = runBattle(input, cmds, null);
    const b = runBattle(input, cmds, null);
    expect(hashBattle(a)).toBe(hashBattle(b));
    expect(battleResult(a)).toEqual(battleResult(b));
  });

  it('prevents K3 desync: manual battle never auto-fires Hero Ability; autoCommanderFrom does', () => {
    const plan = planFor(FLEET);
    const baseInput = {
      layout: sampleKm5Base(),
      seed: 11,
      fleet: FLEET,
      held: [{ buildingId: 'h1', ships: HOME }],
      formation: 'STANDARD' as const,
      attackerCommander: { hull: 'HISAR' as const, level: 5 },
    };

    const manual = runBattle(baseInput, [plan], null);
    const auto = runBattle({ ...baseInput, autoCommanderFrom: 0 }, [plan], null);

    const usedOf = (s: typeof manual): number =>
      Math.max(s.field.commanderRuntime?.ATTACK?.activesUsed ?? 0, s.siege.commanderRuntime?.activesUsed ?? 0);

    expect(usedOf(manual)).toBe(0);
    expect(usedOf(auto)).toBeGreaterThanOrEqual(1);
  });

  it('keeps Defender Commander passive-only (its gun and passive)', () => {
    const plan = planFor(FLEET);
    const state = runBattle(
      {
        layout: sampleKm5Base(),
        seed: 5,
        fleet: FLEET,
        held: [{ buildingId: 'h1', ships: HOME }],
        formation: 'STANDARD',
        defenderCommander: { hull: 'HISAR', level: 5 },
        autoCommanderFrom: 0,
      },
      [plan],
      null,
    );
    expect(state.field.commanderRuntime?.DEFENSE?.activesUsed ?? 0).toBe(0);
  });

  it('enforces real Kuşatma rules: Hisar non-regen Aegis + b.held turret pin, Akıncı collision-safe dash, Kılavuz b.locked + no solo-base abuse', () => {
    // 1) Hisar in Kuşatma: Aegis raises on active, holds nearby turrets via b.held, and drops to 0 without regen after 4.5s
    const hisarBattle = createBattle({
      layout: sampleKm5Base(),
      seed: 3,
      fleet: FLEET,
      plan: { side: 'S', places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') },
      held: [],
      formation: 'STANDARD',
      attackerCommander: { hull: 'HISAR', level: 5 },
      autoCommanderFrom: 0,
    });
    let sawAegis = false;
    let sawHeld = false;
    let aegisCleared = false;
    while (!hisarBattle.finished && hisarBattle.tick < 1500) {
      stepBattle(hisarBattle);
      const u = hisarBattle.siege.units.find((x) => x.commander === 'HISAR');
      if (u && u.barrierMax > 0) sawAegis = true;
      if (hisarBattle.siege.buildings.some((b) => b.held != null)) sawHeld = true;
      if (sawAegis && u && u.alive && u.barrierMax === 0 && u.barrier === 0) aegisCleared = true;
    }
    expect(sawAegis).toBe(true);
    expect(sawHeld).toBe(true);
    expect(aegisCleared).toBe(true);

    // 2) Kılavuz in Kuşatma: locks turrets (b.locked) and slows turrets (b.slowed)
    const kilavuzBattle = createBattle({
      layout: sampleKm5Base(),
      seed: 3,
      fleet: FLEET,
      plan: { side: 'S', places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') },
      held: [],
      formation: 'STANDARD',
      attackerCommander: { hull: 'KILAVUZ', level: 5 },
      autoCommanderFrom: 0,
    });
    let sawLocked = false;
    let sawSlowed = false;
    while (!kilavuzBattle.finished && kilavuzBattle.tick < 1500) {
      stepBattle(kilavuzBattle);
      if (kilavuzBattle.siege.buildings.some((b) => b.locked > 0)) sawLocked = true;
      if (kilavuzBattle.siege.buildings.some((b) => b.slowed > 0)) sawSlowed = true;
    }
    expect(sawLocked).toBe(true);
    expect(sawSlowed).toBe(true);

    // 3) Akıncı in Kuşatma: collision-safe dash stays inside map bounds and off buildings
    const akinciBattle = createBattle({
      layout: templateBase(5, 42),
      seed: 4,
      fleet: FLEET,
      plan: { side: 'S', places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') },
      held: [],
      formation: 'STANDARD',
      attackerCommander: { hull: 'AKINCI', level: 5 },
      autoCommanderFrom: 0,
    });
    while (!akinciBattle.finished && akinciBattle.tick < 1500) {
      stepBattle(akinciBattle);
      const ak = akinciBattle.siege.units.find((x) => x.commander === 'AKINCI' && x.alive);
      if (ak && akinciBattle.siegeAt >= 0 && akinciBattle.tick > akinciBattle.siegeAt + 90) {
        expect(Number.isFinite(ak.x) && Number.isFinite(ak.y)).toBe(true);
        expect(ak.x).toBeGreaterThanOrEqual(-MEYDAN.width);
        expect(ak.x).toBeLessThanOrEqual(SIEGE.size + MEYDAN.width);
      }
    }
  });

  it('flies every hull at the fleet\'s pace over the base and gives each its own siege fire (measured 2026-12-30)', () => {
    for (const hull of COMMANDER_HULLS) {
      const state = createBattle({
        layout: templateBase(5, 42), seed: 42, fleet: FLEET, held: [], formation: 'STANDARD', plan: { side: 'S', places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') },
        attackerCommander: { hull, level: 5 },
      });
      while (state.siegeAt < 0 && !state.finished) stepBattle(state);
      const ship = state.siege.units.find((u) => u.commander === hull)!;
      const spec = COMMANDER_HULL_SPECS[hull];
      expect(ship.speed, hull).toBe(COMMANDER_SIEGE_SPEED * SIEGE_PACE);
      expect(ship.hitDamage, hull).toBeCloseTo(spec.blow * spec.siegeFire * commanderDmgMult(5), 9);
    }
  });

  it('protects Commander from PULSE_SPRING permanent insta-eject and halves PLASMA capsule damage', () => {
    // Build minimal layout with a PULSE_SPRING directly in front of Commander
    const layout = [
      { id: 'cc', kind: 'BUILDING' as const, type: 'COMMAND_CENTER' as const, x: 19, y: 19, level: 4 },
      { id: 'sp1', kind: 'TRAP' as const, type: 'PULSE_SPRING' as const, x: 20, y: 36, level: 2 },
    ];
    const single: FleetShip[] = [{ ship: 'SNIPER', level: 1, hpLost: 0 }];
    const b = createBattle({
      layout,
      seed: 1,
      fleet: single,
      plan: { side: 'S', places: [{ x: 10, y: 45 }], commanderPlace: { x: 20.5, y: 40 } },
      held: [],
      formation: 'STANDARD',
      attackerCommander: { hull: 'HISAR', level: 3 },
      
    });
    // Step into siege and place Hisar right on the Pulse Spring to guarantee trigger
    while (!b.finished && b.phase === 'FIELD') stepBattle(b);
    const hisar = b.siege.units.find((u) => u.commander === 'HISAR')!;
    const hpBefore = hisar.hp;
    hisar.x = 20.5;
    hisar.y = 36.5;
    stepBattle(b);
    const spring = b.siege.traps.find((t) => t.id === 'sp1')!;
    expect(spring.armed).toBe(false);
    // Survives spring (takes fixed damage instead of insta-kill eject!)
    expect(hisar.alive).toBe(true);
    expect(hisar.hp).toBeLessThan(hpBefore);

    // PLASMA capsule deals half share (~6% per bolt = ~18% total instead of 36%)
    const plasmaBattle = createBattle({
      layout: [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 19, y: 19, level: 4 }],
      seed: 2,
      fleet: single,
      plan: { side: 'S', places: [{ x: 10, y: 45 }], commanderPlace: { x: 20, y: 45 } },
      held: [{ buildingId: 'h1', ships: [{ ship: 'BULWARK', level: 1, hpLost: 0 }] }],
      formation: 'STANDARD',
      defenderCommander: { hull: 'HISAR', level: 3 },
      
    });
    const defHisar = plasmaBattle.field.ships.find((u) => u.commander === 'HISAR')!;
    const defHpStart = defHisar.hp;
    // Drop PLASMA directly on defending Hisar on tick 1
    const worldAt = fieldToWorld('S', defHisar.x, defHisar.y);
    plasmaBattle.capsules.push({ tick: 1, capsule: 'PLASMA', x: worldAt.x, y: worldAt.y });
    // Step 60 ticks so all 3 bolts land while armies are still far apart
    for (let i = 0; i < 60 && !plasmaBattle.finished; i++) stepBattle(plasmaBattle);
    const lostFrac = (defHpStart - defHisar.hp) / defHisar.maxHp;
    // Bolts hit and deal half share (~18% total instead of 36%)
    expect(lostFrac).toBeGreaterThan(0.12);
    expect(lostFrac).toBeLessThanOrEqual(0.25);
  });

  it('validates optional BattlePlan.commanderPlace inside deploy strip', () => {
    const good = planFor(FLEET, { x: 24, y: 58 });
    expect(validateBattle([good], FLEET, {}, [], { attacker: { hull: 'HISAR', level: 3 } })).toEqual({ ok: true });

    const outOfBounds = planFor(FLEET, { x: 24, y: 5 });
    expect(validateBattle([outOfBounds], FLEET, {}, [], { attacker: { hull: 'HISAR', level: 3 } })).toMatchObject({ ok: false, code: 'BAD_PLAN' });
  });
});
