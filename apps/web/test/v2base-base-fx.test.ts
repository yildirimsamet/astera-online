import { describe, expect, it } from 'vitest';
import { spotKind, spotMotes, type Mote } from '../src/v2base/siegeFx.js';

/**
 * THE BASE AT WORK (owner 2026-12-15: "Üs'de hiç animasyon hareket vs yok. Ölü gibi. … Bir bakışta neler aktif çalışıyor
 * neler durmuş neler çalışmıyor anlaşılmalı."). Each working building gives off small effects from the spots its model
 * marks (empties named fx_*), on its own clock.
 *
 * VFX briefs (CLAUDE.md §4):
 * - Refinery stack (fx_smoke_*). What happens: the smelter's hot exhaust leaves the stack mouth, rises, widens and thins.
 *   Asset: SMOKE (sck-smoke 8×8 on the siege sheet); DUST (a ring) and the fog cloud (a soft round blob) were the other
 *   two looked at. Why: a stack that breathes is a furnace lit; a cold one, a refinery stopped.
 * - Deuterium pump (fx_steam_*). What happens: each pump stroke lets pressurised gas out of the valves in short white jets.
 *   Asset: SMOKE, light, small, fast; DUST and ELECTRIC were looked at. Why: the jets' beat is the pump's beat.
 * - Crystal drill (fx_chips). What happens: the bit grinds crystal; chips fly off and glint where bit meets crystal.
 *   Asset: GLINT (a four-point flash) and SPARK, small, cyan; SPIKES (an explosion) and BURST (a ring) were looked at.
 *   Why: chips flying is digging.
 * - Robot arm (fx_weld_*). What happens: an arc weld at the tool tip: a hard white-blue flash and orange sparks falling,
 *   in bursts while the arm holds. Asset: GLINT (the arc) and SPARK (the sparks); ELECTRIC (reads as an EMP) and HULL (a
 *   ship hit) were looked at. Why: a ship is being built or mended.
 */
const AT = [20, 20, 1.5] as const;
const run = (kind: Parameters<typeof spotMotes>[0], seconds: number, seed = 0.3): { t: number; m: Mote }[] => {
  const out: { t: number; m: Mote }[] = [];
  for (let f = 1; f <= seconds * 60; f++) for (const m of spotMotes(kind, AT, (f - 1) / 60, f / 60, seed)) out.push({ t: f / 60, m });
  return out;
};
const longestGap = (ts: number[]): number => ts.slice(1).reduce((most, t, i) => Math.max(most, t - ts[i]!), 0);

describe('v2 base: a working building gives off its work (owner 2026-12-15)', () => {
  it('knows a spot by its name; any other node is no spot', () => {
    expect(spotKind('fx_smoke_0')).toBe('SMOKE');
    expect(spotKind('fx_steam_2')).toBe('STEAM');
    expect(spotKind('fx_chips')).toBe('CHIPS');
    expect(spotKind('fx_weld_1')).toBe('WELD');
    expect(spotKind('yaw')).toBeNull();
    expect(spotKind('fx_glow')).toBeNull();
  });

  it('a refinery stack puffs about twice a second: grey smoke that rises, widens and is never lit', () => {
    const puffs = run('SMOKE', 10);
    expect(puffs.length).toBeGreaterThanOrEqual(15);
    expect(puffs.length).toBeLessThanOrEqual(22);
    for (const { m } of puffs) {
      expect(m.art).toBe('SMOKE');
      expect(m.glow).toBe(0);
      expect(m.to[2] - m.from[2]).toBeGreaterThan(1);
      expect(m.size[1]).toBeGreaterThan(m.size[0] * 2);
    }
    expect(longestGap(puffs.map((p) => p.t))).toBeLessThan(0.9);
  });

  it('a pump lets its steam out in short jets, one burst a stroke', () => {
    const jets = run('STEAM', 7.2);
    expect(jets.length).toBeGreaterThan(8);
    expect(longestGap(jets.map((j) => j.t))).toBeGreaterThan(1);
    for (const { m } of jets) expect(m.life).toBeLessThan(1);
  });

  it('a drill throws small cyan chips all the time it digs, none bigger than a hand', () => {
    const chips = run('CHIPS', 4);
    expect(chips.length).toBeGreaterThan(20);
    expect(longestGap(chips.map((c) => c.t))).toBeLessThan(0.3);
    expect(chips.some(({ m }) => m.art === 'GLINT')).toBe(true);
    for (const { m } of chips) expect(Math.max(...m.size)).toBeLessThanOrEqual(0.35);
  });

  it('a robot arm welds in bursts: a tiny hard flash and sparks that fall, then a pause while it moves', () => {
    const weld = run('WELD', 6.6);
    const ts = weld.map((w) => w.t);
    expect(longestGap(ts), 'the pause while the arm moves').toBeGreaterThan(0.8);
    const flashes = weld.filter(({ m }) => m.art === 'GLINT');
    const sparks = weld.filter(({ m }) => m.art === 'SPARK');
    expect(flashes.length).toBeGreaterThan(10);
    expect(sparks.length).toBeGreaterThan(flashes.length);
    for (const { m } of flashes) expect(Math.max(...m.size), 'no halo: the arc is a point of light').toBeLessThanOrEqual(0.35);
    for (const { m } of sparks) expect(m.to[2], 'sparks fall').toBeLessThan(m.from[2]);
  });

  it('two buildings of one kind do not work in step, and the same clock gives the same effects', () => {
    const a = run('SMOKE', 3, 0.1).map((p) => p.t);
    const b = run('SMOKE', 3, 0.6).map((p) => p.t);
    expect(a).not.toEqual(b);
    expect(run('WELD', 3, 0.4)).toEqual(run('WELD', 3, 0.4));
  });

  it('back from a long sleep (a hidden tab), a spot gives a quarter second of effects, not a flood', () => {
    expect(spotMotes('WELD', AT, 0, 30, 0.2).length).toBeLessThanOrEqual(spotMotes('WELD', AT, 0, 0.25, 0.2).length + 3);
    expect(spotMotes('SMOKE', AT, 0, 30, 0.2).length).toBeLessThanOrEqual(2);
    expect(spotMotes('SMOKE', AT, 5, 5, 0.2)).toEqual([]);
  });
});
