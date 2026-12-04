import { describe, expect, it } from 'vitest';
import {
  SHIPS, TECHS, TECH_EFFECT, applyCommand, applyWideHold, buildSeconds, collectorPerHour,
  earlyWarningMinutes, hasTech, landFleet, levelsOf, lootTable, probeReport, probeSpeedMult,
  raidFuelCost, raidSpeedMult, researchStep, settleDoc, shipMaxHp, siegeBoosts, speedUpGems,
  starterBase, stockOf, storageCapacity, trainSeconds, type BaseBuilding, type BaseDoc, type TechId,
} from '../src/base2d/index.js';

const T0 = 1_000_000_000_000;
const H = 3_600_000;

function base(extra: BaseBuilding[] = [], techs?: readonly TechId[], km = 6): BaseDoc {
  const start = starterBase(T0);
  return {
    ...start,
    ...(techs ? { techs } : {}),
    econ: {
      ...start.econ,
      buildings: [
        ...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)),
        { id: 'lab', type: 'RESEARCH_LAB', level: 6 },
        { id: 'sy', type: 'SHIPYARD', level: 3 },
        { id: 'fh', type: 'FLEET_HANGAR', level: 3 },
        { id: 'ry', type: 'REPAIR_YARD', level: 1 },
        ...extra,
      ],
      resources: { ALLOY: 5_000_000, CRYSTAL: 5_000_000, DEUTERIUM: 50_000 },
      gems: 5_000,
    },
  };
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (r.ok) return r as Extract<T, { ok: true }>;
  throw new Error(JSON.stringify(r));
}

describe('base2d specialisation tech catalog & research', () => {
  it('defines 16 techs across 4 branches with step prices, times, lab requirements and resources', () => {
    expect(TECHS).toHaveLength(16);
    const byStep = { 1: [20_000, 2 * 3600, 1], 2: [100_000, 8 * 3600, 2], 3: [350_000, 20 * 3600, 4], 4: [1_200_000, 48 * 3600, 6] } as const;
    for (const t of TECHS) {
      expect([t.cost, t.seconds, t.lab]).toEqual(byStep[t.step]);
      expect(t.resource).toBe(t.branch === 'PRODUCER' || t.branch === 'DEFENDER' ? 'ALLOY' : 'CRYSTAL');
      expect(t.requires === null).toBe(t.step === 1);
    }
  });

  it('starts tech research, enforces every refusal, and shares the single lab slot with ship research', () => {
    const noLab = starterBase(T0);
    expect(applyCommand(noLab, { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0)).toEqual({ ok: false, code: 'NO_LAB' });

    const poor = { ...base(), econ: { ...base().econ, resources: { ALLOY: 100, CRYSTAL: 100, DEUTERIUM: 0 } } };
    expect(applyCommand(poor, { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });

    expect(applyCommand(base(), { kind: 'RESEARCH_TECH', tech: 'DEEP_VAULTS' }, T0)).toEqual({ ok: false, code: 'STEP_LOCKED' });

    const lowLab = base([], ['RICH_HEARTHS']);
    lowLab.econ.buildings = lowLab.econ.buildings.map((b) => (b.type === 'RESEARCH_LAB' ? { ...b, level: 1 } : b));
    expect(applyCommand(lowLab, { kind: 'RESEARCH_TECH', tech: 'DEEP_VAULTS' }, T0))
      .toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 2 } });

    expect(applyCommand(base([], ['RICH_HEARTHS']), { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0))
      .toEqual({ ok: false, code: 'DONE' });

    const started = ok(applyCommand(base(), { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0));
    expect(started.doc.econ.resources.ALLOY).toBe(5_000_000 - 20_000);
    expect(started.doc.researching).toEqual({ tech: 'RICH_HEARTHS', endsAt: T0 + 2 * H });
    expect(applyCommand(started.doc, { kind: 'RESEARCH_TECH', tech: 'TUNED_ENGINES' }, T0)).toEqual({ ok: false, code: 'BUSY' });
    expect(applyCommand(started.doc, { kind: 'RESEARCH', ship: 'SWARM' }, T0)).toEqual({ ok: false, code: 'BUSY' });

    const finished = settleDoc(started.doc, T0 + 2 * H);
    expect(finished.researching).toBeNull();
    expect(hasTech(finished, 'RICH_HEARTHS')).toBe(true);
  });

  it('old docs without techs stay valid and behave as before', () => {
    const oldDoc = starterBase(T0);
    expect(oldDoc.techs).toBeUndefined();
    expect(hasTech(oldDoc, 'RICH_HEARTHS')).toBe(false);
    expect(siegeBoosts(oldDoc)).toBeUndefined();
    const settled = settleDoc(oldDoc, T0 + H);
    expect(stockOf(settled.econ.buildings.find((b) => b.id === 'ref1')!)).toBe(levelsOf('ALLOY_REFINERY')[0]!.perHour);
  });

  it('splits collector production at endsAt when RICH_HEARTHS finishes mid-settle', () => {
    const started = ok(applyCommand(base(), { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0));
    // 2 hours at old rate (200/h) + 2 hours at new rate (220/h) = 400 + 440 = 840 (under collectorMax 1000)
    const after = settleDoc(started.doc, T0 + 4 * H);
    const ref = after.econ.buildings.find((b) => b.id === 'ref1')!;
    expect(stockOf(ref)).toBe(840);
    expect(hasTech(after, 'RICH_HEARTHS')).toBe(true);
  });
});

describe('each tech effect', () => {
  it('RICH_HEARTHS: collectors produce +10 % per hour', () => {
    expect(collectorPerHour('ALLOY_REFINERY', 1)).toBe(200);
    expect(collectorPerHour('ALLOY_REFINERY', 1, ['RICH_HEARTHS'])).toBe(220);
    const after = settleDoc(base([], ['RICH_HEARTHS']), T0 + H);
    expect(stockOf(after.econ.buildings.find((b) => b.id === 'ref1')!)).toBe(220);
  });

  it('DEEP_VAULTS: storage capacity +15 % across all storages and Command Center', () => {
    const plain = settleDoc(base([{ id: 's1', type: 'ALLOY_STORAGE', level: 2 }]), T0);
    const boosted = settleDoc(base([{ id: 's1', type: 'ALLOY_STORAGE', level: 2 }], ['DEEP_VAULTS']), T0);
    expect(storageCapacity(boosted.econ).ALLOY).toBe(Math.floor((storageCapacity(plain.econ).ALLOY * 115) / 100));
    expect(storageCapacity(boosted.econ).CRYSTAL).toBe(Math.floor((storageCapacity(plain.econ).CRYSTAL * 115) / 100));
  });

  it('MASTER_DRONES: build/upgrade time -10 % for work started after it', () => {
    const b = settleDoc(base([], ['MASTER_DRONES']), T0);
    const rawSec = levelsOf('ALLOY_REFINERY')[1]!.seconds;
    expect(buildSeconds('ALLOY_REFINERY', 2, ['MASTER_DRONES'])).toBe(Math.floor((rawSec * 90) / 100));
    const up = ok(applyCommand(b, { kind: 'UPGRADE', id: 'ref1' }, T0));
    const ref = up.doc.econ.buildings.find((x) => x.id === 'ref1')!;
    expect(ref.upgradeEndsAt).toBe(T0 + buildSeconds('ALLOY_REFINERY', 2, ['MASTER_DRONES']) * 1000);
  });

  it('SERIAL_YARD: ship training time -15 % for new orders, not rebuild or repair', () => {
    const b = settleDoc(base([], ['SERIAL_YARD']), T0);
    const baseSec = SHIPS.SWARM.trainSeconds;
    const fastSec = Math.floor((baseSec * 85) / 100);
    expect(trainSeconds('SWARM', ['SERIAL_YARD'])).toBe(fastSec);
    const trained = ok(applyCommand(b, { kind: 'TRAIN', ship: 'SWARM', count: 1 }, T0));
    expect(trained.doc.training[0]!.readyAt).toBe(T0 + fastSec * 1000);
    // Rebuild is unaffected
    const withWreck: BaseDoc = { ...b, wrecks: { SWARM: 1 } };
    const rebuilt = ok(applyCommand(withWreck, { kind: 'REBUILD', ship: 'SWARM', count: 1 }, T0));
    expect(rebuilt.doc.rebuild![0]!.seconds).toBe(baseSec * 0.5);
    // Repair is unaffected
    const maxHp = shipMaxHp('SHIELD', 1);
    const withWounded: BaseDoc = { ...b, army: [{ ship: 'SHIELD', level: 1, hpLost: maxHp / 2 }] };
    const repaired = ok(applyCommand(withWounded, { kind: 'REPAIR' }, T0));
    expect(repaired.doc.repair!.endsAt).toBe(T0 + Math.ceil(SHIPS.SHIELD.trainSeconds / 2) * 1000);
  });

  it('TUNED_ENGINES: raid fleets fly +10 % faster', () => {
    expect(raidSpeedMult()).toBe(1);
    expect(raidSpeedMult(['TUNED_ENGINES'])).toBe(1 + TECH_EFFECT.TUNED_ENGINES_PCT / 100);
  });

  it('FUEL_RECOVERY: raid fuel -20 %', () => {
    expect(raidFuelCost(100)).toBe(100);
    expect(raidFuelCost(100, ['FUEL_RECOVERY'])).toBe(80);
  });

  it('WIDE_HOLD: raid loot +10 % paid on top, floored', () => {
    const baseLoot = { ALLOY: 123, CRYSTAL: 500, DEUTERIUM: 9 };
    expect(applyWideHold(baseLoot)).toEqual(baseLoot);
    expect(applyWideHold(baseLoot, ['WIDE_HOLD'])).toEqual({ ALLOY: 135, CRYSTAL: 550, DEUTERIUM: 9 });
  });

  it('FIELD_REPAIR: wounds up to 35 % mend on landing (vs 20 % without)', () => {
    const max = shipMaxHp('SHIELD', 1);
    const wound30 = Math.floor(max * 0.3);
    const wound40 = Math.floor(max * 0.4);
    expect(landFleet(base(), [{ ship: 'SHIELD', level: 1, hpLost: wound30 }]).army[0]!.hpLost).toBe(wound30);
    const mended = landFleet(base([], ['FIELD_REPAIR']), [
      { ship: 'SHIELD', level: 1, hpLost: wound30 },
      { ship: 'SHIELD', level: 1, hpLost: wound40 },
    ]);
    expect(mended.army.map((s) => s.hpLost)).toEqual([0, wound40]);
  });

  it('ARMOURED_GUNS, HARD_WALLS, SWIFT_TAKEOFF: produce the battle boosts', () => {
    expect(siegeBoosts(base([], ['ARMOURED_GUNS']))).toEqual({ gunHp: 1.1 });
    expect(siegeBoosts(base([], ['HARD_WALLS']))).toEqual({ wallHp: 1.15 });
    expect(siegeBoosts(base([], ['SWIFT_TAKEOFF']))).toEqual({ takeoffTicks: 21 });
  });

  it('BURIED_VAULTS: raiders find 15 % less loot on every number of the loot table, floored', () => {
    const plain = settleDoc(base([{ id: 's1', type: 'ALLOY_STORAGE', level: 3 }]), T0 + H);
    const buried = settleDoc(base([{ id: 's1', type: 'ALLOY_STORAGE', level: 3 }], ['BURIED_VAULTS']), T0 + H);
    const tPlain = lootTable(plain.econ, 6);
    const tBuried = lootTable(buried.econ, 6);
    for (const [id, amounts] of Object.entries(tPlain.perBuilding)) {
      for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) {
        const amount = amounts[r];
        if (amount !== undefined) {
          expect(tBuried.perBuilding[id]?.[r]).toBe(Math.floor((amount * 85) / 100));
        }
      }
    }
    expect(tBuried.total.ALLOY).toBeLessThan(tPlain.total.ALLOY);
  });

  it('FAST_PROBE: probes fly 50 % faster', () => {
    expect(probeSpeedMult()).toBe(1);
    expect(probeSpeedMult(['FAST_PROBE'])).toBe(1.5);
  });

  it('EARLY_WARNING: radar warns 2 minutes earlier', () => {
    expect(earlyWarningMinutes()).toBe(0);
    expect(earlyWarningMinutes(['EARLY_WARNING'])).toBe(2);
  });

  it('FOG and KEEN_EYE: FOG blurs loot & fleet; KEEN_EYE pierces FOG and counts traps & gates', () => {
    const defender: BaseDoc = {
      ...base([
        { id: 't1', type: 'PLASMA_MINE', level: 1 },
        { id: 't2', type: 'EMP_TRAP', level: 1 },
        { id: 'w1', type: 'ENERGY_WALL', level: 1 },
        { id: 'w2', type: 'ENERGY_WALL', level: 1 },
      ], ['FOG']),
      gates: ['w1'],
      army: [
        ...Array.from({ length: 12 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })),
        { ship: 'SHIELD' as const, level: 1, hpLost: 0 },
      ],
    };
    const blurred = probeReport(defender, 6);
    expect(blurred.blurred).toBe(true);
    expect(blurred.fleet).toEqual({ SWARM: 10, SHIELD: 5 });
    // Loot rounded to 1 significant digit
    for (const v of Object.values(blurred.loot)) {
      if (v > 0) expect(String(v)).toMatch(/^[1-9]0*$/);
    }
    expect(blurred.traps).toBeUndefined();
    expect(blurred.gates).toBeUndefined();

    const keen = probeReport(defender, 6, ['KEEN_EYE']);
    expect(keen.blurred).toBeUndefined();
    expect(keen.fleet).toEqual({ SWARM: 12, SHIELD: 1 });
    expect(keen.loot).toEqual(lootTable(settleDoc(defender, T0).econ, 6).total);
    expect(keen.traps).toBe(2);
    expect(keen.gates).toBe(1);
  });
});

describe('FINISH_RESEARCH with gems', () => {
  it('finishes ship research and tech research immediately for speedUpGems(ceil(seconds left))', () => {
    expect(applyCommand(base(), { kind: 'FINISH_RESEARCH' }, T0)).toEqual({ ok: false, code: 'NOT_RESEARCHING' });

    // Tech research finish
    const startedTech = ok(applyCommand(base(), { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0));
    const at = T0 + 1500; // 7198.5 s left -> ceil = 7199 s
    const expectedPrice = speedUpGems(7199);
    const broke = { ...startedTech.doc, econ: { ...startedTech.doc.econ, gems: expectedPrice - 1 } };
    expect(applyCommand(broke, { kind: 'FINISH_RESEARCH' }, at))
      .toEqual({ ok: false, code: 'NOT_ENOUGH_GEMS', params: { price: expectedPrice } });

    const doneTech = ok(applyCommand(startedTech.doc, { kind: 'FINISH_RESEARCH' }, at));
    expect(doneTech.doc.researching).toBeNull();
    expect(hasTech(doneTech.doc, 'RICH_HEARTHS')).toBe(true);
    expect(doneTech.doc.econ.gems).toBe(5_000 - expectedPrice);

    // Ship research finish
    const step = researchStep('SWARM', 1)!;
    const startedShip = ok(applyCommand(base(), { kind: 'RESEARCH', ship: 'SWARM' }, T0));
    const shipPrice = speedUpGems(step.seconds);
    const doneShip = ok(applyCommand(startedShip.doc, { kind: 'FINISH_RESEARCH' }, T0));
    expect(doneShip.doc.researching).toBeNull();
    expect(doneShip.doc.research.SWARM).toBe(2);
    expect(doneShip.doc.econ.gems).toBe(5_000 - shipPrice);
  });
});
