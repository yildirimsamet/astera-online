import { describe, expect, it } from 'vitest';
import { CAPSULE_TYPES, type CapsuleType } from '@astera/rules/base2d';
import type { SiegeZone } from '@astera/rules/siege2d';
import { CapsuleWatcher, mendFields, zoneBites, zoneLeft } from '../src/v2base/battleView.js';
import { battleCues } from '../src/v2base/battleSound.js';
import { flashesOf } from '../src/v2base/battleLight.js';
import { DROP_S, motesOf, shakeOf } from '../src/v2base/siegeFx.js';
import { FX_ART } from '../src/v2base/siegeFxArt.generated.js';
import type { SiegeMoment, UnitSprite } from '../src/v2base/siegeView.js';

/**
 * Faz 5 step 5.8b (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md §3.4; owner 2026-12-16: "Şuanda basit kalmışlar.
 * Oyuncuya geçen his sıfır"): every capsule gets three beats — the throw (it flies from the fleet and lands), the zone
 * (what lives in it, and how long it has left) and the bite (what it does to the ships and guns it touches) — and a sound.
 */
const zone = (capsule: CapsuleType, over: Partial<SiegeZone> = {}): SiegeZone =>
  ({ id: 1, capsule, x: 20, y: 20, radius: 3, startTick: 30, endTick: 270, nextBoltTick: 0, boltsLeft: 0, ...over });
const ship = (idx: number, x: number, y: number, team: 'ATTACK' | 'DEFENSE' = 'ATTACK'): UnitSprite =>
  ({ idx, ship: 'SWARM', team, x, y, health: 1, faded: false });
const none = (): undefined => undefined;

describe('the throw', () => {
  it('a new capsule flies from the nearest of my ships to where it was thrown, once', () => {
    const watch = new CapsuleWatcher();
    const ships = [ship(0, 5, 5), ship(1, 18, 26), ship(2, 21, 21, 'DEFENSE')];
    const drop = watch.observe([zone('RAGE')], ships);
    expect(drop).toEqual([{ kind: 'DROP', by: 'RAGE', from: 1, x0: 18, y0: 26, x1: 20, y1: 20, flight: DROP_S }]);
    expect(watch.observe([zone('RAGE')], ships)).toEqual([]);
  });

  it('with none of my ships left it falls from the sky straight down', () => {
    const [drop] = new CapsuleWatcher().observe([zone('SMOKE')], [ship(2, 21, 21, 'DEFENSE')]);
    expect(drop).toMatchObject({ kind: 'DROP', by: 'SMOKE', x0: 20, y0: 20, x1: 20, y1: 20 });
    expect(drop?.from).toBeUndefined();
  });

  it('a zone is known by what and where it is, not by its place in the list (field zones are renumbered)', () => {
    const watch = new CapsuleWatcher();
    watch.observe([zone('MEND', { id: 10_000 }), zone('RAGE', { id: 10_001, x: 30 })], []);
    expect(watch.observe([zone('RAGE', { id: 10_000, x: 30 })], [])).toEqual([]);
    expect(watch.observe([zone('RAGE', { id: 10_000, x: 30 }), zone('RAGE', { id: 10_001, x: 30, startTick: 90 })], [])).toHaveLength(1);
  });

  it('each Plasma bolt strikes as its own beat, at the zone', () => {
    const watch = new CapsuleWatcher();
    const first = watch.observe([zone('PLASMA', { boltsLeft: 2 })], []);
    expect(first.map((m) => m.kind)).toEqual(['DROP', 'BOLT']);
    expect(watch.observe([zone('PLASMA', { boltsLeft: 2 })], [])).toEqual([]);
    expect(watch.observe([zone('PLASMA', { boltsLeft: 1 })], [])).toEqual([{ kind: 'BOLT', by: 'PLASMA', x0: 20, y0: 20, x1: 20, y1: 20 }]);
  });

  it('every capsule draws its own landing, after the flight, with pictures from the sheet', () => {
    const looks = new Set<string>();
    for (const capsule of CAPSULE_TYPES) {
      const motes = motesOf({ kind: 'DROP', by: capsule, from: 1, x0: 18, y0: 26, x1: 20, y1: 20, flight: DROP_S }, none);
      expect(motes.length, capsule).toBeGreaterThan(2);
      for (const m of motes) {
        expect(Object.keys(FX_ART), capsule).toContain(m.art);
        expect(m.life, capsule).toBeGreaterThan(0.03);
        expect(m.life, capsule).toBeLessThan(9);
      }
      // Something lands where it was thrown, after the flight. Plasma's first bolt strikes on the throw (the rules'
      // `nextBolt` is the throw's tick), so its mark is painted at once.
      const lands = capsule === 'PLASMA' ? 0 : DROP_S - 1e-9;
      expect(motes.some((m) => m.delay >= lands && Math.hypot(m.from[0] - 20, m.from[1] - 20) < 0.5), capsule).toBe(true);
      looks.add(motes.filter((m) => m.delay >= lands).map((m) => m.art).sort().join());
    }
    // The two mends may share a landing; every other capsule reads as itself.
    expect(looks.size).toBeGreaterThanOrEqual(CAPSULE_TYPES.length - 1);
  });

  it('a capsule thrown from a ship flies there; a Plasma strike comes down from orbit', () => {
    const thrown = motesOf({ kind: 'DROP', by: 'RAGE', from: 1, x0: 18, y0: 26, x1: 20, y1: 20, flight: DROP_S }, none);
    expect(thrown.some((m) => m.delay === 0 && m.from[0] === 18 && m.from[1] === 26 && m.to[0] === 20 && m.to[1] === 20)).toBe(true);
    const bolt = motesOf({ kind: 'BOLT', by: 'PLASMA', x0: 20, y0: 20, x1: 20, y1: 20 }, none);
    expect(bolt.some((m) => m.from[2] > 6 && m.to[2] < 0.5)).toBe(true);
  });

  it('a Breaker and a Plasma bolt shake the view; a mend does not', () => {
    expect(shakeOf({ kind: 'DROP', by: 'BREAKER', x0: 0, y0: 0, x1: 0, y1: 0 })).toBeGreaterThan(0);
    expect(shakeOf({ kind: 'BOLT', by: 'PLASMA', x0: 0, y0: 0, x1: 0, y1: 0 })).toBeGreaterThan(0);
    expect(shakeOf({ kind: 'DROP', by: 'MEND', x0: 0, y0: 0, x1: 0, y1: 0 })).toBe(0);
  });

  it('a landing lights the deck where it lands, once it lands; a bolt at once', () => {
    const [lit] = flashesOf({ kind: 'DROP', by: 'BREAKER', x0: 18, y0: 26, x1: 20, y1: 20, flight: DROP_S }, none);
    expect(lit).toMatchObject({ x: 20, y: 20, delay: DROP_S });
    expect(flashesOf({ kind: 'BOLT', by: 'PLASMA', x0: 20, y0: 20, x1: 20, y1: 20 }, none)[0]).toMatchObject({ x: 20, y: 20, delay: 0 });
  });
});

describe('the sound', () => {
  /** Every place in the middle of the screen. */
  const middle = () => 0;
  const drop = (by: CapsuleType): SiegeMoment => ({ kind: 'DROP', by, x0: 21, y0: 21, x1: 21, y1: 21, flight: DROP_S });

  it('each capsule lands with its own sound; the free mend is the mend, softer', () => {
    const cue = (by: CapsuleType) => battleCues([drop(by)], middle)[0];
    expect(['RAGE', 'MEND', 'BLIGHT', 'BREAKER', 'SMOKE'].map((c) => cue(c as CapsuleType)?.cue)).toEqual(['capRage', 'capMend', 'capBlight', 'capBreaker', 'capSmoke']);
    expect(cue('FIELD_MEND')?.cue).toBe('capMend');
    expect(cue('FIELD_MEND')!.gain).toBeLessThan(cue('MEND')!.gain);
    // Plasma's sound is its bolts.
    expect(battleCues([drop('PLASMA')], middle)).toEqual([]);
    expect(battleCues([{ kind: 'BOLT', by: 'PLASMA', x0: 21, y0: 21, x1: 21, y1: 21 }], middle)[0]?.cue).toBe('capPlasma');
  });

  it('a capsule the player threw is heard over the guns', () => {
    const cues = battleCues([drop('RAGE'), { kind: 'SHOT', by: 'BASTION', x0: 1, y0: 1, x1: 2, y1: 2 }, { kind: 'BLOW', by: 'SWARM', x0: 1, y0: 1, x1: 2, y1: 2 },
      { kind: 'HIT', by: 'ALLOY_STORAGE', x0: 1, y0: 1, x1: 2, y1: 2 }, { kind: 'BLOW', by: 'SNIPER', x0: 1, y0: 1, x1: 2, y1: 2 }], middle);
    expect(cues[0]?.cue).toBe('capRage');
  });
});

describe('the zone', () => {
  it('what it has left: all at the start, none at the end, never outside 0–1', () => {
    const z = zone('RAGE');
    expect(zoneLeft(z, 30)).toBe(1);
    expect(zoneLeft(z, 150)).toBeCloseTo(0.5, 6);
    expect(zoneLeft(z, 270)).toBe(0);
    expect(zoneLeft(z, 400)).toBe(0);
    expect(zoneLeft(z, 0)).toBe(1);
    expect(zoneLeft(zone('BREAKER', { endTick: 30 }), 30)).toBe(0);
  });
});

describe('the bite', () => {
  const ships = [ship(0, 20, 21), ship(1, 30, 30), ship(2, 21, 20, 'DEFENSE'), ship(3, 22.5, 21)];

  it('Rage touches my ships inside; Blight the enemy ships inside; the mends (their own field), Smoke, Plasma and Breaker none', () => {
    expect(zoneBites([zone('RAGE')], ships, []).map((b) => b.idx)).toEqual([0, 3]);
    expect(zoneBites([zone('BLIGHT')], ships, []).map((b) => b.idx)).toEqual([2]);
    for (const c of ['MEND', 'FIELD_MEND', 'SMOKE', 'PLASMA', 'BREAKER'] as const) expect(zoneBites([zone(c)], ships, [])).toEqual([]);
  });

  it('Blight bites the guns it reaches any part of (owner 2026-12-16: "Kuşatmada toplara etki etsin")', () => {
    const guns = [{ x: 22, y: 19, w: 2, h: 2, cx: 23, cy: 20 }, { x: 30, y: 30, w: 2, h: 2, cx: 31, cy: 31 }];
    expect(zoneBites([zone('BLIGHT')], [], guns)).toEqual([{ capsule: 'BLIGHT', x: 23, y: 20 }]);
  });

  it('a ship in two zones is bitten by each, with where it is', () => {
    const bites = zoneBites([zone('RAGE'), zone('RAGE', { id: 2 })], [ship(0, 20, 20)], []);
    expect(bites).toEqual([{ capsule: 'RAGE', idx: 0, x: 20, y: 20 }, { capsule: 'RAGE', idx: 0, x: 20, y: 20 }]);
  });
});

describe('the open repair fields', () => {
  const at = (tick: number) => () => tick;
  const drawn = [{ ...ship(0, 20, 21), h: 2.4, health: 0.5 }, { ...ship(1, 30, 30), health: 0.5 }, { ...ship(2, 21, 20, 'DEFENSE'), health: 0.5 }];

  it('opens once the canister is down, with my ships inside where they are drawn', () => {
    expect(mendFields([zone('MEND')], at(30), {}, drawn)).toEqual([]);
    const [f, ...rest] = mendFields([zone('MEND')], at(90), {}, drawn);
    expect(rest).toEqual([]);
    expect(f).toMatchObject({ x: 20, y: 20, radius: 3, rate: 5, left: 6 });
    expect(f!.open).toBeCloseTo(2 - DROP_S, 6);
    expect(f!.hulls).toEqual([{ idx: 0, ship: drawn[0]!.ship, x: 20, y: 21, h: 2.4 }]);
  });

  it('no plate flies to a ship with nothing to mend', () => {
    const hurt = { ...ship(0, 20, 21), health: 0.4 }, whole = { ...ship(1, 21, 20), health: 1 };
    expect(mendFields([zone('MEND')], at(90), {}, [hurt, whole])[0]!.hulls.map((u) => u.idx)).toEqual([0]);
  });

  it('the free one heals what my research makes it heal; only the mends are repair fields', () => {
    expect(mendFields([zone('FIELD_MEND')], at(90), {}, drawn)[0]!.rate).toBe(2);
    expect(mendFields([zone('FIELD_MEND')], at(90), { fieldMend: 5 }, drawn)[0]!.rate).toBe(5);
    expect(mendFields([zone('RAGE'), zone('BLIGHT')], at(90), {}, drawn)).toEqual([]);
  });
});
