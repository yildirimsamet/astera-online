import { describe, expect, expectTypeOf, it } from 'vitest';
import type { GroundHullId, PhysicalHullId } from '../src/types.js';
import * as combat2d from '../src/combat2d/index.js';
import {
  DEFAULT_SHIP_BLUEPRINTS,
  createStackInput,
  emptyFleetCounts,
  runCombatSim,
  stackOutcomes,
  FORMATION_PRESETS,
  type FleetCounts,
  type FormationPresetId,
  type ShipTypeId,
} from '../src/combat2d/index.js';
import type { HpDamageLot } from '../src/radiationHp.js';

/**
 * STEP 2.1b — THE ENGINE'S BOUNDARY (docs/muharebe-temel-plani-2026-11-27.md §8.7–8.8).
 * The engine simulates physics and nothing else; Sürüm 2 features are not carried as dead code.
 */
describe('combat2d boundary (step 2.1b)', () => {
  it('2.1b-1: carries no Sürüm 2 ship levels, no custom formation and no unused seed', () => {
    for (const gone of ['defaultShipLevels', 'resolveBlueprintForLevel', 'resolveStackBlueprints', 'SHIP_MILESTONES']) {
      expect(gone in combat2d, gone).toBe(false);
    }
    const stack = createStackInput('A', 'p', 's', emptyFleetCounts(), { retreatThreshold: 0.5 });
    expect(Object.keys(stack).sort()).toEqual(['counts', 'ownerId', 'retreatThreshold', 'stackId', 'team', 'wounds'].sort());
    const sim = combat2d.createCombatSim({ stacks: [stack] });
    expect('seed' in sim).toBe(false);
  });

  it('2.1b-1: a blueprint is physics only — names, letters and prices live in the catalogue and i18n', () => {
    for (const bp of Object.values(DEFAULT_SHIP_BLUEPRINTS)) {
      expect('name' in bp, bp.id).toBe(false);
      expect('code' in bp, bp.id).toBe(false);
      expect('cost' in bp, bp.id).toBe(false);
    }
  });

  it('2.1b-3: the engine names ships with the catalogue ids, not a second list', () => {
    expectTypeOf<ShipTypeId>().toEqualTypeOf<PhysicalHullId | GroundHullId>();
  });

  it('2.1b-4: a Swarm drone is one ship — the engine spawns exactly the drones it is given', () => {
    for (const bp of Object.values(DEFAULT_SHIP_BLUEPRINTS)) expect('spawnCount' in bp, bp.id).toBe(false);
    const sim = combat2d.createCombatSim({
      stacks: [createStackInput('A', 'p', 's', { ...emptyFleetCounts(), SWARM: 7, SNIPER: 2 })],
    });
    expect(sim.ships.filter((s) => s.type === 'SWARM')).toHaveLength(7);
    expect(sim.ships).toHaveLength(9);
  });

  describe('2.1b-5: wounds enter ship by ship, as the live HpDamageLots', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });
    const spawn = (counts: FleetCounts, wounds: readonly HpDamageLot[]) =>
      combat2d.createCombatSim({ stacks: [createStackInput('A', 'p', 's', counts, { wounds })] });
    const hpFractions = (sim: ReturnType<typeof spawn>, type: ShipTypeId) =>
      sim.ships.filter((x) => x.type === type).map((x) => x.hp / x.maxHp).sort((a, b) => a - b);

    it('five ships at 10% and five whole stay exactly that — never ten at 55%', () => {
      const sim = spawn(fleet({ SNIPER: 10 }), [{ hull: 'SNIPER', count: 5, damageBp: 9000 }]);
      const hp = hpFractions(sim, 'SNIPER');
      expect(hp.slice(0, 5).every((f) => Math.abs(f - 0.1) < 1e-12)).toBe(true);
      expect(hp.slice(5)).toEqual([1, 1, 1, 1, 1]);
    });

    it('keeps the sub-basis-point remainder the live HP settlement carries', () => {
      const sim = spawn(fleet({ SHIELD: 1 }), [{ hull: 'SHIELD', count: 1, damageBp: 2500, remainderBp: 0.5 }]);
      expect(hpFractions(sim, 'SHIELD')[0]).toBeCloseTo(1 - 2500.5 / 10_000, 12);
    });

    it('refuses wounds the caller should have filtered: a ship that cannot fight, more wounds than ships, a hull not in the battle', () => {
      expect(() => spawn(fleet({ SNIPER: 2 }), [{ hull: 'SNIPER', count: 1, damageBp: 9500 }])).toThrow(RangeError);
      expect(() => spawn(fleet({ SNIPER: 2 }), [{ hull: 'SNIPER', count: 3, damageBp: 100 }])).toThrow(RangeError);
      expect(() => spawn(fleet({ SNIPER: 2 }), [{ hull: 'DART', count: 1, damageBp: 100 }])).toThrow(RangeError);
    });

    it('a battle that never fires hands back exactly the wounds it was given', () => {
      const wounds: HpDamageLot[] = [
        { hull: 'SHIELD', count: 2, damageBp: 4000, remainderBp: 0 },
        { hull: 'SWARM', count: 3, damageBp: 1234, remainderBp: 0.25 },
      ];
      const sim = spawn(fleet({ SHIELD: 3, SWARM: 5 }), wounds);
      const out = stackOutcomes(sim)[0]!;
      expect(out.survivors).toEqual({ SHIELD: 3, SWARM: 5 });
      const sortLots = (l: readonly HpDamageLot[]) => [...l].sort((a, b) => a.hull.localeCompare(b.hull));
      expect(sortLots(out.survivorDamage).map((l) => ({ ...l, remainderBp: +(l.remainderBp ?? 0).toFixed(9) }))).toEqual(sortLots(wounds));
    });

    it('carries no second partition of the live combat rule', () => {
      expect('partitionEligibleCombat2DFleet' in combat2d).toBe(false);
    });
  });

  describe('2.1b-6: a side spawns as one fleet in its leader\'s formation (plan §4: supporters join the host\'s formation)', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });
    const everyType = fleet({ SHIELD: 6, SNIPER: 6, ASSASSIN: 6, SWARM: 6, BOMBER: 6, REPAIR: 6, VORTEX: 6, EMP: 6 });
    const seats = (sim: ReturnType<typeof combat2d.createCombatSim>) =>
      sim.ships.filter((x) => x.team === 'A').map((x) => `${x.type}@${x.x.toFixed(6)},${x.y.toFixed(6)}`).sort();

    for (const formation of Object.keys(FORMATION_PRESETS) as FormationPresetId[]) {
      it(`${formation}: host + supporter take exactly the seats one fleet of the same ships would`, () => {
        const joint = combat2d.createCombatSim({
          formations: { A: formation },
          stacks: [
            createStackInput('A', 'host', 'h', everyType),
            createStackInput('A', 'ally', 'a', everyType),
            createStackInput('B', 'def', 'd', fleet({ SNIPER: 1 })),
          ],
        });
        const doubled = Object.fromEntries(Object.entries(everyType).map(([k, v]) => [k, v * 2])) as FleetCounts;
        const single = combat2d.createCombatSim({
          formations: { A: formation },
          stacks: [createStackInput('A', 'host', 'h', doubled), createStackInput('B', 'def', 'd', fleet({ SNIPER: 1 }))],
        });
        expect(seats(joint)).toEqual(seats(single));
        // No two ships of a side are born on one spot.
        expect(new Set(seats(joint)).size).toBe(joint.ships.filter((x) => x.team === 'A').length);
        // Each ship still belongs to its own commander and stack.
        expect(joint.ships.filter((x) => x.stackId === 'a').every((x) => x.ownerId === 'ally')).toBe(true);
        expect(joint.ships.filter((x) => x.stackId === 'a')).toHaveLength(48);
      });
    }
  });

  describe('2.1b-7: the engine reports each stack ship by ship, in the live outcome shape', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });
    const battle = () => runCombatSim(combat2d.createCombatSim({
      stacks: [
        createStackInput('A', 'raider1', 'r1', fleet({ SWARM: 40, ASSASSIN: 4, SHIELD: 3 }), {
          wounds: [{ hull: 'SHIELD', count: 2, damageBp: 3000 }],
        }),
        createStackInput('A', 'raider2', 'r2', fleet({ SNIPER: 6, EMP: 2 }), { retreatThreshold: 0.5 }),
        createStackInput('B', 'host', 'host', fleet({ SHIELD: 3, BOMBER: 4, BASTION: 1, THORN: 2 })),
        createStackInput('B', 'ally', 'ally', fleet({ REPAIR: 3, SNIPER: 3 }), { retreatThreshold: 0.25 }),
      ],
      aegis: { B: { maxShield: 600 } },
    }));
    const sum = (f: Partial<Record<string, number>>) => Object.values(f).reduce<number>((a, b) => a + (b ?? 0), 0);

    it('conserves every ship: sent = survivors + losses, retreated within survivors, wounds within survivors', () => {
      const sim = battle();
      const out = stackOutcomes(sim);
      expect(out.map((o) => [o.stackId, o.ownerId, o.team])).toEqual([
        ['r1', 'raider1', 'A'], ['r2', 'raider2', 'A'], ['host', 'host', 'B'], ['ally', 'ally', 'B'],
      ]);
      expect(out[0]!.sent).toEqual({ SWARM: 40, ASSASSIN: 4, SHIELD: 3 });
      expect(out[2]!.sent).toEqual({ SHIELD: 3, BOMBER: 4, BASTION: 1, THORN: 2 });
      for (const o of out) {
        const hulls = new Set([...Object.keys(o.sent), ...Object.keys(o.survivors), ...Object.keys(o.losses)]);
        for (const h of hulls) {
          const hull = h as keyof typeof o.sent;
          expect((o.survivors[hull] ?? 0) + (o.losses[hull] ?? 0), `${o.stackId} ${h}`).toBe(o.sent[hull] ?? 0);
          expect(o.retreated[hull] ?? 0).toBeLessThanOrEqual(o.survivors[hull] ?? 0);
        }
        // Sparse, like a live Fleet: no zero entries.
        for (const f of [o.sent, o.survivors, o.losses, o.retreated]) expect(Object.values(f).every((n) => n > 0)).toBe(true);
        for (const lot of o.survivorDamage) {
          expect(combat2d.GROUND_TURRET_TYPES).not.toContain(lot.hull);
          expect(lot.damageBp).toBeGreaterThanOrEqual(0);
          expect(lot.damageBp).toBeLessThan(10_000);
          expect(lot.remainderBp ?? 0).toBeGreaterThanOrEqual(0);
          expect(lot.remainderBp ?? 0).toBeLessThan(1);
        }
        const woundedByHull: Record<string, number> = {};
        for (const lot of o.survivorDamage) woundedByHull[lot.hull] = (woundedByHull[lot.hull] ?? 0) + lot.count;
        for (const [h, n] of Object.entries(woundedByHull)) expect(n).toBeLessThanOrEqual(o.survivors[h as keyof typeof o.survivors] ?? 0);
      }
      // Nothing is lost between the engine's ships and the report.
      expect(sum(Object.fromEntries(out.flatMap((o) => Object.entries(o.sent))))).toBeGreaterThan(0);
      expect(out.reduce((n, o) => n + sum(o.sent), 0)).toBe(sim.ships.length);
      expect(out.reduce((n, o) => n + sum(o.losses), 0)).toBe(sim.ships.filter((x) => !x.alive && !x.escaped).length);
      expect(out.reduce((n, o) => n + sum(o.retreated), 0)).toBe(sim.ships.filter((x) => x.escaped).length);
    });

    it('a ship that escaped is a survivor and retreated; a dead one is a loss', () => {
      const sim = combat2d.createCombatSim({
        stacks: [createStackInput('A', 'p', 's', fleet({ SNIPER: 3 })), createStackInput('B', 'q', 't', fleet({ SNIPER: 1 }))],
      });
      const [a, b] = sim.ships.filter((x) => x.stackId === 's');
      a!.alive = false;
      a!.escaped = true;
      b!.alive = false;
      b!.hp = 0;
      const out = stackOutcomes(sim)[0]!;
      expect(out).toMatchObject({ sent: { SNIPER: 3 }, survivors: { SNIPER: 2 }, retreated: { SNIPER: 1 }, losses: { SNIPER: 1 } });
    });

    it('carries no second extraction', () => {
      expect('extractCombat2DDamageLots' in combat2d).toBe(false);
    });
  });

  describe('2.1b-8: one entry runs the battle once and, when asked, records it on the way', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });
    const config = () => ({
      stacks: [
        createStackInput('A', 'a', 'sa', fleet({ SHIELD: 3, SNIPER: 4, EMP: 2 })),
        createStackInput('B', 'b', 'sb', fleet({ SHIELD: 2, BOMBER: 4, THORN: 2 })),
      ],
      aegis: { B: { maxShield: 400 } },
    });

    it('recording never changes the battle', () => {
      const plain = combat2d.simulateBattle(config());
      const recorded = combat2d.simulateBattle(config(), { record: true });
      expect(plain.replay).toBeUndefined();
      expect(recorded.replay).toBeDefined();
      expect(recorded.result).toEqual(plain.result);
    });

    it('the replay carries what playback needs, not a second copy of the result', () => {
      const { result, replay } = combat2d.simulateBattle(config(), { record: true });
      expect('summary' in replay).toBe(false);
      expect(replay.durationSec).toBe(result.summary.durationSec);
      expect(replay.roster.length).toBeGreaterThan(0);
      expect(result.stacks.map((o) => o.stackId)).toEqual(['sa', 'sb']);
    });

    it('a redacted replay holds no ships, frames or events', () => {
      const { replay } = combat2d.simulateBattle(config(), { record: true, attackerVisible: false });
      expect(replay).toMatchObject({ redacted: true, roster: [], keyframes: [], events: [] });
    });

    it('carries no second way to run a recorded battle', () => {
      expect('recordCombatReplay' in combat2d).toBe(false);
    });
  });

  it('2.1b-9: carries no copy of the live grade, escape, valuation or salvage', () => {
    for (const gone of ['resolveCombat2DGrade', 'COMBAT2D_GRADE_RULES', 'evaluateCombat2DEscape', 'fleetResourceCost', 'resourceValue', 'SHIP_ECONOMY']) {
      expect(gone in combat2d, gone).toBe(false);
    }
    const { result } = combat2d.simulateBattle({
      stacks: [createStackInput('A', 'a', 'sa', { ...emptyFleetCounts(), SNIPER: 2 }), createStackInput('B', 'b', 'sb', { ...emptyFleetCounts(), THORN: 1 })],
    });
    for (const gone of ['valueInitial', 'valueSurvived', 'valueLost', 'resourcesInitial', 'resourcesLost', 'defenceSalvage']) {
      expect(gone in result.summary.teams.A, gone).toBe(false);
    }
    expect('byStack' in result.summary).toBe(false); // the stacks are `result.stacks` (2.1b-7)
  });

  describe('2.1b-10: retreat follows the rule the player sets, with no hidden modifiers (measured, plan §8.5)', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });

    it('carries none of the three hidden retreat constants', () => {
      for (const gone of ['retreatDamageMult', 'retreatDamageMultInVortex', 'retreatWoundWeight', 'rearguardMinHpFrac', 'rearguardSec']) {
        expect(gone in combat2d.COMBAT2D_CONSTANTS, gone).toBe(false);
      }
    });

    it('a retreating ship takes the same damage as one that stands', () => {
      const sim = combat2d.createCombatSim({
        stacks: [createStackInput('A', 'a', 'sa', fleet({ SNIPER: 2 })), createStackInput('B', 'b', 'sb', fleet({ SNIPER: 1 }))],
      });
      const [running, standing] = sim.ships.filter((x) => x.team === 'A');
      running!.isRetreating = true;
      combat2d.applyDamageToShip(sim, -1, running!, 10, running!.x + 5, running!.y, false, 'B');
      combat2d.applyDamageToShip(sim, -1, standing!, 10, standing!.x + 5, standing!.y, false, 'B');
      expect(running!.hp).toBe(standing!.hp);
    });

    it('a 50% threshold fires when the stack has lost exactly half its strength, wounds counted in full', () => {
      const sim = combat2d.createCombatSim({
        stacks: [
          createStackInput('A', 'a', 'sa', fleet({ SWARM: 4 }), { retreatThreshold: 0.5 }),
          createStackInput('B', 'b', 'sb', fleet({ SNIPER: 1 })),
        ],
      });
      for (const drone of sim.ships.filter((x) => x.team === 'A')) drone.hp = drone.maxHp / 2;
      combat2d.stepCombatSim(sim);
      expect(sim.stacks[0]!.retreating).toBe(true);
    });

    it('every ship of a retreating stack runs: an Öncü does not stay behind to fire', () => {
      const sim = combat2d.createCombatSim({
        stacks: [
          createStackInput('A', 'a', 'sa', fleet({ SHIELD: 1, SNIPER: 4 }), { retreatThreshold: 0.5 }),
          createStackInput('B', 'b', 'sb', fleet({ SNIPER: 1 })),
        ],
      });
      const [oncu] = sim.ships.filter((x) => x.type === 'SHIELD');
      const enemy = sim.ships.find((x) => x.team === 'B')!;
      enemy.x = oncu!.x + 1;
      enemy.y = oncu!.y;
      // Three of four Snipers lost: half the stack's worth gone, one Sniper still running beside the Öncü.
      for (const x of sim.ships.filter((y) => y.team === 'A' && y.type === 'SNIPER').slice(0, 3)) {
        x.alive = false;
        x.hp = 0;
      }
      combat2d.stepCombatSim(sim);
      expect(sim.stacks[0]!.retreating).toBe(true);
      expect(oncu!.targetIdx).toBe(-1);
    });
  });

  describe('2.2a: the statistics the live settlement reads (hull damage per stack, Aegis cover while armed)', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });

    it('a stack hullDamage is the hull HP it took off enemy ships — not shields, not the dome', () => {
      const sim = runCombatSim(combat2d.createCombatSim({
        stacks: [
          createStackInput('A', 'a1', 's1', fleet({ SNIPER: 4 })),
          createStackInput('A', 'a2', 's2', fleet({ BOMBER: 3, EMP: 1 })),
          createStackInput('B', 'd', 'd', fleet({ SNIPER: 5, SHIELD: 1 })),
        ],
        aegis: { B: { maxShield: 300 } },
      }));
      const out = stackOutcomes(sim);
      const defenderHullLost = sim.ships.filter((x) => x.team === 'B').reduce((n, x) => n + (x.initialHp - x.hp), 0);
      const attackerHull = out.filter((o) => o.team === 'A').reduce((n, o) => n + o.hullDamage, 0);
      expect(attackerHull).toBeCloseTo(defenderHullLost, 6);
      expect(out[0]!.hullDamage).toBeGreaterThan(0);
      expect(out[1]!.hullDamage).toBeGreaterThan(0);
    });

    it('the dome counts as armed cover only while a defending ship stands', () => {
      const bare = combat2d.simulateBattle({
        stacks: [createStackInput('A', 'a', 'sa', fleet({ SNIPER: 4 })), createStackInput('B', 'd', 'sd', fleet({}))],
        aegis: { B: { maxShield: 500 } },
      }).result.summary.teams.B;
      expect(bare.aegisAbsorbed).toBeGreaterThan(0);
      expect(bare.aegisAbsorbedWhileArmed).toBe(0);
      const guarded = combat2d.simulateBattle({
        stacks: [createStackInput('A', 'a', 'sa', fleet({ SNIPER: 6, EMP: 2 })), createStackInput('B', 'd', 'sd', fleet({ SHIELD: 2, THORN: 2 }))],
        aegis: { B: { maxShield: 500 } },
      }).result.summary.teams.B;
      expect(guarded.aegisAbsorbedWhileArmed).toBeGreaterThan(0);
      expect(guarded.aegisAbsorbedWhileArmed).toBeLessThanOrEqual(guarded.aegisAbsorbed);
    });
  });
});
