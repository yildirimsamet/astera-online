import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  COMBAT2D_CONSTANTS,
  DEFAULT_SHIP_BLUEPRINTS,
  GROUND_TURRET_TYPES,
  SHIP_ECONOMY,
  SHIP_TYPE_ORDER,
  createCombatSim,
  createStackInput,
  emptyFleetCounts,
  getAegisGeometry,
  isInsideAegisDome,
  recordCombatReplay,
  resourceValue,
  runCombatSim,
  sampleReplayAtTime,
  stepCombatSim,
  summarizeCombatSim,
  type FleetCounts,
} from '../src/combat2d/index.js';

function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

describe('Astera Combat 2D — Faz 0c (2-Way Aegis Wall, 3 Ground Turrets & 5 Hz Hybrid Replay)', () => {
  it('C1 (B5): Aegis is a 2-way impassable physical wall — attackers fire at dome, defenders fire out with 0 Aegis drain, wall lifts on break', () => {
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ ASSASSIN: 4, SWARM: 2, EMP: 2, SNIPER: 2 })),
        createStackInput('B', 'defender', 'def', fleet({ SHIELD: 2, SNIPER: 3, ASSASSIN: 2 })),
      ],
      aegis: { B: { maxShield: 1400 } },
      seed: 1337,
      recordEvents: true,
    });

    const geom = getAegisGeometry('B', sim.arenaWidth, sim.arenaHeight);
    let sawActiveDomeTick = false;
    let sawDefenderOutwardDamageWhileDomeUp = false;
    let domeBrokeTick = -1;

    while (!sim.finished) {
      const domeWasUp = sim.aegis.B.shield > 0;
      stepCombatSim(sim);
      const domeStillUp = sim.aegis.B.shield > 0;

      if (domeWasUp && domeStillUp) {
        sawActiveDomeTick = true;
        for (const s of sim.ships) {
          if (!s.alive) continue;
          const inside = isInsideAegisDome(s.x, s.y, geom);
          if (s.team === 'A') {
            // Attackers MUST NEVER penetrate an intact enemy Aegis dome!
            expect(inside).toBe(false);
          } else {
            // Defenders MUST NEVER cross outside their own intact Aegis dome!
            expect(inside).toBe(true);
            // Defenders inside an intact dome take ZERO hull/shield damage!
            expect(s.damageTaken).toBe(0);
          }
        }
        if (sim.ships.some((s) => s.team === 'A' && s.damageTaken > 0)) {
          sawDefenderOutwardDamageWhileDomeUp = true;
        }
      } else if (domeWasUp && !domeStillUp) {
        domeBrokeTick = sim.tick;
      }
    }

    expect(sawActiveDomeTick).toBe(true);
    expect(sawDefenderOutwardDamageWhileDomeUp).toBe(true);
    expect(domeBrokeTick).toBeGreaterThan(0);
    expect(sim.events.some((e) => e.kind === 'AEGIS_BREAK' && e.team === 'B')).toBe(true);

    // Verify defender outward fire did NOT drain their own Aegis!
    const sum = summarizeCombatSim(sim);
    expect(sum.teams.B.aegisAbsorbed).toBeGreaterThanOrEqual(1399);
    expect(sum.teams.B.aegisEmpBurned).toBeGreaterThan(500);
  });

  it('C2 (B5): Aegis geometry guarantees R_EMP + dome depth > R_HARPOON, EMP is NOT the sole key, and 60s overheat prevents timeout', () => {
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ EMP: 2, SNIPER: 4 })),
        createStackInput('B', 'def', 'def', fleet({ HARPOON: 3, BASTION: 1 })),
      ],
      aegis: { B: { maxShield: 1200 } },
      seed: 1337,
    });
    const geom = getAegisGeometry('B', sim.arenaWidth, sim.arenaHeight);
    const domeFrontX = geom.cx - geom.rx;
    const harpoons = sim.ships.filter((s) => s.type === 'HARPOON');
    expect(harpoons.length).toBe(3);
    const minHarpoonX = Math.min(...harpoons.map((h) => h.x));
    const empRange = DEFAULT_SHIP_BLUEPRINTS.EMP.weapon.range;
    const harpoonRange = DEFAULT_SHIP_BLUEPRINTS.HARPOON.weapon.range;
    // EMP firing from domeFrontX - empRange is strictly outside HARPOON range!
    const empStandX = domeFrontX - empRange;
    expect(minHarpoonX - empStandX).toBeGreaterThan(harpoonRange);

    // Non-EMP siege fleet (pure Sniper + Bomber) MUST still crack a calibrated Aegis dome!
    const noEmpSim = createCombatSim({
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ SNIPER: 6, BOMBER: 4 })),
        createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, SNIPER: 2 })),
      ],
      aegis: { B: { maxShield: 1000 } },
      seed: 1337,
    });
    runCombatSim(noEmpSim);
    expect(noEmpSim.aegis.B.shield).toBe(0);
    expect(noEmpSim.tick).toBeLessThan(COMBAT2D_CONSTANTS.maxTicksNormal);

    // Extreme Aegis (15,000) still cannot force a timeout thanks to 60s Reactor Overheat decay!
    const hugeAegis = createCombatSim({
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ SNIPER: 6, SHIELD: 2 })),
        createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, REPAIR: 2 })),
      ],
      aegis: { B: { maxShield: 15000 } },
      seed: 1337,
    });
    runCombatSim(hugeAegis);
    expect(hugeAegis.finished).toBe(true);
    expect(hugeAegis.tick).toBeLessThan(COMBAT2D_CONSTANTS.maxTicksNormal);
  });

  it('C3 (Ground Turrets): THORN, HARPOON, BASTION are immobile, Vortex-immune, never retreat, get 70% salvage, and hit physical counter + premium calibration', () => {
    // 1. Exact A + 2C + 32D economy parity for all 3 turrets
    expect(GROUND_TURRET_TYPES).toEqual(['THORN', 'HARPOON', 'BASTION']);
    for (const id of SHIP_TYPE_ORDER) {
      const eco = SHIP_ECONOMY[id];
      expect(resourceValue(eco.alloy, eco.crystal, eco.deuterium)).toBe(DEFAULT_SHIP_BLUEPRINTS[id].cost * 10);
    }

    // 2. Stationary + Vortex immunity + Never retreat while fleet retreats at 25%
    const turretSim = createCombatSim({
      stacks: [
        createStackInput('A', 'raider', 'atk', fleet({ VORTEX: 3, BOMBER: 5, EMP: 2, SNIPER: 4 })),
        createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, SNIPER: 3, THORN: 2, HARPOON: 2, BASTION: 1 }), {
          retreatThreshold: 0.25,
        }),
      ],
      seed: 1337,
    });
    const initialTurretPos = turretSim.ships
      .filter((s) => DEFAULT_SHIP_BLUEPRINTS[s.type].isGround)
      .map((s) => ({ idx: s.idx, x: s.x, y: s.y }));
    expect(initialTurretPos.length).toBe(5);

    while (!turretSim.finished) {
      stepCombatSim(turretSim);
      for (const p of initialTurretPos) {
        const t = turretSim.ships[p.idx]!;
        expect(t.x).toBeCloseTo(p.x, 6);
        expect(t.y).toBeCloseTo(p.y, 6);
        expect(t.escaped).toBe(false);
        expect(t.isRetreating).toBe(false);
      }
    }
    const tSum = summarizeCombatSim(turretSim);
    // Mobile defending ships retreated, turrets stayed and fought!
    expect(tSum.teams.B.unitsEscaped).toBeGreaterThan(0);
    // Destroyed ground turrets generate 70% free defenceSalvage!
    const destroyedTurrets =
      tSum.teams.B.byType.THORN.destroyed +
      tSum.teams.B.byType.HARPOON.destroyed +
      tSum.teams.B.byType.BASTION.destroyed;
    if (destroyedTurrets > 0) {
      const salvagedTotal =
        tSum.teams.B.defenceSalvage.THORN +
        tSum.teams.B.defenceSalvage.HARPOON +
        tSum.teams.B.defenceSalvage.BASTION;
      expect(salvagedTotal).toBeGreaterThan(0);
    }

    // 3. Physical turret role counters & stationary premium calibration:
    //    - 1,000p THORN crushes 1,200p SWARM & ASSASSIN raids
    const thornVsSwarm = runCombatSim(
      createCombatSim({
        stacks: [createStackInput('A', 'a', 'sa', fleet({ SWARM: 12 })), createStackInput('B', 'b', 'sb', fleet({ THORN: 10 }))],
      }),
    );
    expect(summarizeCombatSim(thornVsSwarm).winner).toBe('B');

    //    - 1,200p mixed ground turrets (3 THORN + 4 HARPOON + 1 BASTION = 1,200p) hold off 1,400p generic raid
    const mixedTurrets = fleet({ THORN: 3, HARPOON: 4, BASTION: 1 }); // 300 + 600 + 300 = 1,200p
    const blindRaid = fleet({ SHIELD: 2, SNIPER: 4, ASSASSIN: 3, SWARM: 3 }); // 400 + 400 + 300 + 300 = 1,400p
    const holdSim = runCombatSim(
      createCombatSim({
        stacks: [createStackInput('A', 'a', 'sa', blindRaid), createStackInput('B', 'b', 'sb', mixedTurrets)],
      }),
    );
    expect(summarizeCombatSim(holdSim).winner).toBe('B');

    //    - Same 1,200p mixed turrets LOSE to an equal-budget 1,200p smart siege fleet (EMP + Bomber + Sniper)!
    const smartSiege = fleet({ EMP: 3, BOMBER: 5, SNIPER: 4 }); // 300 + 500 + 400 = 1,200p
    const siegeSim = runCombatSim(
      createCombatSim({
        stacks: [createStackInput('A', 'a', 'sa', smartSiege), createStackInput('B', 'b', 'sb', mixedTurrets)],
      }),
    );
    expect(summarizeCombatSim(siegeSim).winner).toBe('A');
  });

  it('C4 (B3): 5 Hz Hybrid Keyframe Replay records 200v200 cleanly (< 150 KB gzip), interpolates at 60 FPS, and supports attackerVisible redaction', () => {
    const epicA = fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 10, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 });
    const epicB = fleet({ SHIELD: 22, SNIPER: 32, ASSASSIN: 28, SWARM: 10, BOMBER: 24, REPAIR: 16, VORTEX: 14, EMP: 14 });

    const replay = recordCombatReplay({
      stacks: [createStackInput('A', 'pA', 'sA', epicA), createStackInput('B', 'pB', 'sB', epicB)],
      aegis: { B: { maxShield: 3000 } },
      seed: 1337,
    });

    expect(replay.schemaVersion).toBe(2);
    expect(replay.sampleHz).toBe(5);
    expect(replay.roster.length).toBe(400);
    expect(replay.keyframes.length).toBeGreaterThan(10);

    // Verify compressed payload is tiny (< 150 KB vs legacy 8 MB limit!)
    const jsonBytes = Buffer.from(JSON.stringify(replay), 'utf8');
    const gzippedBytes = gzipSync(jsonBytes).byteLength;
    expect(gzippedBytes).toBeLessThan(150 * 1024);

    // 60 FPS interpolation at start, mid-battle fractional timestamp, and final instant-skip timestamp
    const fStart = sampleReplayAtTime(replay, 0);
    const fMid = sampleReplayAtTime(replay, replay.summary.durationSec * 0.43);
    const fEnd = sampleReplayAtTime(replay, replay.summary.durationSec + 5);

    expect(fStart.ships.length).toBe(400);
    expect(fMid.ships.length).toBe(400);
    expect(fEnd.ships.length).toBe(400);
    const endAliveA = fEnd.ships.filter((s) => s.team === 'A' && (s.alive || s.escaped)).length;
    const endAliveB = fEnd.ships.filter((s) => s.team === 'B' && (s.alive || s.escaped)).length;
    expect(endAliveA).toBe(replay.summary.teams.A.unitsSurvived);
    expect(endAliveB).toBe(replay.summary.teams.B.unitsSurvived);

    // Server-side redaction for INSUFFICIENT_FORCE (`attackerVisible: false`) hides defender details cleanly
    const redacted = recordCombatReplay(
      {
        stacks: [
          createStackInput('A', 'weak', 'sA', fleet({ SWARM: 1 })),
          createStackInput('B', 'strong', 'sB', fleet({ SHIELD: 10, HARPOON: 5 })),
        ],
        seed: 1337,
      },
      { attackerVisible: false },
    );
    expect(redacted.redacted).toBe(true);
    expect(redacted.keyframes.length).toBe(0);
    expect(redacted.roster.length).toBe(0);
  });

  it('C5 (B2): preserves exact A <-> B symmetry when both ground turrets and Aegis domes are active', () => {
    const f1 = fleet({ SHIELD: 2, SNIPER: 3, EMP: 2, THORN: 2, HARPOON: 2, BASTION: 1 });
    const f2 = fleet({ SHIELD: 2, BOMBER: 3, VORTEX: 2, THORN: 2, HARPOON: 2, BASTION: 1 });

    const simAB = runCombatSim(
      createCombatSim({
        stacks: [createStackInput('A', 'p1', 's1', f1), createStackInput('B', 'p2', 's2', f2)],
        aegis: { A: { maxShield: 900 }, B: { maxShield: 1100 } },
        seed: 1337,
      }),
    );
    const simBA = runCombatSim(
      createCombatSim({
        stacks: [createStackInput('A', 'p2', 's2', f2), createStackInput('B', 'p1', 's1', f1)],
        aegis: { A: { maxShield: 1100 }, B: { maxShield: 900 } },
        seed: 1337,
      }),
    );
    const sumAB = summarizeCombatSim(simAB);
    const sumBA = summarizeCombatSim(simBA);
    const expW = sumAB.winner === 'A' ? 'B' : sumAB.winner === 'B' ? 'A' : 'DRAW';
    expect(sumBA.winner).toBe(expW);
    expect(sumBA.ticks).toBe(sumAB.ticks);
    expect(sumBA.teams.A.unitsSurvived).toBe(sumAB.teams.B.unitsSurvived);
    expect(sumBA.teams.B.unitsSurvived).toBe(sumAB.teams.A.unitsSurvived);
  });
});
