import { describe, expect, it } from 'vitest';
import { SHIPS, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { advanceLive } from '../src/v2base/liveRaid.js';
import {
  SIM_PRESETS,
  buildSimFleet,
  createSimSession,
  housingTotal,
  presetConfig,
  runBatchBenchmark,
  snapshotFieldStats,
  startSimBattle,
  swapSides,
  partsFor,
  withLoadout,
  withPartLevel,
  withShipCount,
  withSideLevel,
} from '../src/v2base/meydanSim.js';

describe('Meydan WYSIWYG simulator model', () => {
  it('provides non-empty presets with accurate housing totals from SHIPS', () => {
    expect(SIM_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of SIM_PRESETS) {
      const cfg = presetConfig(preset.id);
      const atkFleet = buildSimFleet(cfg.attack);
      const defFleet = buildSimFleet(cfg.defense);
      expect(atkFleet.length).toBeGreaterThan(0);
      expect(defFleet.length).toBeGreaterThan(0);
      expect(housingTotal(cfg.attack.counts)).toBe(
        atkFleet.reduce((sum, s) => sum + SHIPS[s.ship].housing, 0),
      );
      expect(housingTotal(cfg.defense.counts)).toBe(
        defFleet.reduce((sum, s) => sum + SHIPS[s.ship].housing, 0),
      );
    }
  });

  it('creates a real LiveRaid session already lined up on the south Meydan field', () => {
    const cfg = presetConfig('mirror-km3');
    const live = createSimSession(cfg);
    expect(live.phase).toBe('SCOUT');
    expect(live.step).toBe('FORM');
    expect(live.side).toBe('S');
    expect(live.fleet.length).toBeGreaterThan(0);
    expect(live.places.every((p) => p !== null)).toBe(true);
    expect(live.defence?.fleet.length).toBe(buildSimFleet(cfg.defense).length);
    expect(live.defence?.formation).toBe(cfg.defense.formation);
  });

  it('starts the real siege2d battle preserving custom ship placement and reports live field telemetry', () => {
    const cfg = presetConfig('corrosive-vs-iron');
    const live = createSimSession(cfg);
    const customPlace = { x: 18, y: 50 };
    live.places[0] = customPlace;

    startSimBattle(live, cfg);
    expect(live.phase).toBe('LIVE');
    expect(live.battle).not.toBeNull();
    expect(live.battle!.phase).toBe('FIELD');

    const before = snapshotFieldStats(live.battle, live.tally);
    expect(before.phase).toBe('FIELD');
    expect(before.attack.hpPct).toBeCloseTo(100, 0);
    expect(before.defense.hpPct).toBeCloseTo(100, 0);
    expect(before.fieldFinished).toBe(false);

    // Step until the Meydan field concludes (capped for safety).
    for (let i = 0; i < 6000 && live.battle && !live.battle.field.finished; i++) {
      advanceLive(live, 1000 / 30);
    }
    const after = snapshotFieldStats(live.battle, live.tally);
    expect(after.fieldFinished).toBe(true);
    expect(after.seconds).toBeGreaterThan(0);
    expect(['ATTACK', 'DEFENSE', 'DRAW']).toContain(after.fieldWinner);
    const totalDealt = Object.values(after.attack.dealtByShip).reduce((a, b) => a + b, 0)
      + Object.values(after.defense.dealtByShip).reduce((a, b) => a + b, 0);
    expect(totalDealt).toBeGreaterThan(0);
  });

  it('runs a bidirectional multi-seed benchmark directly on the real field engine', () => {
    const cfg = presetConfig('corrosive-vs-iron');
    const summary = runBatchBenchmark(cfg, 3);
    expect(summary.totalMatches).toBe(6);
    expect(summary.attackWins + summary.defenseWins + summary.draws).toBe(6);
    expect(summary.avgSeconds).toBeGreaterThan(0);
    expect(summary.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('immutably swaps sides and clamps ship counts & levels', () => {
    const base = presetConfig('corrosive-vs-iron');
    const swapped = swapSides(base);
    expect(swapped.attack).toEqual(base.defense);
    expect(swapped.defense).toEqual(base.attack);
    expect(base.attack).not.toEqual(swapped.attack);

    const ship = SHIP_TYPES[0];
    const negative = withShipCount(base, 'attack', ship, -5);
    expect(negative.attack.counts[ship] ?? 0).toBe(0);
    const capped = withShipCount(base, 'attack', ship, 999);
    expect(capped.attack.counts[ship]).toBeLessThanOrEqual(40);

    const lvlLow = withSideLevel(base, 'defense', 0);
    expect(lvlLow.defense.level).toBe(1);
    const lvlHigh = withSideLevel(base, 'defense', 99);
    expect(lvlHigh.defense.level).toBe(5);
  });
});

describe('Meydan simulator: parts (Faz 3)', () => {
  it('a side wears its loadout at the side’s part level through the real rules (one slot, weapons only where it fits)', () => {
    let cfg = presetConfig('mirror-km3');
    cfg = withLoadout(cfg, 'attack', 'SNIPER', ['FRACTURE_AMP']);
    cfg = withLoadout(cfg, 'attack', 'REPAIR', ['FRACTURE_AMP']);
    cfg = withPartLevel(cfg, 'attack', 3);
    const fleet = buildSimFleet(cfg.attack);
    const sniper = fleet.find((s) => s.ship === 'SNIPER');
    if (sniper) expect(sniper.modules).toEqual([{ id: 'FRACTURE_AMP', level: 3 }]);
    for (const s of fleet.filter((x) => x.ship === 'REPAIR')) expect(s.modules).toBeUndefined();
    expect(buildSimFleet(cfg.defense).every((s) => s.modules === undefined)).toBe(true);
    expect(withPartLevel(cfg, 'attack', 9).attack.partLevel).toBe(3);
    expect(withPartLevel(cfg, 'attack', 0).attack.partLevel).toBe(1);
  });

  it('clears a loadout, swaps it with the sides, and an Early preset starts bare; every part a late one wears fits its ship', () => {
    const cfg = withLoadout(presetConfig('mirror-km3'), 'attack', 'SWARM', ['DEATH_SHRAPNEL']);
    expect(swapSides(cfg).defense.loadouts).toEqual({ SWARM: ['DEATH_SHRAPNEL'] });
    expect(swapSides(cfg).attack.loadouts).toEqual({});
    expect(withLoadout(cfg, 'attack', 'SWARM', []).attack.loadouts).toEqual({});
    for (const p of SIM_PRESETS.slice(0, 4)) expect(presetConfig(p.id).attack.loadouts).toEqual({});
    const late = SIM_PRESETS.slice(4).flatMap((p) => [presetConfig(p.id).attack, presetConfig(p.id).defense]);
    for (const side of late) for (const [ship, parts] of Object.entries(side.loadouts)) {
      expect(side.counts[ship as ShipType], ship).toBeGreaterThan(0);
      for (const id of parts) expect(partsFor(ship as ShipType), ship).toContain(id);
    }
  });

  it('the parts reach the battle the simulator runs', () => {
    const cfg = withLoadout(withShipCount(withShipCount(presetConfig('mirror-km3'), 'attack', 'SNIPER', 4), 'defense', 'SNIPER', 4), 'defense', 'SNIPER', ['REINFORCED_HULL']);
    const live = createSimSession(cfg);
    startSimBattle(live, cfg);
    const field = live.battle!.field;
    const hp = (team: 'ATTACK' | 'DEFENSE') => field.ships.find((u) => u.team === team && u.ship === 'SNIPER')!.maxHp;
    expect(hp('DEFENSE')).toBeGreaterThan(hp('ATTACK'));
  });

  it('offers each ship only the parts it can wear', () => {
    expect(partsFor('SNIPER')).toEqual(['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL', 'RICOCHET', 'REACTIVE_PLATES', 'TETHER', 'EVADE', 'AVENGER']);
    expect(partsFor('REPAIR')).toEqual(['POWER_CORE', 'REINFORCED_HULL', 'DEATH_SHRAPNEL', 'REACTIVE_PLATES', 'TETHER', 'EVADE']);
    expect(partsFor('SWARM')).toEqual(['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL', 'RUN_UP']);
  });
});
