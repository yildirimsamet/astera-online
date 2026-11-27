import { describe, expect, it } from 'vitest';
import {
  RETREAT_RECOVERY_MS,
  createStackInput,
  emptyFleetCounts,
  isFleetRecovering,
  fleetEntityCount,
  type FleetCounts,
  stackOutcomes,
  createCombatSim,
} from '../src/combat2d/index.js';
import {
  classifyTargetClass,
  computeBountyAccrual,
  computeBountyPayout,
  computeCombat2DLoot,
  resourceValue,
  targetClassLootMultiplier,
} from '../src/index.js';

function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

describe('Astera Combat 2D — Faz 0d / Sürüm 1 Core Rules (O5 Loot, O6 Bounty, DamageLots, Scale)', () => {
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
    expect(resourceValue(accrual.netLoot) + accrual.lootDeductedValue).toBe(14_000);
    expect(resourceValue(accrual.netWreck) + accrual.wreckDeductedValue).toBe(3_000);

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

  it('S1-4 (HpDamageLots): preserves wounds, never resurrects dead Swarm drones, and excludes ground turrets', () => {
    // Who may fight is the live rule (`partitionCombatFleet`, shipMaintenance.ts); the engine has no copy.
    // Extract damage lots after battle: wounded survivors get damageBp > 0, ground turrets NEVER listed!
    const sim = createCombatSim({
      stacks: [
        createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 2, SWARM: 10, THORN: 2 })),
        createStackInput('B', 'pB', 'sB', fleet({ SNIPER: 1 })),
      ],
    });
    // Manually wound 1 Kalkan to 50% HP, kill 2 of 10 Swarm drones and wound a third, wound 1 THORN
    sim.ships.find((s) => s.team === 'A' && s.type === 'SHIELD')!.hp = 160;
    const swarmA = sim.ships.filter((s) => s.team === 'A' && s.type === 'SWARM');
    swarmA[0]!.alive = false;
    swarmA[0]!.hp = 0;
    swarmA[1]!.alive = false;
    swarmA[1]!.hp = 0;
    swarmA[2]!.hp = swarmA[2]!.maxHp / 2;
    sim.ships.find((s) => s.team === 'A' && s.type === 'THORN')!.hp = 50;

    const extracted = stackOutcomes(sim).find((o) => o.stackId === 'sA')!;
    expect(extracted.survivors.SHIELD).toBe(2);
    expect(extracted.survivors.SWARM).toBe(8);
    expect(extracted.losses.SWARM).toBe(2); // a drone is a ship: the 2 dead are lost, not folded into a pack
    expect(extracted.survivorDamage.some((l) => l.hull === 'THORN')).toBe(false); // ground never listed!
    const shieldLot = extracted.survivorDamage.find((l) => l.hull === 'SHIELD');
    expect(shieldLot?.damageBp).toBe(5000);
    const swarmLots = extracted.survivorDamage.filter((l) => l.hull === 'SWARM');
    expect(swarmLots).toEqual([{ hull: 'SWARM', count: 1, damageBp: 5000, remainderBp: 0 }]); // only the wounded drone
  });

  it('S1-5 (Scale cap & 60m Recovery): counts drones for the CPU cap and keeps the 60-minute recovery window (ESCAPE is Sürüm 2)', () => {
    // 1. Bodies are counted with Swarm drones (the Hangar's own room does the capping, step 2.1 K4).
    expect(fleetEntityCount(fleet({ SHIELD: 20, SNIPER: 30, SWARM: 50 }))).toBe(100);
    expect(fleetEntityCount(fleet({ SWARM: 1000, THORN: 4 }))).toBe(1000);

    // 3. 60-minute retreat recovery window (C5)
    const t0 = 1_700_000_000_000;
    const until = t0 + RETREAT_RECOVERY_MS;
    expect(RETREAT_RECOVERY_MS).toBe(60 * 60 * 1000);
    expect(isFleetRecovering(until, t0 + 59 * 60 * 1000)).toBe(true);
    expect(isFleetRecovering(until, t0 + 60 * 60 * 1000)).toBe(false);
  });
});
