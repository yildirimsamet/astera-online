import { describe, expect, it } from 'vitest';
import {
  COMBAT2D_CONSTANTS,
  DEFAULT_SHIP_BLUEPRINTS,
  SHIP_ECONOMY,
  SHIP_TYPE_ORDER,
  createCombatSim,
  createStackInput,
  emptyFleetCounts,
  hashSimState,
  resolveBlueprintForLevel,
  resourceValue,
  runCombatSim,
  stepCombatSim,
  summarizeCombatSim,
  type FleetCounts,
} from '../src/combat2d/index.js';

function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

describe('Astera Combat 2D Core — Faz 0b (Determinism, Symmetry & Hardening)', () => {
  it('T1 (B1): is 100% deterministic across repeated runs and interleaved tick-by-tick 200v200 battles', () => {
    const epicA = fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 10, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 });
    const epicB = fleet({ SHIELD: 22, SNIPER: 32, ASSASSIN: 28, SWARM: 10, BOMBER: 24, REPAIR: 16, VORTEX: 14, EMP: 14 });

    const run1 = createCombatSim({
      stacks: [createStackInput('A', 'pA', 'sA', epicA), createStackInput('B', 'pB', 'sB', epicB)],
      seed: 1337,
    });
    runCombatSim(run1);
    const hash1 = hashSimState(run1);
    const tick1 = run1.tick;

    const run2 = createCombatSim({
      stacks: [createStackInput('A', 'pA', 'sA', epicA), createStackInput('B', 'pB', 'sB', epicB)],
      seed: 1337,
    });
    runCombatSim(run2);
    expect(hashSimState(run2)).toBe(hash1);
    expect(run2.tick).toBe(tick1);

    // Interleaved tick-by-tick execution of two different battles must NEVER leak SimContext state!
    const interA = createCombatSim({
      stacks: [createStackInput('A', 'pA', 'sA', epicA), createStackInput('B', 'pB', 'sB', epicB)],
      seed: 1337,
    });
    const decoy = createCombatSim({
      stacks: [
        createStackInput('A', 'dA', 'dsA', fleet({ EMP: 8, VORTEX: 8, BOMBER: 10, SWARM: 12 })),
        createStackInput('B', 'dB', 'dsB', fleet({ SHIELD: 15, REPAIR: 10, SNIPER: 10 })),
      ],
      seed: 9999,
    });
    while (!interA.finished || !decoy.finished) {
      if (!interA.finished) stepCombatSim(interA);
      if (!decoy.finished) stepCombatSim(decoy);
    }
    expect(hashSimState(interA)).toBe(hash1);
    expect(interA.tick).toBe(tick1);
  });

  it('T2 (B2): has ZERO side-order bias across 20 swapped matchups and exact mirror fleets', () => {
    const pairs: [FleetCounts, FleetCounts][] = [
      // Exact mirrors (must be symmetric!)
      [fleet({ SHIELD: 2, SNIPER: 4, REPAIR: 2 }), fleet({ SHIELD: 2, SNIPER: 4, REPAIR: 2 })],
      [fleet({ SHIELD: 2, ASSASSIN: 3, BOMBER: 2, EMP: 1 }), fleet({ SHIELD: 2, ASSASSIN: 3, BOMBER: 2, EMP: 1 })],
      [fleet({ VORTEX: 2, BOMBER: 3, SWARM: 3, REPAIR: 2 }), fleet({ VORTEX: 2, BOMBER: 3, SWARM: 3, REPAIR: 2 })],
      [fleet({ SHIELD: 1, SNIPER: 2, ASSASSIN: 2, SWARM: 2, BOMBER: 1, REPAIR: 1, VORTEX: 1, EMP: 1 }),
       fleet({ SHIELD: 1, SNIPER: 2, ASSASSIN: 2, SWARM: 2, BOMBER: 1, REPAIR: 1, VORTEX: 1, EMP: 1 })],
      // Asymmetric pairs swapped (A vs B must produce exact mirror of B vs A!)
      [fleet({ SHIELD: 3, REPAIR: 4 }), fleet({ EMP: 3, SWARM: 7 })],
      [fleet({ SNIPER: 6, REPAIR: 4 }), fleet({ ASSASSIN: 6, SHIELD: 2 })],
      [fleet({ VORTEX: 3, BOMBER: 7 }), fleet({ SHIELD: 3, SNIPER: 4 })],
      [fleet({ SHIELD: 2, SNIPER: 3, EMP: 2, VORTEX: 1 }), fleet({ SHIELD: 2, BOMBER: 3, SWARM: 3 })],
      [fleet({ ASSASSIN: 5, EMP: 2, SWARM: 3 }), fleet({ SHIELD: 2, SNIPER: 4, REPAIR: 2 })],
      [fleet({ BOMBER: 5, VORTEX: 2, SHIELD: 1, REPAIR: 1 }), fleet({ SWARM: 6, ASSASSIN: 4 })],
    ];

    for (let idx = 0; idx < pairs.length; idx++) {
      const [f1, f2] = pairs[idx]!;
      const seed = 100 + idx * 17;

      const simAB = createCombatSim({
        stacks: [createStackInput('A', 'p1', 's1', f1), createStackInput('B', 'p2', 's2', f2)],
        seed,
      });
      runCombatSim(simAB);
      const sumAB = summarizeCombatSim(simAB);

      const simBA = createCombatSim({
        stacks: [createStackInput('A', 'p2', 's2', f2), createStackInput('B', 'p1', 's1', f1)],
        seed,
      });
      runCombatSim(simBA);
      const sumBA = summarizeCombatSim(simBA);

      const expectedSwappedWinner = sumAB.winner === 'A' ? 'B' : sumAB.winner === 'B' ? 'A' : 'DRAW';
      expect(sumBA.winner).toBe(expectedSwappedWinner);
      expect(sumBA.ticks).toBe(sumAB.ticks);
      expect(sumBA.teams.A.unitsSurvived).toBe(sumAB.teams.B.unitsSurvived);
      expect(sumBA.teams.B.unitsSurvived).toBe(sumAB.teams.A.unitsSurvived);
      expect(sumBA.teams.A.valueSurvived).toBe(sumAB.teams.B.valueSurvived);
      expect(sumBA.teams.B.valueSurvived).toBe(sumAB.teams.A.valueSurvived);

      // Exact mirror fleets must end in a perfect symmetric DRAW!
      if (idx < 4) {
        expect(sumAB.winner).toBe('DRAW');
        expect(sumAB.teams.A.unitsSurvived).toBe(sumAB.teams.B.unitsSurvived);
      }
    }
  });

  it('T3 (E10): frontal Bomber mortar is blocked by a moving Kalkan front shield, while rear mortar bypasses', () => {
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 1 })),
        createStackInput('B', 'pB', 'sB', fleet({ BOMBER: 1 })),
      ],
      seed: 42,
    });
    const kalkan = sim.ships.find((s) => s.team === 'A')!;
    const bomber = sim.ships.find((s) => s.team === 'B')!;
    kalkan.x = 8;
    kalkan.y = 6.5;
    kalkan.angle = 0; // facing right (+X) toward bomber
    kalkan.vx = 1.75; // moving forward toward bomber
    kalkan.fireCooldown = 10;

    bomber.x = 13.5;
    bomber.y = 6.5;
    bomber.angle = Math.PI;
    bomber.fireCooldown = 0;

    // Step until bomber fires and mortar lands
    for (let t = 0; t < 45; t++) {
      stepCombatSim(sim);
      if (kalkan.damageTaken > 0) break;
    }
    expect(kalkan.shieldAbsorbed).toBeGreaterThan(0);
    expect(kalkan.shieldBypassed).toBe(0);

    // Now place bomber strictly BEHIND Kalkan (x=3 while Kalkan faces +X at x=8) -> must bypass front 200° shield!
    const simRear = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 1 })),
        createStackInput('B', 'pB', 'sB', fleet({ BOMBER: 1 })),
      ],
      seed: 42,
    });
    const kRear = simRear.ships.find((s) => s.team === 'A')!;
    const bRear = simRear.ships.find((s) => s.team === 'B')!;
    kRear.x = 10;
    kRear.y = 6.5;
    kRear.angle = 0; // facing right (+X) AWAY from bomber at x=5
    kRear.fireCooldown = 10;
    bRear.x = 5;
    bRear.y = 6.5;
    bRear.angle = 0;
    bRear.fireCooldown = 10;

    simRear.projectiles.push({
      id: 'rear_mortar',
      team: 'B',
      ownerId: 'pB',
      stackId: 'sB',
      sourceIdx: 1,
      sourceType: 'BOMBER',
      targetIdx: 0,
      style: 'MORTAR',
      isCrit: false,
      x: 9.9,
      y: 6.5,
      startX: 5,
      startY: 6.5,
      targetX: 10,
      targetY: 6.5,
      progress: 0.99,
      duration: 0.5,
      damage: 21,
      splashRadius: 2.0,
      splashFalloff: 0.54,
      vortexRadius: 0,
      vortexDuration: 0,
      vortexPull: 0,
      vortexSlow: 0,
      empRadius: 0,
      empShieldBurn: 0,
      empArmorBreakFrac: 0,
      empDuration: 0,
      empJamDuration: 0,
    });
    stepCombatSim(simRear);
    expect(kRear.shieldAbsorbed).toBe(0);
    expect(kRear.shieldBypassed).toBeGreaterThan(0);
  });

  it('T4 (E11): per-stack upgraded blueprints (Lv 5 Taunt 3.15 & AoE radii) are actually enforced in targeting', () => {
    const lv5KalkanBp = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS.SHIELD, 5);
    expect(lv5KalkanBp.defense.tauntRadius).toBeCloseTo(3.15, 2);

    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 1, SNIPER: 1 }), { levels: { SHIELD: 5 } }),
        createStackInput('B', 'pB', 'sB', fleet({ ASSASSIN: 1 })),
      ],
      seed: 7,
    });
    const kalkan = sim.ships.find((s) => s.type === 'SHIELD')!;
    const sniper = sim.ships.find((s) => s.type === 'SNIPER')!;
    const assassin = sim.ships.find((s) => s.type === 'ASSASSIN')!;

    // Place Assassin at distance 3.05 from Kalkan (> base 2.7, <= Lv 5 3.15) and Sniper right next to Assassin!
    kalkan.x = 8;
    kalkan.y = 6.5;
    kalkan.fireCooldown = 10;
    sniper.x = 12.2;
    sniper.y = 6.5;
    sniper.fireCooldown = 10;
    assassin.x = 11.05; // dist to Kalkan = 3.05 (<= 3.15 + 0.31), dist to Sniper = 1.15
    assassin.y = 6.5;
    assassin.stealthed = false;
    assassin.flankCommitted = true;

    stepCombatSim(sim);
    // Lv 5 Kalkan's 3.15 Taunt MUST pull Assassin onto Kalkan, NOT Sniper!
    expect(assassin.targetIdx).toBe(kalkan.idx);
  });

  it('T5 (O(N) Stealth, In-Flight Projectile & Repair Anti-Stalemate)', () => {
    // 1. All-stealth battle resolves without stalling
    const stealthSim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ ASSASSIN: 5 })),
        createStackInput('B', 'pB', 'sB', fleet({ ASSASSIN: 5 })),
      ],
      seed: 13,
    });
    runCombatSim(stealthSim);
    expect(stealthSim.tick).toBeLessThan(COMBAT2D_CONSTANTS.maxTicksNormal);

    // 2. Repair capacitor prevents infinite stalemate
    const repSim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 2, REPAIR: 4 })),
        createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 2, REPAIR: 3, SNIPER: 1 })),
      ],
      seed: 21,
    });
    runCombatSim(repSim);
    expect(repSim.tick).toBeLessThan(COMBAT2D_CONSTANTS.maxTicksNormal);
    expect(summarizeCombatSim(repSim).winner).toBe('B');

    // 3. Battle never ends while a projectile is still in flight
    const flightSim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SNIPER: 1 })),
        createStackInput('B', 'pB', 'sB', fleet({ SNIPER: 1 })),
      ],
      seed: 5,
    });
    const a = flightSim.ships[0]!;
    const b = flightSim.ships[1]!;
    a.hp = 10;
    b.hp = 10;
    a.x = 8;
    b.x = 14;
    a.fireCooldown = 10;
    b.fireCooldown = 10;
    flightSim.projectiles.push(
      {
        id: 'fast_kill',
        team: 'A',
        ownerId: 'pA',
        stackId: 'sA',
        sourceIdx: 0,
        sourceType: 'SNIPER',
        targetIdx: 1,
        style: 'RAIL',
        isCrit: false,
        x: 13.8,
        y: 6.5,
        startX: 8,
        startY: 6.5,
        targetX: 14,
        targetY: 6.5,
        progress: 0.98,
        duration: 0.2,
        damage: 46,
        splashRadius: 0,
        splashFalloff: 1,
        vortexRadius: 0,
        vortexDuration: 0,
        vortexPull: 0,
        vortexSlow: 0,
        empRadius: 0,
        empShieldBurn: 0,
        empArmorBreakFrac: 0,
        empDuration: 0,
        empJamDuration: 0,
      },
      {
        id: 'slow_revenge',
        team: 'B',
        ownerId: 'pB',
        stackId: 'sB',
        sourceIdx: 1,
        sourceType: 'SNIPER',
        targetIdx: 0,
        style: 'RAIL',
        isCrit: false,
        x: 11,
        y: 6.5,
        startX: 14,
        startY: 6.5,
        targetX: 8,
        targetY: 6.5,
        progress: 0.5,
        duration: 0.4,
        damage: 46,
        splashRadius: 0,
        splashFalloff: 1,
        vortexRadius: 0,
        vortexDuration: 0,
        vortexPull: 0,
        vortexSlow: 0,
        empRadius: 0,
        empShieldBurn: 0,
        empArmorBreakFrac: 0,
        empDuration: 0,
        empJamDuration: 0,
      },
    );
    stepCombatSim(flightSim);
    expect(b.alive).toBe(false);
    expect(flightSim.finished).toBe(false); // slow_revenge still in flight!
    runCombatSim(flightSim);
    expect(a.alive).toBe(false);
    expect(summarizeCombatSim(flightSim).winner).toBe('DRAW');
  });

  it('T6 (E9): 60s reactor overheat endgame decay prevents heavy Kalkan+Tamir timeout stalemates', () => {
    const heavyMirror = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 15, REPAIR: 15 })),
        createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 15, REPAIR: 15 })),
      ],
      seed: 1337,
    });
    runCombatSim(heavyMirror);
    expect(heavyMirror.tick).toBeLessThan(COMBAT2D_CONSTANTS.maxTicksNormal);
    expect(heavyMirror.finished).toBe(true);
  });

  it('T7 (Core 8-Ship Physical Counters, 1+1=3 Synergies & C2 Outnumbered Counter Benchmark)', () => {
    const checkWin = (a: FleetCounts, b: FleetCounts, expected: 'A' | 'B') => {
      const sim = createCombatSim({
        stacks: [createStackInput('A', 'pA', 'sA', a), createStackInput('B', 'pB', 'sB', b)],
        seed: 1337,
      });
      runCombatSim(sim);
      expect(summarizeCombatSim(sim).winner).toBe(expected);
    };

    // Equal 1,000p physical counters & 1+1=3 synergies
    checkWin(fleet({ SNIPER: 10 }), fleet({ SHIELD: 5 }), 'A');
    checkWin(fleet({ ASSASSIN: 10 }), fleet({ SNIPER: 10 }), 'A');
    checkWin(fleet({ BOMBER: 10 }), fleet({ SWARM: 10 }), 'A');
    checkWin(fleet({ EMP: 2, SWARM: 8 }), fleet({ SHIELD: 5 }), 'A');
    checkWin(fleet({ SHIELD: 1, ASSASSIN: 6, EMP: 2 }), fleet({ SHIELD: 5 }), 'A');
    checkWin(fleet({ VORTEX: 3, BOMBER: 7 }), fleet({ SHIELD: 3, REPAIR: 4 }), 'A');

    // Solo force-multipliers lose decisively
    checkWin(fleet({ EMP: 10 }), fleet({ SHIELD: 5 }), 'B');
    checkWin(fleet({ VORTEX: 10 }), fleet({ SNIPER: 10 }), 'B');

    // C2 outnumbered counter benchmarks: 1,000p smart counter beats 1,200p-1,400p blind mono-fleet!
    checkWin(fleet({ BOMBER: 10 }), fleet({ SWARM: 14 }), 'A'); // 1,000p vs 1,400p!
    checkWin(fleet({ EMP: 3, SNIPER: 7 }), fleet({ SHIELD: 6 }), 'A'); // 1,000p vs 1,200p!

    // Monotonicity check: adding reinforcements improves/preserves side outcome
    const base = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 2, SNIPER: 4, REPAIR: 2 })),
        createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 2, SNIPER: 4, REPAIR: 2 })),
      ],
      seed: 1337,
    });
    runCombatSim(base);
    const boosted = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 2, SNIPER: 5, REPAIR: 2 })),
        createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 2, SNIPER: 4, REPAIR: 2 })),
      ],
      seed: 1337,
    });
    runCombatSim(boosted);
    expect(summarizeCombatSim(base).winner).toBe('DRAW');
    expect(summarizeCombatSim(boosted).winner).toBe('A');
  });

  it('T8 (Scale, Unified Value A+2C+32D, Multi-Owner Stacks & Pure Event Stream)', () => {
    // Unified Astera economy parity: A + 2C + 32D === cost * 10
    for (const id of SHIP_TYPE_ORDER) {
      const eco = SHIP_ECONOMY[id];
      expect(resourceValue(eco.alloy, eco.crystal, eco.deuterium)).toBe(DEFAULT_SHIP_BLUEPRINTS[id].cost * 10);
    }

    // Multi-owner clan support battle tracks per-owner survival & retreat independently
    const multiSim = createCombatSim({
      stacks: [
        createStackInput('A', 'raider1', 'atk1', fleet({ SNIPER: 8, EMP: 4 })),
        createStackInput('B', 'host', 'defHost', fleet({ SHIELD: 2, SNIPER: 2 }), { retreatThreshold: 1 }),
        createStackInput('B', 'ally', 'defAlly', fleet({ SHIELD: 2, REPAIR: 2 }), { retreatThreshold: 0.25 }),
      ],
      seed: 77,
      recordEvents: true,
    });
    runCombatSim(multiSim);
    const multiSum = summarizeCombatSim(multiSim);
    expect(multiSum.byStack.defHost).toBeDefined();
    expect(multiSum.byStack.defAlly).toBeDefined();
    expect(multiSum.byStack.defAlly!.retreatTriggeredSec).not.toBeNull();
    expect(multiSum.byStack.defHost!.retreatTriggeredSec).toBeNull();
    expect(multiSim.events.some((e) => e.kind === 'FIRE')).toBe(true);
    expect(multiSim.events.some((e) => e.kind === 'DEATH')).toBe(true);

    // 200 vs 200 (400 individual ships) completes cleanly and quickly
    const epicA = fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 10, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 });
    const epicB = fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 10, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 });
    const t0 = performance.now();
    const epicSim = createCombatSim({
      stacks: [createStackInput('A', 'pA', 'sA', epicA), createStackInput('B', 'pB', 'sB', epicB)],
      seed: 1337,
    });
    runCombatSim(epicSim);
    const elapsedMs = performance.now() - t0;
    expect(epicSim.ships.length).toBe(400);
    expect(epicSim.finished).toBe(true);
    expect(summarizeCombatSim(epicSim).winner).toBe('DRAW'); // Exact 200v200 mirror = perfect DRAW!
    expect(elapsedMs).toBeLessThan(2500);
  });
});
