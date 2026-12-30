import { describe, expect, it } from 'vitest';
import { baseProspectorHold } from '../src/index.js';
import {
  DAILY_JOBS, cargoHold, collectorPerHour, dailyReward, isDailyJob, levelsOf, limitAt, starterBase, type BaseItemType, type BaseState, type DailyJobId,
} from '../src/base2d/index.js';

/**
 * THREE SMALL JOBS A DAY (owner 2026-12-26, docs/v2-buyume/faz-08-gunluk-isler.md): one raid, two mining flights, one probe.
 * Each pays a little for the act, never more than 30 % of what the act itself can bring home (owner 2026-12-22).
 */
const KMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const NOW = Date.UTC(2026, 11, 26, 12);
const topAt = (type: BaseItemType, km: number): number => levelsOf(type).filter((l) => l.km <= km).length;
type Sites = Partial<Record<BaseItemType, readonly number[]>>;
function base(km: number, sites: Sites, tech?: BaseState['tech']): BaseState {
  const { econ } = starterBase(NOW);
  const others = Object.entries(sites).flatMap(([type, levels]) => levels.map((level, i) => ({ id: `${type}${String(i)}`, type: type as BaseItemType, level })));
  return { ...econ, ...(tech ? { tech } : {}), buildings: [...econ.buildings.filter((b) => !(b.type in sites)).map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)), ...others] };
}
/** Everything the Command Center allows, at its top level. */
const full = (km: number): BaseState => base(km, Object.fromEntries((['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'LAUNCH_PAD', 'MINING_DOCK'] as const)
  .map((type) => [type, Array.from({ length: limitAt(type, km) }, () => topAt(type, km))])));
const at = (b: BaseState, type: BaseItemType): number => Math.max(1, ...b.buildings.filter((x) => x.type === type).map((x) => x.level));

describe('the jobs', () => {
  it('are the same three every day: a raid, two mining flights, a probe', () => {
    expect(DAILY_JOBS).toEqual([{ id: 'RAID', goal: 1 }, { id: 'MINE', goal: 2 }, { id: 'PROBE', goal: 1 }]);
    expect(['RAID', 'MINE', 'PROBE'].every(isDailyJob)).toBe(true);
    expect(['PROBES', 'RIFT', 'PIRATE', 'ASTEROID', ''].some(isDailyJob), 'none of the old game\'s').toBe(false);
  });
});

describe('what a job pays', () => {
  it.each([[1, 210], [2, 1_350], [3, 3_600], [4, 5_400], [5, 7_500]])('mining at dock level %i: %i of each', (level, each) => {
    expect(dailyReward('MINE', base(7, { MINING_DOCK: [level] }))).toEqual({ alloy: each, crystal: each, deuterium: 0 });
  });
  it.each([[1, 6], [2, 9], [3, 15], [4, 30]])('the probe at pad level %i: %i deuterium, the next raid\'s fuel', (level, deuterium) => {
    expect(dailyReward('PROBE', base(7, { LAUNCH_PAD: [level] }))).toEqual({ alloy: 0, crystal: 0, deuterium });
  });
  it('the raid: an hour of each metal while the rocket could carry three times as much, else 30 % of its hold', () => {
    const hour = collectorPerHour('ALLOY_REFINERY', 1);
    expect(dailyReward('RAID', base(1, { ALLOY_REFINERY: [1], CRYSTAL_EXTRACTOR: [1], LAUNCH_PAD: [1] }))).toEqual({ alloy: hour, crystal: hour, deuterium: 0 });
    expect(dailyReward('RAID', base(2, { ALLOY_REFINERY: [10, 10, 10], CRYSTAL_EXTRACTOR: [1], LAUNCH_PAD: [2] }))).toEqual({ alloy: 750, crystal: hour, deuterium: 0 });
  });
  it('the raid counts a refinery at work on its next level at the level it has, and the ore research', () => {
    const plain = base(3, { ALLOY_REFINERY: [5], CRYSTAL_EXTRACTOR: [5], LAUNCH_PAD: [3] });
    const busy = { ...plain, buildings: plain.buildings.map((b) => (b.type === 'ALLOY_REFINERY' ? { ...b, upgradeEndsAt: NOW + 60_000 } : b)) };
    expect(dailyReward('RAID', busy)).toEqual(dailyReward('RAID', plain));
    const learnt = base(3, { ALLOY_REFINERY: [5], CRYSTAL_EXTRACTOR: [5], LAUNCH_PAD: [3] }, { ORE_YIELD: 1 });
    expect(dailyReward('RAID', learnt).alloy).toBeGreaterThan(dailyReward('RAID', plain).alloy);
  });
  it('takes a building that is not there as one of level 1, and one still going up for the first time too', () => {
    const bare = base(3, { ALLOY_REFINERY: [], CRYSTAL_EXTRACTOR: [], LAUNCH_PAD: [], MINING_DOCK: [] });
    const first = base(3, { ALLOY_REFINERY: [1], CRYSTAL_EXTRACTOR: [1], LAUNCH_PAD: [1], MINING_DOCK: [1] });
    const rising = base(3, { ALLOY_REFINERY: [0], CRYSTAL_EXTRACTOR: [0], LAUNCH_PAD: [0], MINING_DOCK: [0] });
    for (const { id } of DAILY_JOBS) {
      expect(dailyReward(id, bare), id).toEqual(dailyReward(id, first));
      expect(dailyReward(id, rising), id).toEqual(dailyReward(id, first));
    }
  });
});

describe('the 30 % limit (owner 2026-12-22)', () => {
  it('holds at every Command Center, for the barest base and for the fullest', () => {
    for (const km of KMS) {
      for (const b of [base(km, { ALLOY_REFINERY: [], CRYSTAL_EXTRACTOR: [], LAUNCH_PAD: [], MINING_DOCK: [] }), full(km)]) {
        const pad = cargoHold(at(b, 'LAUNCH_PAD'));
        const dock = baseProspectorHold(at(b, 'MINING_DOCK'));
        const paid = Object.fromEntries(DAILY_JOBS.map(({ id }) => [id, dailyReward(id, b)])) as Record<DailyJobId, ReturnType<typeof dailyReward>>;
        const where = `KM ${String(km)}`;
        expect(paid.RAID.alloy, where).toBeLessThanOrEqual(pad.ALLOY * 0.3);
        expect(paid.RAID.crystal, where).toBeLessThanOrEqual(pad.CRYSTAL * 0.3);
        expect(paid.MINE.alloy + paid.MINE.crystal, where).toBeLessThanOrEqual(2 * dock * 0.3);
        expect(paid.PROBE.deuterium, where).toBeLessThanOrEqual(pad.DEUTERIUM * 0.3);
        for (const purse of Object.values(paid)) {
          expect(Object.values(purse).every((n) => Number.isInteger(n) && n >= 0), where).toBe(true);
          expect(purse.alloy + purse.crystal + purse.deuterium, where).toBeGreaterThan(0);
        }
      }
    }
  });
  it('the fullest base of each level is paid this for a raid', () => {
    expect(KMS.map((km) => dailyReward('RAID', full(km)).alloy)).toEqual([200, 750, 3_900, 7_600, 14_000, 16_800, 21_000, 25_200, 29_400, 34_300]);
  });
});
