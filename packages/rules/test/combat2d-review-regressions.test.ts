import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SHIP_BLUEPRINTS,
  REPLAY_EVENT_KIND,
  SHIP_MILESTONES,
  aegisNormalizedRadius,
  clampOutsideAegisDome,
  classifyTargetClass,
  createCombatSim,
  createStackInput,
  emptyFleetCounts,
  evaluateCombat2DEscape,
  getAegisGeometry,
  recordCombatReplay,
  resolveBlueprintForLevel,
  resolveCombat2DGrade,
  runCombatSim,
  sampleReplayAtTime,
  stepCombatSim,
  summarizeCombatSim,
  type FleetCounts,
} from '../src/combat2d/index.js';

function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

describe('Astera Combat 2D — Adversarial Code Review Regression Suite (13 Confirmed Bugs)', () => {
  it('R1 (CRITICAL): clampOutsideAegisDome never leaks attackers inside dome near top/bottom arena edges', () => {
    for (const [w, h] of [
      [22, 13],
      [43, 25],
    ] as const) {
      for (const team of ['A', 'B'] as const) {
        const geom = getAegisGeometry(team, w, h);
        for (let x = 0.55; x <= w - 0.55; x += 0.25) {
          for (const y of [0.55, 0.7, 1.0, h - 1.0, h - 0.7, h - 0.55]) {
            const c = clampOutsideAegisDome(x, y, 0.45, geom, w, h);
            expect(c.x).toBeGreaterThanOrEqual(0.55 - 1e-9);
            expect(c.x).toBeLessThanOrEqual(w - 0.55 + 1e-9);
            expect(c.y).toBeGreaterThanOrEqual(0.55 - 1e-9);
            expect(c.y).toBeLessThanOrEqual(h - 0.55 + 1e-9);
            expect(aegisNormalizedRadius(c.x, c.y, geom)).toBeGreaterThan(1.0);
          }
        }
      }
    }
  });

  it('R2 (CRITICAL): wounded fleet entering combat does NOT trigger retreat on tick 0 before taking new battle losses', () => {
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 5, SNIPER: 5 }), {
          retreatThreshold: 0.25,
          initialHpFraction: { SHIELD: 0.6, SNIPER: 0.6 },
        }),
        createStackInput('B', 'pB', 'sB', fleet({ SNIPER: 1 })),
      ],
    });
    stepCombatSim(sim);
    expect(sim.stacks[0]!.retreating).toBe(false);
    expect(sim.stacks[0]!.retreatTriggeredSec).toBeNull();
    runCombatSim(sim);
    expect(summarizeCombatSim(sim).winner).toBe('A');
    expect(summarizeCombatSim(sim).teams.A.unitsEscaped).toBe(0);
  });

  it('R3 (HIGH): attacking an empty planet protected only by an Aegis dome actually sieges and breaks the dome', () => {
    const sim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'raider', 'atk', fleet({ EMP: 2, SNIPER: 3 })),
          createStackInput('B', 'defender', 'def', fleet({})),
        ],
        aegis: { B: { maxShield: 1000 } },
      }),
    );
    const sum = summarizeCombatSim(sim);
    const grade = resolveCombat2DGrade(sim, sum);
    expect(sim.tick).toBeGreaterThan(0);
    expect(sum.teams.B.aegisRemaining).toBe(0);
    expect(sum.winner).toBe('A');
    expect(grade.grade).toBe('DECISIVE');
    expect(grade.canLoot).toBe(true);
  });

  it('R4 (HIGH): 0v0 empty battle and 0-survivor attacker never earn DECISIVE or 30 loyalty loss', () => {
    const emptySim = runCombatSim(createCombatSim({ stacks: [] }));
    const emptyGrade = resolveCombat2DGrade(emptySim, summarizeCombatSim(emptySim));
    expect(emptyGrade.grade).toBe('REPELLED');
    expect(emptyGrade.loyaltyLoss).toBe(0);
    expect(emptyGrade.canLoot).toBe(false);

    // Exact mutual annihilation mirror: attacker has 0 standing ships -> NEVER DECISIVE!
    const mutualSim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'pA', 'sA', fleet({ SNIPER: 2 })),
          createStackInput('B', 'pB', 'sB', fleet({ SNIPER: 2 })),
        ],
      }),
    );
    const mutualSum = summarizeCombatSim(mutualSim);
    expect(mutualSum.winner).toBe('DRAW');
    const mutualGrade = resolveCombat2DGrade(mutualSim, mutualSum);
    expect(mutualGrade.grade).not.toBe('DECISIVE');
    expect(mutualGrade.canLoot).toBe(false);
  });

  it('R5 (HIGH): classifyTargetClass classifies 1:1 same-tier and lower-tier equal navy as PEER, and ownNavy=0 vs enemy as STRONG', () => {
    expect(
      classifyTargetClass({ ownTier: 3, enemyTier: 3, ownNavy: 10_000, enemyNavy: 10_000, weakNavyBand: 33 }),
    ).toBe('PEER');
    expect(
      classifyTargetClass({ ownTier: 5, enemyTier: 4, ownNavy: 10_000, enemyNavy: 10_000, weakNavyBand: 33 }),
    ).toBe('PEER');
    expect(
      classifyTargetClass({ ownTier: 3, enemyTier: 3, ownNavy: 10_000, enemyNavy: 15_000, weakNavyBand: 33 }),
    ).toBe('STRONG');
    expect(
      classifyTargetClass({ ownTier: 3, enemyTier: 4, ownNavy: 10_000, enemyNavy: 10_000, weakNavyBand: 33 }),
    ).toBe('STRONG');
    expect(
      classifyTargetClass({ ownTier: 3, enemyTier: 3, ownNavy: 0, enemyNavy: 1_000, weakNavyBand: 33 }),
    ).toBe('STRONG');
  });

  it('R6 (HIGH): REPAIR ships never bypass intact enemy Aegis dome to target defender ships directly', () => {
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SWARM: 1, REPAIR: 3 })),
        createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 3, SWARM: 2 })),
      ],
      aegis: { B: { maxShield: 3000 } },
    });
    let bypassed = 0;
    for (let t = 0; t < 400 && !sim.finished; t++) {
      stepCombatSim(sim);
      for (const p of sim.projectiles) {
        if (p.team === 'A' && p.sourceType === 'REPAIR' && sim.aegis.B.shield > 0 && !p.targetAegisTeam) {
          bypassed++;
        }
      }
    }
    expect(bypassed).toBe(0);
  });

  it('R7 (HIGH): sampleReplayAtTime guards NaN and FIRE events encode exact projectile flightTicks for visual impact sync', () => {
    const replay = recordCombatReplay({
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ EMP: 3, BOMBER: 2, SNIPER: 2 })),
        createStackInput('B', 'def', 'def', fleet({ SHIELD: 1, THORN: 2 })),
      ],
      aegis: { B: { maxShield: 1000 } },
      seed: 1337,
    });

    const nanFrame = sampleReplayAtTime(replay, Number.NaN);
    expect(Number.isFinite(nanFrame.aegisB)).toBe(true);
    expect(Number.isFinite(nanFrame.ships[0]!.x)).toBe(true);

    // Every FIRE event encodes flightTicks >= 2 in bits (ev[7] >> 1) so renderer syncs impact with EMP/Aegis break!
    const fireEvents = replay.events.filter((e) => e[1] === REPLAY_EVENT_KIND.FIRE);
    expect(fireEvents.length).toBeGreaterThan(0);
    for (const ev of fireEvents) {
      const flightTicks = ev[7] >> 1;
      expect(flightTicks).toBeGreaterThanOrEqual(2);
    }
  });

  it('R8 (MEDIUM): ground turrets THORN/HARPOON/BASTION apply documented Lv5 & Lv10 milestones cleanly', () => {
    const thornLv5 = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.THORN, 5);
    const thornLv10 = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.THORN, 10);
    expect(thornLv5.defense.stealthRadarRadius).toBeCloseTo(3.8, 2);
    expect(thornLv10.weapon.splashRadius).toBeCloseTo(1.05, 2);

    const harpoonLv5 = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.HARPOON, 5);
    const harpoonLv10 = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.HARPOON, 10);
    expect(harpoonLv5.weapon.range).toBeCloseTo(8.7, 2);
    expect(harpoonLv10.weapon.projectileSpeed).toBeCloseTo(35, 1);
    expect(SHIP_MILESTONES.HARPOON.lv5).toContain('8.7');

    const bastionLv5 = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.BASTION, 5);
    const bastionLv10 = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.BASTION, 10);
    expect(bastionLv5.defense.tauntRadius).toBeCloseTo(3.9, 2);
    expect(bastionLv10.defense.shieldArcDeg).toBe(360);
  });

  it('R9 (MEDIUM): defenceSalvage uses Math.floor (matching live combat.ts) to prevent 1-turret infinite free rebuild exploit', () => {
    const sim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'atk', 'sA', fleet({ SNIPER: 10, EMP: 3 })),
          createStackInput('B', 'def', 'sB', fleet({ BASTION: 1, THORN: 1, HARPOON: 1 })),
        ],
      }),
    );
    const sum = summarizeCombatSim(sim);
    expect(sum.teams.B.byType.BASTION.destroyed).toBe(1);
    expect(sum.teams.B.byType.THORN.destroyed).toBe(1);
    expect(sum.teams.B.byType.HARPOON.destroyed).toBe(1);
    // Math.floor(1 * 0.7) === 0 (never 100% free immortal single turret!)
    expect(sum.teams.B.defenceSalvage.BASTION).toBe(0);
    expect(sum.teams.B.defenceSalvage.THORN).toBe(0);
    expect(sum.teams.B.defenceSalvage.HARPOON).toBe(0);
  });

  it('R10 (MEDIUM): natural victory on exact maxTicks is NOT flagged as timedOut', () => {
    const base = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'a', 'sa', fleet({ SNIPER: 5 })),
          createStackInput('B', 'b', 'sb', fleet({ SWARM: 1 })),
        ],
      }),
    );
    const exact = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'a', 'sa', fleet({ SNIPER: 5 })),
          createStackInput('B', 'b', 'sb', fleet({ SWARM: 1 })),
        ],
        maxTicks: base.tick,
      }),
    );
    const sum = summarizeCombatSim(exact);
    expect(sum.winner).toBe('A');
    expect(sum.timedOut).toBe(false);
  });

  it('R11 (MEDIUM): evaluateCombat2DEscape rejects negative fuel without printing negative fuelSpent', () => {
    const res = evaluateCombat2DEscape({
      attackers: [createStackInput('A', 'r', 'a', fleet({ SNIPER: 30 }))],
      defenders: [createStackInput('B', 'd', 'b', fleet({ SHIELD: 2, SNIPER: 3 }))],
      escapeAllowed: true,
      availableFuel: -10,
      requiredFuel: -20,
    });
    expect(res.fuelSpent).toBeGreaterThanOrEqual(0);
  });
});
