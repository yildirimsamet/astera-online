import { describe, expect, it } from 'vitest';
import {
  EARLY_QUIT, destructionPercent, isEarlyQuit, leagueOf, protectionAfterDefence, quitTrophies, shieldAfterOwnAttack, starsOf, trophyOffer, trophyResult,
} from '../src/base2d/trophies.js';

/**
 * v2 STEP 1.7 (plan §3.6; owner 2026-12-02 shield/boost; CoC 18.350.7 leagues + shield cuts).
 * Trophy offers follow the plan's numbers (+30 / −20 between equals, 0..59 / 0..39) on an Elo
 * curve — CoC does not publish its formula, so the curve is our assumption.
 */
const H = 3_600_000;
const NOW = 1_000_000_000_000;

describe('base2d trophies, leagues and protection', () => {
  it('offers +30 / −20 between equals and stays inside 0..59 / 0..39', () => {
    expect(trophyOffer(1000, 1000)).toEqual({ win: 30, loss: 20 });
    const up = trophyOffer(1000, 1400);
    const down = trophyOffer(1400, 1000);
    expect(up.win).toBeGreaterThan(30);
    expect(up.loss).toBeLessThan(20);
    expect(down.win).toBeLessThan(30);
    expect(down.loss).toBeGreaterThan(20);
    for (const [a, d] of [[0, 5000], [5000, 0], [1200, 1210]] as const) {
      const o = trophyOffer(a, d);
      expect(o.win >= 0 && o.win <= 59 && o.loss >= 0 && o.loss <= 39, `${String(a)}→${String(d)}`).toBe(true);
      expect(Number.isInteger(o.win) && Number.isInteger(o.loss)).toBe(true);
    }
  });

  it('pays a third of the offer per star; no star costs the attacker the loss offer, which the defender gains', () => {
    const o = { win: 30, loss: 20 };
    expect(trophyResult(o, 0)).toEqual({ attacker: -20, defender: 20 });
    expect(trophyResult(o, 1)).toEqual({ attacker: 10, defender: -10 });
    expect(trophyResult(o, 2)).toEqual({ attacker: 20, defender: -20 });
    expect(trophyResult(o, 3)).toEqual({ attacker: 30, defender: -30 });
    expect(trophyResult({ win: 31, loss: 20 }, 1)).toEqual({ attacker: 10, defender: -10 });
  });

  it('counts destruction by building, floored, so 100 % means everything fell', () => {
    expect(destructionPercent(0, 40)).toBe(0);
    expect(destructionPercent(39, 40)).toBe(97);
    expect(destructionPercent(79, 80)).toBe(98);
    expect(destructionPercent(40, 40)).toBe(100);
    expect(destructionPercent(0, 0)).toBe(0);
  });

  it('gives a star for 50 %, for the Command Center and for 100 %', () => {
    expect(starsOf(49, false)).toBe(0);
    expect(starsOf(50, false)).toBe(1);
    expect(starsOf(30, true)).toBe(1);
    expect(starsOf(60, true)).toBe(2);
    expect(starsOf(100, true)).toBe(3);
  });

  it('places trophies in CoC leagues', () => {
    expect(leagueOf(0).id).toBe('UNRANKED');
    expect(leagueOf(399).id).toBe('UNRANKED');
    expect(leagueOf(400).id).toBe('BRONZE_3');
    expect(leagueOf(1450).id).toBe('GOLD_3');
    expect(leagueOf(2000).id).toBe('CRYSTAL_3');
    expect(leagueOf(9999).id).toBe('LEGENDARY');
  });

  it('protects the defender as the owner set it: nothing under 25 %, 4 h shield to 49 %, else 8 h + 1 h guard + 6 h ×2', () => {
    expect(protectionAfterDefence(NOW, 24, false)).toEqual({});
    expect(protectionAfterDefence(NOW, 25, false)).toEqual({ shieldUntil: NOW + 4 * H });
    expect(protectionAfterDefence(NOW, 49, false)).toEqual({ shieldUntil: NOW + 4 * H });
    const heavy = { shieldUntil: NOW + 8 * H, guardUntil: NOW + 9 * H, boostUntil: NOW + 6 * H };
    expect(protectionAfterDefence(NOW, 50, false)).toEqual(heavy);
    expect(protectionAfterDefence(NOW, 10, true)).toEqual(heavy);
  });

  it('cuts the attacker’s own shield by 3 / 4 / 5 / 6 h per attack, never below now', () => {
    expect(shieldAfterOwnAttack(NOW + 20 * H, NOW, 0)).toBe(NOW + 17 * H);
    expect(shieldAfterOwnAttack(NOW + 20 * H, NOW, 1)).toBe(NOW + 16 * H);
    expect(shieldAfterOwnAttack(NOW + 20 * H, NOW, 2)).toBe(NOW + 15 * H);
    expect(shieldAfterOwnAttack(NOW + 20 * H, NOW, 3)).toBe(NOW + 14 * H);
    expect(shieldAfterOwnAttack(NOW + 20 * H, NOW, 9)).toBe(NOW + 14 * H);
    expect(shieldAfterOwnAttack(NOW + 2 * H, NOW, 0)).toBe(NOW);
    expect(shieldAfterOwnAttack(NOW - H, NOW, 0)).toBe(NOW - H);   // no shield: nothing to cut
  });
});

/**
 * EARLY QUIT (owner 2026-12-08): "savaşı başlatıp hemen teslim olursa ... ceza verelim" but not when the battle is truly
 * lost to a dropped connection. Only the attacker's own end, in the first 30 s, with no star, is a quit.
 */
describe('base2d early quit', () => {
  it('is the attacker ending the battle in its first 30 s without a star', () => {
    expect(EARLY_QUIT).toEqual({ ticks: 900, upsetMs: H, targetMs: 4 * H });
    expect(isEarlyQuit(0, 0)).toBe(true);
    expect(isEarlyQuit(899, 0)).toBe(true);
    expect(isEarlyQuit(900, 0), 'from 30 s on it is an ordinary end').toBe(false);
    expect(isEarlyQuit(120, 1), 'a star taken is not running away').toBe(false);
    expect(isEarlyQuit(null, 0), 'no end of its own: a dropout, the clock or a lost fleet').toBe(false);
  });

  it('costs the attacker the loss offer and gives the defender nothing', () => {
    const offer = trophyOffer(1000, 1000);
    expect(quitTrophies(offer)).toEqual({ attacker: -offer.loss, defender: 0 });
    expect(quitTrophies(offer).attacker).toBe(trophyResult(offer, 0).attacker);
  });
});
