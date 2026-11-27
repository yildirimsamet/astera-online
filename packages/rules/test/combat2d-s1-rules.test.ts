import { describe, expect, it } from 'vitest';
import {
  COMBAT2D_SCALE_CAPS,
  RETREAT_RECOVERY_MS,
  classifyTargetClass,
  computeBountyAccrual,
  computeBountyPayout,
  computeCombat2DLoot,
  createCombatSim,
  createStackInput,
  emptyFleetCounts,
  evaluateCombat2DEscape,
  extractCombat2DDamageLots,
  hangarEntityCapacity,
  isFleetRecovering,
  partitionEligibleCombat2DFleet,
  resolveCombat2DGrade,
  resourceValue,
  runCombatSim,
  summarizeCombatSim,
  targetClassLootMultiplier,
  validateFleetCapacity,
  type FleetCounts,
} from '../src/combat2d/index.js';

function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

describe('Astera Combat 2D — Faz 0d / Sürüm 1 Core Rules (Grade, O5 Loot, O6 Bounty, Escape, DamageLots, Scale)', () => {
  it('S1-1 (Grade & Loyalty): enforces DECISIVE/PARTIAL/REPELLED, Aegis DECISIVE guard, retreated-counts-as-line-loss, and attacker retreat = 0 loot', () => {
    // 1. Clean wipe with 0 Aegis -> DECISIVE (-30 loyalty, canLoot = true)
    const wipeSim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'atk', 'sA', fleet({ SNIPER: 10 })),
          createStackInput('B', 'def', 'sB', fleet({ SHIELD: 5 })),
        ],
      }),
    );
    const wipeGrade = resolveCombat2DGrade(wipeSim, summarizeCombatSim(wipeSim));
    expect(wipeGrade.grade).toBe('DECISIVE');
    expect(wipeGrade.loyaltyLoss).toBe(30);
    expect(wipeGrade.canLoot).toBe(true);

    // 2. Defending fleet retreats at 25% with no turrets/Aegis -> line cleared -> DECISIVE (fleet saved, depot exposed!)
    const retreatSim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'atk', 'sA', fleet({ SNIPER: 8, EMP: 2, SHIELD: 2 })),
          createStackInput('B', 'def', 'sB', fleet({ SHIELD: 2, SNIPER: 3, REPAIR: 1 }), { retreatThreshold: 0.25 }),
        ],
      }),
    );
    const retSum = summarizeCombatSim(retreatSim);
    const retGrade = resolveCombat2DGrade(retreatSim, retSum);
    expect(retSum.teams.B.unitsEscaped).toBeGreaterThan(0);
    expect(retGrade.grade).toBe('DECISIVE');
    expect(retGrade.canLoot).toBe(true);

    // 3. Aegis > 0 remaining -> NEVER DECISIVE (C13!)
    const aegisHoldSim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'atk', 'sA', fleet({ SWARM: 4 })),
          createStackInput('B', 'def', 'sB', fleet({ SHIELD: 2, THORN: 3 })),
        ],
        aegis: { B: { maxShield: 3000 } },
      }),
    );
    const aegisGrade = resolveCombat2DGrade(aegisHoldSim, summarizeCombatSim(aegisHoldSim));
    expect(aegisGrade.grade).toBe('REPELLED');
    expect(aegisGrade.loyaltyLoss).toBe(0);
    expect(aegisGrade.canLoot).toBe(false);

    // 4. Attacker retreats early -> canLoot MUST be false even if defender lost >= 42% (C7!)
    const atkRetreatSim = runCombatSim(
      createCombatSim({
        stacks: [
          createStackInput('A', 'atk', 'sA', fleet({ SHIELD: 2, SNIPER: 4 }), { retreatThreshold: 0.25 }),
          createStackInput('B', 'def', 'sB', fleet({ SHIELD: 2, SNIPER: 4 }), { retreatThreshold: 1 }),
        ],
      }),
    );
    const atkRetGrade = resolveCombat2DGrade(atkRetreatSim, summarizeCombatSim(atkRetreatSim));
    expect(atkRetGrade.canLoot).toBe(false);
  });

  it('S1-2 (V5 O5 Target-Class Loot): enforces exact 0.25 / 0.60 / 1.00 / 1.25 loot table across tiers and keeps NPCs classless', () => {
    expect(targetClassLootMultiplier('WEAK')).toBe(0.25);
    expect(targetClassLootMultiplier('EASY')).toBe(0.6);
    expect(targetClassLootMultiplier('PEER')).toBe(1.0);
    expect(targetClassLootMultiplier('STRONG')).toBe(1.25);
    expect(targetClassLootMultiplier('NPC')).toBe(1.0);

    // Honor table 33 classification parity
    expect(
      classifyTargetClass({ ownTier: 6, enemyTier: 5, ownNavy: 100_000, enemyNavy: 20_000, weakNavyBand: 33 }),
    ).toBe('WEAK');
    expect(
      classifyTargetClass({ ownTier: 6, enemyTier: 6, ownNavy: 100_000, enemyNavy: 40_000, weakNavyBand: 33 }),
    ).toBe('EASY');
    expect(
      classifyTargetClass({ ownTier: 6, enemyTier: 6, ownNavy: 100_000, enemyNavy: 70_000, weakNavyBand: 33 }),
    ).toBe('PEER');
    expect(
      classifyTargetClass({ ownTier: 6, enemyTier: 7, ownNavy: 100_000, enemyNavy: 120_000, weakNavyBand: 33 }),
    ).toBe('STRONG');
    expect(classifyTargetClass({ ownTier: 6, enemyTier: 1, ownNavy: 100_000, enemyNavy: 1_000, isNpc: true })).toBe(
      'NPC',
    );

    // Exact T6+ (60% base) loot shares on 100,000 exposed alloy: WEAK=15k, EASY=36k, PEER=60k, STRONG=75k
    const stock = { alloy: 100_000, crystal: 0, deuterium: 0 };
    const zero = { alloy: 0, crystal: 0, deuterium: 0 };
    expect(computeCombat2DLoot({ stock, buffer: zero, vaultFloor: zero, grade: 'DECISIVE', cargo: 200_000, defenderTier: 6, targetClass: 'WEAK' }).alloy).toBe(15_000);
    expect(computeCombat2DLoot({ stock, buffer: zero, vaultFloor: zero, grade: 'DECISIVE', cargo: 200_000, defenderTier: 6, targetClass: 'EASY' }).alloy).toBe(36_000);
    expect(computeCombat2DLoot({ stock, buffer: zero, vaultFloor: zero, grade: 'DECISIVE', cargo: 200_000, defenderTier: 6, targetClass: 'PEER' }).alloy).toBe(60_000);
    expect(computeCombat2DLoot({ stock, buffer: zero, vaultFloor: zero, grade: 'DECISIVE', cargo: 200_000, defenderTier: 6, targetClass: 'STRONG' }).alloy).toBe(75_000);

    // T1-3 (25% base): WEAK = 6.25% (6,250), STRONG = 31.25% (31,250)
    expect(computeCombat2DLoot({ stock, buffer: zero, vaultFloor: zero, grade: 'DECISIVE', cargo: 200_000, defenderTier: 2, targetClass: 'WEAK' }).alloy).toBe(6_250);
    expect(computeCombat2DLoot({ stock, buffer: zero, vaultFloor: zero, grade: 'DECISIVE', cargo: 200_000, defenderTier: 2, targetClass: 'STRONG' }).alloy).toBe(31_250);
  });

  it('S1-3 (V5 O6 Bully Bounty): accrues 15% strictly from loot+wreck with zero resource printing (PE-09) and splits payout on PEER/STRONG fights', () => {
    // 1. Accrual on WEAK victory: deducts strictly from loot & wreck (conserves total resources!)
    const loot = { alloy: 10_000, crystal: 2_000, deuterium: 0 }; // value = 14,000
    const wreck = { alloy: 2_000, crystal: 500, deuterium: 0 }; // value = 3,000
    const accrual = computeBountyAccrual({
      targetClass: 'WEAK',
      grade: 'DECISIVE',
      defenderPermanentLostValue: 40_000, // 15% = 6,000 > wreck (3,000), so capped strictly at wreck!
      loot,
      wreck,
      related: false,
    });
    expect(accrual.lootDeductedValue).toBe(2_100); // 15% of 14,000
    expect(accrual.wreckDeductedValue).toBe(3_000); // capped at available wreck (no printing!)
    expect(accrual.bountyAddedValue).toBe(5_100);
    // Strict conservation: netLoot + lootDeducted === original loot, netWreck + wreckDeducted === original wreck
    expect(resourceValue(accrual.netLoot.alloy, accrual.netLoot.crystal, accrual.netLoot.deuterium) + accrual.lootDeductedValue).toBe(14_000);
    expect(resourceValue(accrual.netWreck.alloy, accrual.netWreck.crystal, accrual.netWreck.deuterium) + accrual.wreckDeductedValue).toBe(3_000);

    // PEER or related fights accrue ZERO bounty
    expect(
      computeBountyAccrual({ targetClass: 'PEER', grade: 'DECISIVE', defenderPermanentLostValue: 40_000, loot, wreck, related: false }).bountyAddedValue,
    ).toBe(0);
    expect(
      computeBountyAccrual({ targetClass: 'WEAK', grade: 'DECISIVE', defenderPermanentLostValue: 40_000, loot, wreck, related: true }).bountyAddedValue,
    ).toBe(0);

    // 2. Payout on PEER/STRONG fight with joint-attack split
    const payout = computeBountyPayout({
      targetClass: 'PEER',
      poolValue: 10_000,
      holderInitialMobileValue: 20_000,
      holderLostMobileValue: 16_000, // 80% destroyed -> max 50% share = 5,000!
      holderRetreated: false,
      related: false,
      contributors: [
        { playerId: 'hunter1', damageDealt: 300 },
        { playerId: 'hunter2', damageDealt: 100 },
      ],
    });
    expect(payout.totalPaidValue).toBe(5_000);
    expect(payout.remainingPoolValue).toBe(5_000);
    expect(payout.shares.hunter1).toBe(3_750);
    expect(payout.shares.hunter2).toBe(1_250);

    // WEAK/EASY or <15% damage without retreat pays 0
    expect(
      computeBountyPayout({
        targetClass: 'EASY',
        poolValue: 10_000,
        holderInitialMobileValue: 20_000,
        holderLostMobileValue: 10_000,
        holderRetreated: true,
        related: false,
        contributors: [{ playerId: 'h1', damageDealt: 100 }],
      }).totalPaidValue,
    ).toBe(0);
  });

  it('S1-4 (HpDamageLots): excludes <=5% HP ships from combat, preserves wounds, never resurrects dead Swarm drones, and excludes ground turrets', () => {
    const counts = fleet({ SHIELD: 3, SNIPER: 2, THORN: 2 });
    const part = partitionEligibleCombat2DFleet(counts, [
      { type: 'SHIELD', count: 1, damageBp: 9600 }, // 4% HP -> EXCLUDED!
      { type: 'SHIELD', count: 1, damageBp: 4000 }, // 60% HP -> ELIGIBLE!
    ]);
    expect(part.eligible.SHIELD).toBe(2);
    expect(part.excluded.SHIELD).toBe(1);
    expect(part.eligible.THORN).toBe(2);
    expect(part.initialHpFraction.SHIELD).toBeCloseTo(0.8, 3); // avg of 1.0 and 0.6!

    // Extract damage lots after battle: wounded survivors get damageBp > 0, ground turrets NEVER listed!
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 2, SWARM: 2, THORN: 2 })),
        createStackInput('B', 'pB', 'sB', fleet({ SNIPER: 1 })),
      ],
    });
    // Manually wound 1 Kalkan to 50% HP, kill 2 of 10 Swarm drones (8 left = 1 full + 3/5 partial), wound 1 THORN
    sim.ships.find((s) => s.team === 'A' && s.type === 'SHIELD')!.hp = 160;
    const swarmA = sim.ships.filter((s) => s.team === 'A' && s.type === 'SWARM');
    swarmA[0]!.alive = false;
    swarmA[0]!.hp = 0;
    swarmA[1]!.alive = false;
    swarmA[1]!.hp = 0;
    sim.ships.find((s) => s.team === 'A' && s.type === 'THORN')!.hp = 50;

    const extracted = extractCombat2DDamageLots(sim, 'sA');
    expect(extracted.survivingCounts.SHIELD).toBe(2);
    expect(extracted.survivingCounts.SWARM).toBe(2); // 1 healthy pkg + 1 damaged (3/5 drones -> 4000 bp)
    expect(extracted.lots.some((l) => l.type === 'THORN')).toBe(false); // ground never listed!
    const shieldLot = extracted.lots.find((l) => l.type === 'SHIELD');
    expect(shieldLot?.damageBp).toBe(5000);
    const swarmLot = extracted.lots.find((l) => l.type === 'SWARM');
    expect(swarmLot?.damageBp).toBe(4000); // exact 2/5 missing drones = 40% damageBp (no free resurrection!)
  });

  it('S1-5 (Scale 200-500 Cap, ESCAPE 3× & 60m Recovery): enforces entity/drone cap, economic 3× ESCAPE with dry-run, and 60-minute recovery window', () => {
    // 1. Hangar progression lands top players cleanly in 200-500 entities (counting Swarm drones!)
    expect(hangarEntityCapacity(1)).toBeGreaterThanOrEqual(30);
    expect(hangarEntityCapacity(10)).toBeGreaterThanOrEqual(200);
    expect(hangarEntityCapacity(20)).toBeLessThanOrEqual(COMBAT2D_SCALE_CAPS.maxMobileEntitiesPerPlanet);

    const okCheck = validateFleetCapacity(fleet({ SHIELD: 20, SNIPER: 30, SWARM: 10 }), 5); // 20 + 30 + 50 = 100 entities
    expect(okCheck.usedEntities).toBe(100);
    expect(okCheck.ok).toBe(true);

    // 200 Swarm packages = 1,000 physical drones -> REJECTED by hard 500-entity cap (prevents CPU bomb B4!)
    const bombCheck = validateFleetCapacity(fleet({ SWARM: 200 }), 20);
    expect(bombCheck.usedEntities).toBe(1000);
    expect(bombCheck.ok).toBe(false);

    // 2. ESCAPE (3× economic ratio + DECISIVE dry-run + fuel check)
    const escYes = evaluateCombat2DEscape({
      attackers: [createStackInput('A', 'raider', 'atk', fleet({ SNIPER: 25, EMP: 10 }))], // 35,000 value
      defenders: [createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, SNIPER: 3, THORN: 1 }))], // 8,000 value (>3×!)
      escapeAllowed: true,
      availableFuel: 500,
      requiredFuel: 120,
      seed: 1337,
    });
    expect(escYes.escaped).toBe(true);
    expect(escYes.fuelSpent).toBe(120);
    expect(escYes.escapedMobileFleet.SHIELD).toBe(2);
    expect(escYes.escapedMobileFleet.SNIPER).toBe(3);
    expect(escYes.escapedMobileFleet.THORN).toBe(0); // ground turrets NEVER escape!

    // Insufficient fuel -> cannot escape!
    const escNoFuel = evaluateCombat2DEscape({
      attackers: [createStackInput('A', 'raider', 'atk', fleet({ SNIPER: 25, EMP: 10 }))],
      defenders: [createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, SNIPER: 3 }))],
      escapeAllowed: true,
      availableFuel: 50,
      requiredFuel: 120,
      seed: 1337,
    });
    expect(escNoFuel.escaped).toBe(false);
    expect(escNoFuel.reason).toBe('NO_FUEL');

    // < 3× ratio -> stands and fights!
    const escTooClose = evaluateCombat2DEscape({
      attackers: [createStackInput('A', 'raider', 'atk', fleet({ SNIPER: 10 }))],
      defenders: [createStackInput('B', 'def', 'def', fleet({ SHIELD: 3, SNIPER: 2 }))],
      escapeAllowed: true,
      availableFuel: 500,
      requiredFuel: 50,
      seed: 1337,
    });
    expect(escTooClose.escaped).toBe(false);
    expect(escTooClose.reason).toBe('UNDER_RATIO');

    // 3. 60-minute retreat recovery window (C5)
    const t0 = 1_700_000_000_000;
    const until = t0 + RETREAT_RECOVERY_MS;
    expect(RETREAT_RECOVERY_MS).toBe(60 * 60 * 1000);
    expect(isFleetRecovering(until, t0 + 59 * 60 * 1000)).toBe(true);
    expect(isFleetRecovering(until, t0 + 60 * 60 * 1000)).toBe(false);
  });
});
