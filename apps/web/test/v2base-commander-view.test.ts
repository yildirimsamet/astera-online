import { describe, expect, it } from 'vitest';
import { COMMANDER_HULLS, commanderPromotionCost, commanderStatsAt, maxCommanderLevel, starterBase, xpForNextCommanderLevel, type BaseDoc, type CommanderState } from '@astera/rules/base2d';
import { beatenBy, beats, commanderBars, commanderEnd, sheetState } from '../src/v2base/commanderView.js';

const T0 = 1_800_000_000_000;
const RICH = { ALLOY: 9e6, CRYSTAL: 9e6, DEUTERIUM: 9e4 };

/** A base at this Command Center level, its runway at `pad` (null: none), its Commander Ship as given. */
function base(km: number, pad: number | null, commander?: CommanderState, over: Partial<BaseDoc> = {}): BaseDoc {
  const doc = starterBase(T0);
  const buildings = doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b));
  if (pad !== null) buildings.push({ ...buildings[0]!, id: 'pad', type: 'COMMAND_PAD', level: pad });
  return { ...doc, econ: { ...doc.econ, buildings }, ...(commander ? { commander } : {}), ...over };
}

describe('who beats whom (owner 2026-12-29: Hisar > Akıncı > Kılavuz > Hisar)', () => {
  it('is a ring: every ship beats one and loses to the other', () => {
    expect(COMMANDER_HULLS.map((h) => [h, beats(h)]).sort()).toEqual([['AKINCI', 'KILAVUZ'], ['HISAR', 'AKINCI'], ['KILAVUZ', 'HISAR']]);
    for (const hull of COMMANDER_HULLS) {
      expect(beatenBy(beats(hull))).toBe(hull);
      expect(new Set([hull, beats(hull), beatenBy(hull)]).size).toBe(3);
    }
  });
});

describe('what the sheet offers', () => {
  const mine: CommanderState = { hull: 'HISAR', level: 1, xp: 0 };

  it('no runway: build it first, and while it rises say so', () => {
    expect(sheetState(base(4, null), RICH, 'AKINCI')).toEqual({ kind: 'NO_PAD', building: false, needsKm: null });
    expect(sheetState(base(4, 0), RICH, 'AKINCI')).toEqual({ kind: 'NO_PAD', building: true, needsKm: null });
    expect(sheetState(base(3, null), RICH, 'AKINCI')).toEqual({ kind: 'NO_PAD', building: false, needsKm: 4 });
  });

  it('with a runway every ship can be chosen, at Command Center 4 too', () => {
    for (const hull of COMMANDER_HULLS) expect(sheetState(base(4, 1), RICH, hull)).toEqual({ kind: 'CHOOSE' });
  });

  it('once one is chosen the others are only read', () => {
    expect(sheetState(base(4, 1, mine), RICH, 'AKINCI')).toEqual({ kind: 'OTHER' });
    expect(sheetState(base(4, 1, mine), RICH, 'KILAVUZ')).toEqual({ kind: 'OTHER' });
  });

  it('says exactly what a promotion still lacks: the XP, a resource, or both', () => {
    const need = xpForNextCommanderLevel(1), cost = commanderPromotionCost(2);
    const at = (xp: number, held: typeof RICH) => sheetState(base(4, 1, { ...mine, xp }), held, 'HISAR');
    expect(at(need, RICH)).toEqual({ kind: 'MINE', away: false, xp: { now: need, need }, promotion: { next: 2, cost, short: {} } });
    expect(at(need - 40, RICH)).toMatchObject({ promotion: { short: { XP: 40 } } });
    expect(at(need, { ...RICH, ALLOY: cost.ALLOY - 5 })).toMatchObject({ promotion: { short: { ALLOY: 5 } } });
    expect(at(0, { ...RICH, CRYSTAL: 0 })).toMatchObject({ promotion: { short: { XP: need, CRYSTAL: cost.CRYSTAL } } });
  });

  it('at the Command Center\'s ceiling there is no promotion and no XP to gather', () => {
    const level = maxCommanderLevel(4);
    expect(sheetState(base(4, 1, { ...mine, level }), RICH, 'HISAR')).toEqual({ kind: 'MINE', away: false, xp: null, promotion: null });
  });

  it('knows that the ship is out', () => {
    expect(sheetState(base(4, 1, mine, { commanderAway: true }), RICH, 'HISAR')).toMatchObject({ kind: 'MINE', away: true });
  });
});

describe('its figures as bars', () => {
  const bar = (hull: 'AKINCI' | 'HISAR' | 'KILAVUZ', id: string, next: number | null = null) => commanderBars(hull, 1, next).find((b) => b.id === id)!;

  it('stand on one scale for the three ships, the best of them full', () => {
    for (const id of ['hp', 'dps', 'armor', 'range', 'speed']) {
      const three = COMMANDER_HULLS.map((h) => bar(h, id));
      expect(new Set(three.map((b) => b.max)).size, id).toBe(1);
      expect(Math.max(...three.map((b) => b.now)), id).toBe(three[0]!.max);
    }
  });

  it('show a next value only where the promotion adds something', () => {
    const now = commanderStatsAt('AKINCI', 1), next = commanderStatsAt('AKINCI', 2);
    expect(bar('AKINCI', 'hp', 2)).toMatchObject({ now: now.hp, next: next.hp });
    expect(next.armor).toBe(now.armor);
    expect(bar('AKINCI', 'armor', 2).next).toBeNull();
    expect(bar('AKINCI', 'range', 2).next).toBeNull();
    expect(bar('AKINCI', 'speed', 2).next).toBeNull();
    expect(bar('AKINCI', 'ability', 2).next).toBeGreaterThan(1);
    expect(commanderBars('AKINCI', 1, null).every((b) => b.next === null)).toBe(true);
  });
});

describe('how it came out of a battle', () => {
  const need = xpForNextCommanderLevel(1);
  const doc = (xp: number, level = 1) => base(4, 1, { hull: 'KILAVUZ', level, xp });

  it('is shown whole or hurt, with what it earned and where its XP stands', () => {
    expect(commanderEnd(doc(40), { commanderSurvived: true, commanderXp: 30 })).toEqual({ hull: 'KILAVUZ', level: 1, hurt: false, gained: 30, xp: { now: 40, need }, promotable: false });
    expect(commanderEnd(doc(40), { commanderSurvived: false, commanderXp: 0 })).toMatchObject({ hurt: true, gained: 0 });
  });

  it('a full bar is a promotion to be had, and the bar never runs over', () => {
    expect(commanderEnd(doc(need + 25), { commanderSurvived: true, commanderXp: 90 })).toMatchObject({ xp: { now: need, need }, promotable: true });
  });

  it('at the ceiling it gathers nothing: no bar, no promise', () => {
    expect(commanderEnd(doc(0, maxCommanderLevel(4)), { commanderSurvived: true, commanderXp: 60 })).toMatchObject({ gained: 0, xp: null, promotable: false });
  });

  it('says nothing of a battle it was not in, or before the base is read', () => {
    expect(commanderEnd(doc(0), {})).toBeNull();
    expect(commanderEnd(undefined, { commanderSurvived: true, commanderXp: 10 })).toBeNull();
    expect(commanderEnd(base(4, 1), { commanderSurvived: true, commanderXp: 10 })).toBeNull();
  });
});
