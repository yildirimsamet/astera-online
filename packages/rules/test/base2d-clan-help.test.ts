import { describe, expect, it } from 'vitest';
import { ASTERA_BUILDINGS, COC_BUILDINGS, HELP, buildSeconds, clanHelpTaps, helpMs, isBaseItemType, levelsOf, openToHelp, reduceQueueTime, starterBase, type BaseBuilding, type BaseDoc } from '../src/base2d/index.js';

/** CLAN HELP (owner 2026-12-26, v2 growth phase 12): a mate's touch takes a little off an upgrade that runs longer than ten minutes. */
const MIN = 60_000, HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 28, 12);
/** Every upgrade in the game that the clan sees, Command Center 1 to 10. */
const seen = [...Object.keys(COC_BUILDINGS), ...Object.keys(ASTERA_BUILDINGS)].filter(isBaseItemType)
  .flatMap((type) => levelsOf(type).map((l) => ({ type, level: l.level, km: l.km, ms: buildSeconds(type, l.level) * 1000 }))).filter((l) => l.ms > HELP.longerThanMs);
const base = (...running: BaseBuilding[]): BaseDoc => { const doc = starterBase(T0); return { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, ...running] } }; };

describe('one touch', () => {
  it('takes 3 % of the whole upgrade, at least a minute and at most an hour', () => {
    expect(helpMs(3 * HOUR)).toBe(5.4 * MIN);
    expect(helpMs(24 * HOUR)).toBe(43.2 * MIN);
    expect(helpMs(11 * MIN)).toBe(MIN);
    expect(helpMs(96 * HOUR)).toBe(HOUR);
  });
  it('is one of four, ten a day in a clan of the first level', () => { expect([HELP.helpers, clanHelpTaps(1)]).toEqual([4, 10]); });
  it('four of them take at most 12 % of any upgrade of the game, or the four single minutes of a short one', () => {
    expect(new Set(seen.map((l) => l.km)).size).toBeGreaterThanOrEqual(8);
    for (const { type, level, ms } of seen) {
      const four = HELP.helpers * helpMs(ms), at = `${type} ${String(level)}`;
      expect(four, at).toBeLessThanOrEqual(Math.max(0.12 * ms, 4 * MIN) + 1);
      expect(four, at).toBeLessThan(ms / 2);
      expect(Number.isInteger(helpMs(ms)), at).toBe(true);
    }
  });
});

describe('what the clan sees', () => {
  const long = seen.find((l) => l.km >= 3)!, short = seen.find((l) => l.ms <= 30 * MIN) ?? long;
  const up = (id: string, over: Partial<BaseBuilding> = {}): BaseBuilding => ({ id, type: long.type, level: long.level - 1, upgradeEndsAt: T0 + long.ms, ...over });
  it('an upgrade that is still running and takes longer than ten minutes, by the time it took from the start', () => {
    expect(openToHelp(base(up('a')).econ.buildings, undefined, T0)).toEqual([{ id: 'a', type: long.type, level: long.level, endsAt: T0 + long.ms, totalMs: long.ms }]);
    expect(openToHelp(base(up('a', { upgradeEndsAt: T0 + 5 })).econ.buildings, undefined, T0), 'its last moment').toHaveLength(1);
    expect(short.ms).toBeGreaterThan(HELP.longerThanMs);
  });
  it('nothing that is done, stands still or takes ten minutes or less', () => {
    const quick = [...Object.keys(COC_BUILDINGS)].filter(isBaseItemType).flatMap((type) => levelsOf(type).map((l) => ({ type, ...l }))).find((l) => l.seconds > 0 && l.seconds <= 600)!;
    const { upgradeEndsAt: _ends, ...still } = up('b');
    expect(openToHelp([up('a', { upgradeEndsAt: T0 }), still, { id: 'c', type: quick.type, level: quick.level - 1, upgradeEndsAt: T0 + 5 }], undefined, T0)).toEqual([]);
  });
  it('and a touch is taken off by the queue\'s own rule: never past its end', () => {
    const r = reduceQueueTime(base(up('a', { upgradeEndsAt: T0 + 30_000 })), { kind: 'building', buildingId: 'a' }, helpMs(long.ms), T0);
    expect(r).toMatchObject({ ok: true, reducedMs: 30_000, finished: true });
  });
});
