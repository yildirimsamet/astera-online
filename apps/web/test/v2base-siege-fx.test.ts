import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { TEAM_MARK, shipLook } from '../src/v2base/shipLook.js';
import { FX_ART } from '../src/v2base/siegeFxArt.generated.js';
import { JET_FLICKER_RATE, RAGE_JET, forwardPace, jetsOf } from '../src/v2base/exhaust.js';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';
import { KIT_SHIPS } from '../src/v2base/kitModels.js';
import { SHELL_RADIUS } from '@astera/rules/siege2d';
import { LAND } from '../src/v2base/moonLand.js';
import { MEND_FLOW_S, SHIP_H, fireOf, mendMotes, moteAt, motesOf, ruinMotes, shakeOf, statusMotes, wellMotes, TEAR_ART, WELL_S, type Mote, type Place } from '../src/v2base/siegeFx.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * THE BATTLE'S EFFECTS (owner 2026-12-03, 7–8: "filo çıkarması yaptığını basit ama etkili efekt ile hissetmeli…
 * ışınlı, alevli efektleri gemilerin savaşında kullan"). What each moment draws: which picture of the sheet, where,
 * for how long.
 */
const none = (): Place | undefined => undefined;
const channels = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** Orange to red: a strong red, less green, little blue. */
const fiery = (hex: string): boolean => { const [r, g, b] = channels(hex); return r >= 0xe0 && g < r - 0x40 && b < g; };
const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'BLOW', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 13, y1: 14, ...over });
const look = (m: readonly Mote[]) => m.map((x) => `${x.art}:${x.color}`).sort().join('|');
const DEFENSES = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'];
/** Dust kicked off the floor (fx-lab 2026-12-15): puffs that start on the ground and roll outward, after `after` s. */
const rolls = (motes: readonly Mote[], after = -1): Mote[] => motes.filter((m) => {
  if (m.art !== 'SMOKE' || m.from[2] > 0.2 || m.delay <= after) return false;
  return Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) > 0.1;
});

describe('a ship lost beside the deck', () => {
  it('its burning rest and the scorch it leaves lie on what is under them: the sunken road, not the air over it', () => {
    const scorch = (x0: number, y0: number): Mote => motesOf(moment({ kind: 'LOSS', by: 'SWARM', x0, y0 }), () => undefined).find((m) => m.ground)!;
    expect(scorch(21, 10).from[2]).toBeCloseTo(0.07, 6);
    expect(scorch(10, 60).from[2]).toBeCloseTo(0.07, 6);
    expect(scorch(8, 43.2).from[2]).toBeCloseTo(LAND.level + 0.07, 6);
  });
});

describe('v2 battle effects', () => {
  it('every ship type strikes with a look of its own', () => {
    const looks = SHIP_TYPES.filter((s) => s !== 'REPAIR').map((by) => look(motesOf(moment({ by }), none)));
    expect(new Set(looks).size).toBe(looks.length);
    for (const l of looks) expect(l).not.toBe('');
  });

  it('fires from its nose in our colour, and its hit is built of several layers as it lands (H5, H6; owner 2026-12-06 GF-15)', () => {
    const colours = new Set<string>();
    for (const by of SHIP_TYPES.filter((t) => t !== 'REPAIR')) {
      const motes = motesOf(moment({ by }), none);
      const flight = motes.find((m) => m.to[0] === 13 && m.to[1] === 14 && m.from[0] !== 13)!;
      expect(flight, by).toBeDefined();
      colours.add(flight.color);
      // Ahead of the hull's middle, towards the target.
      expect(flight.from[0], by).toBeGreaterThan(10);
      expect(flight.from[1], by).toBeGreaterThan(10);
      const lands = flight.reach === 'BEAM' ? flight.delay : flight.delay + flight.life;
      const hits = motes.filter((m) => m.from[0] === 13 && m.from[1] === 14 && !m.ground);
      // A flash and the bits thrown off at least; no more piled on one blow (owner 2026-12-06: read by eye).
      expect(new Set(hits.map((m) => m.art)).size, by).toBeGreaterThanOrEqual(2);
      expect(hits.some((m) => m.art === 'STREAK' && m.to[0] !== m.from[0]), `${by} throws bits off`).toBe(true);
      for (const hit of hits) expect(hit.delay, by).toBeGreaterThanOrEqual(Math.min(lands, 0.3) - 0.2);
      expect(motes.length, by).toBeLessThanOrEqual(14);
    }
    // Gerekli yerde gerekli renk (owner 2026-12-06): one tone says "ours", violet says control; never a rainbow. The
    // Bomber's bomb is fire, whoever drops it (owner 2026-12-15: "Bombardıman yani alev, ateş").
    expect(colours.size).toBe(3);
    const bomb = motesOf(moment({ by: 'BOMBER' }), none).find((m) => m.to[0] === 13 && m.from[0] !== 13)!;
    expect(fiery(bomb.color), bomb.color).toBe(true);
    expect(motesOf(moment({ kind: 'SHOT', by: 'BOMBER' }), none).find((m) => m.art === bomb.art)!.color).toBe(bomb.color);
    const control = motesOf(moment({ by: 'EMP' }), none).find((m) => m.to[0] === 13 && m.from[0] !== 13)!.color;
    expect(motesOf(moment({ by: 'VORTEX' }), none).find((m) => m.to[0] === 13 && m.from[0] !== 13)!.color).toBe(control);
    const ours = motesOf(moment({ by: 'SNIPER' }), none).find((m) => m.to[0] === 13 && m.from[0] !== 13)!.color;
    expect(new Set(['SWARM', 'HUNTER', 'ASSASSIN', 'LANCER'].map((by) => motesOf(moment({ by }), none).find((m) => m.to[0] === 13 && m.from[0] !== 13)!.color))).toEqual(new Set([ours]));
    // Theirs all one warm tone, whatever fires it (the mortar's shell is a dark iron body, not a light).
    const theirs = new Set(DEFENSES.filter((by) => by !== 'MORTAR').flatMap((by) => motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none)
      .filter((m) => m.to[0] === 13 && m.from[0] !== 13).map((m) => m.color)));
    expect(theirs.size, [...theirs].join(' ')).toBe(1);
  });

  it('a ship flies clear over the walls, and one lost comes down burning (H6, H7)', () => {
    expect(SHIP_H).toBeGreaterThan(1.8);
    const motes = motesOf(moment({ kind: 'LOSS', by: 'SNIPER', from: 3 }), none);
    expect(motes.some((m) => m.from[2] >= SHIP_H && m.to[2] < 0.5 && m.life > 0.3)).toBe(true);
    expect(rolls(motes, 0.3).length).toBeGreaterThanOrEqual(5);
  });

  it('a ship in stealth burns no flames: its engines would give it away (owner 2026-12-09 M2, as the Yarık\'s cloak)', () => {
    expect(jetsOf({ idx: 0, ship: 'ASSASSIN', x: 10, y: 10, faded: true }, 0, 3, 1)).toEqual([]);
    expect(jetsOf({ idx: 0, ship: 'ASSASSIN', x: 10, y: 10, faded: false }, 0, 3, 1).length).toBeGreaterThan(0);
  });

  it('burns red-violet while a Rage capsule drives it (savaş okunabilirliği R5)', () => {
    const plain = jetsOf({ idx: 0, ship: 'HUNTER', x: 10, y: 10 }, 0, 3, 1);
    const raged = jetsOf({ idx: 0, ship: 'HUNTER', x: 10, y: 10, raged: true }, 0, 3, 1);
    expect(raged.every((j) => j.color === RAGE_JET)).toBe(true);
    expect(plain.some((j) => j.color === RAGE_JET)).toBe(false);
  });

  it('its engines burn behind it: longer the faster it goes, never still, at half the old flicker speed (H6, owner 2026-12-14)', () => {
    expect(JET_FLICKER_RATE).toBeCloseTo(4, 6);   // calmed further with the renewed hulls (e954341d)
    const still = jetsOf({ idx: 0, ship: 'SWARM', x: 10, y: 10 }, 0, 0, 1);
    const fast = jetsOf({ idx: 0, ship: 'SWARM', x: 10, y: 10 }, 0, 3, 1);
    expect(still.length).toBeGreaterThan(0);
    // Yaw 0 flies down +y: the flame is at its −y end.
    for (const j of fast) { expect(j.y).toBeLessThan(10); expect(j.length).toBeGreaterThan(still[0]!.length); }
    expect(jetsOf({ idx: 0, ship: 'SWARM', x: 10, y: 10 }, 0, 3, 1.03)[0]!.length).not.toBe(fast[0]!.length);
    // At half speed (15.5 rad/s), max length change over 0.01 s stays calm compared to the old 31 rad/s jitter.
    let maxStep = 0;
    let prev = jetsOf({ idx: 0, ship: 'SWARM', x: 10, y: 10 }, 0, 3, 0)[0]!.length;
    for (let i = 1; i <= 100; i++) {
      const cur = jetsOf({ idx: 0, ship: 'SWARM', x: 10, y: 10 }, 0, 3, i * 0.01)[0]!.length;
      maxStep = Math.max(maxStep, Math.abs(cur - prev) / prev);
      prev = cur;
    }
    expect(maxStep).toBeLessThan(0.06);
  });

  it('an engine burns in its side\'s colour in battle and in its hull\'s own at the base, and stays short (owner 2026-12-22, G-02)', () => {
    for (const ship of SHIP_TYPES) {
      const ours = jetsOf({ idx: 0, ship, x: 0, y: 0, team: 'ATTACK' }, 0, 4, 0);
      const theirs = jetsOf({ idx: 0, ship, x: 0, y: 0, team: 'DEFENSE' }, 0, 4, 0);
      const drive = FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]].trail.color;
      expect(new Set(ours.map((j) => j.color)), ship).toEqual(new Set([TEAM_MARK.ATTACK]));
      expect(new Set(theirs.map((j) => j.color)), ship).toEqual(new Set([TEAM_MARK.DEFENSE]));
      expect(new Set(jetsOf({ idx: 0, ship, x: 0, y: 0 }, 0, 4, 0).map((j) => j.color)), ship).toEqual(new Set([drive]));
      // Flat out, a flame is shorter than its hull.
      for (const j of ours) expect(j.length, ship).toBeLessThan(shipLook(ship) * 0.75);
    }
  });

  it('each hull burns from its own nozzles (2026-12-15 hulls, read off their sterns): that many jets, on its stern', () => {
    const NOZZLES = { SWARM: 2, HUNTER: 2, BULWARK: 4, SHIELD: 4, REPAIR: 2, SNIPER: 4, BOMBER: 3, ASSASSIN: 1, LANCER: 2, SHREDDER: 2, GUARDIAN: 3 } as const;
    for (const [ship, count] of Object.entries(NOZZLES) as [keyof typeof NOZZLES, number][]) {
      const size = shipLook(ship);
      const jets = jetsOf({ idx: 0, ship, x: 10, y: 10 }, 0, 0, 0);
      expect(jets, ship).toHaveLength(count);
      for (const j of jets) {
        // nose along +y: the nozzle sits behind the middle, inside the hull's half-length, not past its tail
        expect(10 - j.y, ship).toBeGreaterThan(size * 0.38);
        expect(10 - j.y, ship).toBeLessThan(size * 0.5);
        expect(Math.abs(j.x - 10), ship).toBeLessThan(size * 0.26);
      }
    }
  });

  it('a jet starts behind its hull at the hull\'s height', () => {
    const jets = jetsOf({ idx: 0, ship: 'SHIELD', x: 10, y: 10, h: 3.3 }, Math.PI / 2, 2, 0);
    expect(jets.length).toBeGreaterThan(0);
    for (const j of jets) { expect(j.h).toBe(3.3); expect(j.x).toBeLessThan(10); }
    expect(jetsOf({ idx: 0, ship: 'SHIELD', x: 10, y: 10 }, 0, 2, 0)[0]!.h).toBe(SHIP_H);
  });

  it('only going the way its nose points makes the engines streak: shoved aside or back in a crowd it only idles (owner 2026-12-05)', () => {
    // Yaw 0 flies down +y.
    expect(forwardPace(0, 0.05, 0, 1 / 60)).toBeCloseTo(3, 5);
    expect(forwardPace(0.05, 0, 0, 1 / 60)).toBeCloseTo(0, 5);
    expect(forwardPace(0, -0.05, 0, 1 / 60)).toBe(0);
    expect(forwardPace(0, 0.05, 0, 0)).toBe(0);
  });

  it('a ship lost detonates hard, not a soft puff: a white flash, a covering fireball, black smoke rising, hot shards thrown (owner 2026-12-05)', () => {
    const motes = motesOf(moment({ kind: 'LOSS', by: 'SHIELD', from: 3 }), none);
    // One rendered death (savaş kalbi B1 E1): its first frames are the reactor's spiked white flash, then the fireball.
    const fire = motes.filter((m) => m.art === 'DEATH');
    expect(fire.length).toBe(1);
    expect(fire[0]!.play).toBe(true);
    expect(fire[0]!.delay).toBeLessThanOrEqual(0.02);
    for (const m of fire) expect(m.glow).toBeLessThanOrEqual(0.15);
    // The rolling fireball only ever burns inside the core, after it (fx-lab 2026-12-15), never on its own.
    for (const m of motes.filter((x) => x.art === 'BOOM')) expect(m.delay).toBeGreaterThan(fire[0]!.delay);
    // Soot rises from the blast in the air; the floor's dust (`rolls`) is the wreck's, apart.
    const soot = motes.filter((m) => m.art === 'SMOKE' && m.glow === 0 && m.from[2] > 0.2);
    expect(soot.length).toBeGreaterThan(0);
    for (const m of soot) { expect(m.to[2]).toBeGreaterThan(m.from[2]); expect(parseInt(m.color.slice(1, 3), 16)).toBeLessThan(0x40); }
    expect(motes.filter((m) => m.art === 'STREAK').length).toBeGreaterThanOrEqual(5);
  });

  it('every defense fires with a look of its own', () => {
    const looks = DEFENSES.map((by) => look(motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none)));
    expect(new Set(looks).size).toBe(looks.length);
  });

  it('a shot starts at the gun and its impact comes when it arrives, at the target', () => {
    for (const by of [...DEFENSES]) {
      const motes = motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none);
      const flight = motes.find((m) => m.to[0] === 13 && m.to[1] === 14 && m.from[0] === 10);
      expect(flight, by).toBeDefined();
      const hits = motes.filter((m) => m.from[0] === 13 && m.from[1] === 14 && !m.ground);
      // a mortar's burst is told as its shell comes down (v2base-siege-moments)
      if (by !== 'MORTAR') expect(hits.length, by).toBeGreaterThan(0);
      for (const hit of hits) expect(hit.delay, by).toBeGreaterThanOrEqual(flight!.reach === 'BEAM' ? 0 : flight!.delay + flight!.life - 1e-9);
    }
  });

  it('the Mortar lobs its shell, marks the landing ring on the ground, and bursts where it lands', () => {
    const motes = motesOf(moment({ kind: 'SHOT', by: 'MORTAR', id: 'g', flight: 0.5 }), none);
    expect(motes.some((m) => m.lob > 1)).toBe(true);
    expect(motes.some((m) => m.art === 'BOOM')).toBe(false);
    expect(motes.some((m) => m.art === 'RING' && m.ground && m.from[0] === 13 && m.from[1] === 14 && m.life === 0.5)).toBe(true);
    expect(motesOf(moment({ kind: 'BURST', by: 'MORTAR', reach: 1.5 }), none).some((m) => m.art === 'BOOM' && m.from[0] === 13)).toBe(true);
  });

  it('shoots from and at the ships where they are drawn, not where the battle stacks them', () => {
    const place = (idx: number): Place | undefined => (idx === 4 ? { x: 1, y: 2, h: SHIP_H, yaw: 0, width: 2 } : idx === 7 ? { x: 20, y: 21, h: SHIP_H, yaw: 0, width: 2 } : undefined);
    const motes = motesOf(moment({ kind: 'SHOT', by: 'SNIPER', from: 4, to: 7 }), place);
    expect(motes.some((m) => Math.hypot(m.from[0] - 1, m.from[1] - 2) < 1)).toBe(true);
    expect(motes.some((m) => m.from[0] === 20 && m.from[1] === 21)).toBe(true);
  });

  /** Owner 2026-12-24: a look has its own engines; its flames leave them, not where the plain hull's were. */
  it('burns at the engines of the look a ship wears', () => {
    const at = (ship: 'BOMBER' | 'SNIPER', skin?: 'ship-skull' | 'ship-red-dragon') => jetsOf({ idx: 0, ship, x: 0, y: 0 }, 0, 0, 0, skin);
    expect(at('BOMBER')).toHaveLength(3);
    const skull = at('BOMBER', 'ship-skull');
    expect(skull).toHaveLength(2);
    expect(skull[0]!.x).toBeCloseTo(-skull[1]!.x);
    expect(skull[0]!.y).toBeLessThan(0);
    expect(at('SNIPER', 'ship-red-dragon').map((j) => Math.abs(j.x))).toEqual([0]);
  });

  /** Owner 2026-12-16: the dragon-skinned Sniper's shot is "ışın değil alev": a stream of fire, not the rail. */
  it('a Sniper in the dragon skin breathes a stream of fire from its mouth to the target instead of the rail', () => {
    const place = (fire: boolean) => (idx: number): Place | undefined =>
      (idx === 4 ? { x: 1, y: 2, h: SHIP_H, yaw: 0, width: 2, ...(fire ? { fire: true } : {}) } : idx === 7 ? { x: 9, y: 2, h: SHIP_H, yaw: 0, width: 2 } : undefined);
    for (const kind of ['BLOW', 'SHOT'] as const) {
      const rail = motesOf(moment({ kind, by: 'SNIPER', from: 4, to: 7 }), place(false));
      expect(rail.some((m) => m.art === 'RAIL')).toBe(true);
      const fire = motesOf(moment({ kind, by: 'SNIPER', from: 4, to: 7 }), place(true));
      expect(fire.some((m) => m.art === 'RAIL' || m.art === 'LINE')).toBe(false);
      // A stream: several burning puffs leave the mouth one after another, swelling as they fly to the target.
      const stream = fire.filter((m) => m.heat && m.from[0] < 5 && m.to[0] > 5);
      expect(stream.length).toBeGreaterThanOrEqual(5);
      expect(new Set(stream.map((m) => m.delay)).size).toBe(stream.length);
      for (const m of stream) expect(m.size[1]).toBeGreaterThan(m.size[0]);
      expect(stream.every((m) => fiery(m.color))).toBe(true);
      // and it lands: the target burns
      expect(fire.some((m) => m.from[0] === 9 && m.heat)).toBe(true);
    }
  });

  it('a Repair ship’s touch is green and never a weapon', () => {
    const motes = motesOf(moment({ kind: 'HEAL', by: 'REPAIR', from: 0, to: 1 }), none);
    expect(motes.some((m) => m.art === 'PLUS')).toBe(true);
    expect(motes.some((m) => m.art === 'BOOM' || m.art === 'SPARK')).toBe(false);
  });

  it('a ship dropped stirs the ground where it comes down, as it touches down', () => {
    const motes = motesOf(moment({ kind: 'LAND', by: 'SHIELD', from: 2 }), none);
    expect(rolls(motes, 0).length).toBeGreaterThanOrEqual(5);
  });

  it('a Swarm lands as one, not as five clouds', () => {
    const all = [0, 1, 2, 3, 4].flatMap((from) => motesOf(moment({ kind: 'LAND', by: 'SWARM', from, x0: 8, y0: 8 }), none));
    const one = motesOf(moment({ kind: 'LAND', by: 'SHIELD', from: 0 }), none);
    expect(all.length).toBeLessThanOrEqual(one.length * 5);
    expect(Math.max(...all.map((m) => m.size[1]))).toBeLessThan(Math.max(...one.map((m) => m.size[1])));
  });

  it('a fall bursts, rolls dust over the ground and leaves a cracked floor for a while; a bigger building a bigger one', () => {
    const small = motesOf(moment({ kind: 'FALL', by: 'ARC_PYLON', id: 'a', size: 2 }), none);
    const big = motesOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER', id: 'c', size: 4 }), none);
    for (const art of ['BOOM', 'CRACK'] as const) expect(small.some((m) => m.art === art), art).toBe(true);
    expect(rolls(small).length).toBeGreaterThanOrEqual(5);
    expect(small.find((m) => m.art === 'CRACK')!.life).toBeGreaterThan(3);
    expect(big.find((m) => m.art === 'BOOM')!.size[1]).toBeGreaterThan(small.find((m) => m.art === 'BOOM')!.size[1]);
  });

  it('only a fall and a big trap shake the view, and the Command Center shakes it most', () => {
    expect(shakeOf(moment({ kind: 'BLOW' }))).toBe(0);
    expect(shakeOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER' }))).toBeGreaterThan(shakeOf(moment({ kind: 'FALL', by: 'BASTION' })));
    expect(shakeOf(moment({ kind: 'TRAP', by: 'EMP_TRAP' }))).toBeGreaterThan(0);
  });

  it('a Shield\'s barrier breaking and a Lancer\'s lance shake it a little; a plain shot or a loss never (review C6, GF-05)', () => {
    expect(shakeOf(moment({ kind: 'SHATTER', by: 'SHIELD' }))).toBeGreaterThan(0);
    expect(shakeOf(moment({ kind: 'SHOT', by: 'LANCER', through: [{ x: 1, y: 1, delay: 0.1 }] }))).toBeGreaterThan(0);
    expect(shakeOf(moment({ kind: 'SHOT', by: 'LANCER', through: [{ x: 1, y: 1, delay: 0.1 }] }))).toBeLessThan(shakeOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER' })));
    expect(shakeOf(moment({ kind: 'SHOT', by: 'HUNTER' }))).toBe(0);
    expect(shakeOf(moment({ kind: 'LOSS', by: 'BULWARK' }))).toBe(0);
  });

  it('a hit that no round made draws nothing of its own (the trap or the capsule already did)', () => {
    expect(motesOf(moment({ kind: 'HIT', id: 'b' }), none)).toEqual([]);
  });

  // Owner 2026-12-05: aggressive, not cute. The ships were doubled; the shots and hits lose their twinkles.
  it('no blow, shot or loss uses a soft twinkle (owner 2026-12-05: aggressive, not cute)', () => {
    const soft: string[] = ['STAR', 'PETALS', 'GLINT'];
    const drawn = [
      ...SHIP_TYPES.flatMap((by) => [motesOf(moment({ kind: 'BLOW', by }), none), motesOf(moment({ kind: 'LOSS', by, from: 3 }), none)]),
      ...DEFENSES.map((by) => motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none)),
    ];
    for (const motes of drawn) for (const m of motes) expect(soft, m.art).not.toContain(m.art);
  });

  it('a gun blasts at its muzzle, along the shot', () => {
    const shooters = [
      ...['SWARM', 'SNIPER', 'HUNTER', 'LANCER', 'GUARDIAN', 'SHIELD'].map((by) => ({ by, motes: motesOf(moment({ kind: 'BLOW', by }), none) })),
      ...['BASTION', 'HARPOON', 'THORN'].map((by) => ({ by, motes: motesOf(moment({ kind: 'SHOT', by, id: 'g' }), none) })),
    ];
    for (const { by, motes } of shooters) {
      const blasts = motes.filter((m) => m.art === 'MUZZLE' && m.reach === 'BEAM' && m.life <= 0.1);
      expect(blasts.length, by).toBeGreaterThan(0);
      for (const m of blasts) {
        expect(Math.hypot(m.from[0] - 10, m.from[1] - 10), by).toBeLessThan(Math.hypot(m.from[0] - 13, m.from[1] - 14));
        expect(Math.hypot(m.to[0] - 10, m.to[1] - 10), by).toBeGreaterThan(Math.hypot(m.from[0] - 10, m.from[1] - 10));
      }
    }
  });

  it('a round striking metal flashes hard and throws hot sparks', () => {
    for (const by of ['SWARM', 'SNIPER', 'HUNTER', 'LANCER', 'GUARDIAN', 'SHIELD', 'BOMBER', 'ASSASSIN']) {
      const atTarget = motesOf(moment({ kind: 'BLOW', by }), none).filter((m) => Math.abs(m.from[0] - 13) < 0.01 && Math.abs(m.from[1] - 14) < 0.01);
      // The rendered hull hit (B1 E2): a hard pop on its first frames, dying fast.
      expect(atTarget.some((m) => m.art === 'HULL' && m.play && m.life <= 0.4 && m.heat), `${by} flash`).toBe(true);
      expect(atTarget.filter((m) => m.art === 'STREAK').length, `${by} sparks`).toBeGreaterThanOrEqual(3);
    }
  });

  it('a lost ship’s fireball matches its hull', () => {
    const biggest = (by: string) => Math.max(...motesOf(moment({ kind: 'LOSS', by, from: 3 }), none).filter((m) => m.art === 'DEATH').map((m) => m.size[1]));
    expect(biggest('SHIELD')).toBeGreaterThan(2.1);
    expect(biggest('SHIELD')).toBeLessThan(2.7);
    expect(biggest('SWARM')).toBeLessThan(biggest('SHIELD') / 2);
  });

  it('a ship fires from its nose, a hit lands on the ship it strikes at that ship\'s height (owner 2026-12-05)', () => {
    const place = (idx: number): Place | undefined => (idx === 0 ? { x: 10, y: 10, h: 3, yaw: Math.PI / 2, width: 4 } : idx === 1 ? { x: 13, y: 14, h: 2.2, yaw: 0, width: 3 } : undefined);
    const motes = motesOf(moment({ by: 'SNIPER', from: 0, to: 1 }), place);
    const first = motes.find((m) => m.art === 'MUZZLE') ?? motes[0]!;
    expect(first.from[0]).toBeCloseTo(11.68, 1);
    expect(first.from[1]).toBeCloseTo(10, 1);
    expect(first.from[2]).toBeCloseTo(3, 1);
    const onShip = motes.filter((m) => m.from[0] === 13 && m.from[1] === 14);
    expect(onShip.length).toBeGreaterThan(0);
    for (const m of onShip) expect(m.from[2]).toBeCloseTo(2.2, 5);
  });

  it('a ship\'s muzzle blast is a third of its drawn hull width long, so it reads at the nose (owner 2026-12-05)', () => {
    const place = (idx: number): Place | undefined => (idx === 0 ? { x: 10, y: 10, h: 3, yaw: Math.PI / 2, width: 4 } : undefined);
    for (const by of ['SWARM', 'SNIPER', 'HUNTER', 'LANCER', 'GUARDIAN', 'SHIELD'] as const) {
      const blast = motesOf(moment({ by, from: 0 }), place).find((m) => m.art === 'MUZZLE')!;
      expect(Math.hypot(blast.to[0] - blast.from[0], blast.to[1] - blast.from[1]), by).toBeCloseTo(1.28, 1);
    }
  });

  it('a Swarm drone\'s muzzle blast has a floor of 0.9 tiles, so it reads (owner 2026-12-05)', () => {
    const place = (idx: number): Place | undefined => (idx === 0 ? { x: 10, y: 10, h: 3, yaw: Math.PI / 2, width: 2.25 } : undefined);
    const blast = motesOf(moment({ by: 'SWARM', from: 0 }), place).find((m) => m.art === 'MUZZLE')!;
    expect(Math.hypot(blast.to[0] - blast.from[0], blast.to[1] - blast.from[1])).toBeCloseTo(0.9, 2);
  });

  it('a lost ship bursts at the height it flew at', () => {
    const place = (idx: number): Place | undefined => (idx === 3 ? { x: 10, y: 10, h: 3.3, yaw: 0, width: 4 } : undefined);
    const boom = motesOf(moment({ kind: 'LOSS', by: 'SHIELD', from: 3 }), place).find((m) => m.art === 'DEATH')!;
    expect(boom.from[2]).toBeGreaterThan(3.3 - 1e-9);
  });

  it('nothing stays for ever, starts late or is drawn without a picture', () => {
    const kinds: SiegeMoment['kind'][] = ['SHOT', 'BLOW', 'HEAL', 'TRAP', 'FALL', 'BREAK', 'LAND', 'OUT', 'LOSS'];
    for (const kind of kinds) for (const by of [...SHIP_TYPES, ...DEFENSES, 'PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP']) {
      for (const m of motesOf(moment({ kind, by }), none)) {
        expect(m.life).toBeGreaterThan(0.03);
        // A lost ship's burn alone stays, for the rest of the fight (owner 2026-12-31).
        expect(m.life).toBeLessThan(kind === 'LOSS' && m.ground && m.glow === 0 ? 90 : 9);
        expect(m.delay).toBeLessThan(0.8);
        expect(Object.keys(FX_ART)).toContain(m.art);
      }
    }
  });

  it('one blow stays small at what it strikes; big fire is for a ship lost and a bomb\'s burst (owner 2026-12-06: read by eye)', () => {
    const at = (m: { from: readonly number[] }) => Math.hypot(m.from[0]! - 13, m.from[1]! - 14) < 0.01;
    for (const by of SHIP_TYPES) {
      const motes = motesOf(moment({ kind: 'BLOW', by }), none);
      expect(motes.length, by).toBeLessThanOrEqual(8);
      expect(motes.filter((m) => m.art === 'RING'), `${by}: no growing ring`).toEqual([]);
      if (by === 'BOMBER') continue;
      expect(motes.filter((m) => m.art === 'BOOM' || m.art === 'SMOKE'), `${by}: no fireball or smoke`).toEqual([]);
      for (const m of motes.filter((x) => at(x) && x.reach === 'FACE')) expect(Math.max(...m.size), `${by} ${m.art}`).toBeLessThanOrEqual(1.2);
    }
    expect(motesOf(moment({ kind: 'LOSS', by: 'SHIELD' }), none).filter((m) => m.art === 'RING')).toEqual([]);
  });

  it('a field shot flies as long as the engine says, and lands then (owner 2026-12-07: you see it coming)', () => {
    for (const by of SHIP_TYPES.filter((t) => t !== 'REPAIR')) {
      const motes = motesOf(moment({ by, flight: 0.6 }), none);
      const at = motes.filter((m) => m.from[0] === 13 && m.from[1] === 14 && m.art !== 'DASHES'); // the shell's mark is up before it lands, on purpose
      expect(Math.min(...at.map((m) => m.delay)), `${by} lands no sooner`).toBeGreaterThanOrEqual(0.6 - 1e-9);
      const going = motes.filter((m) => m.to[0] === 13 && m.to[1] === 14 && m.from[0] !== 13 && m.reach !== 'BEAM');
      for (const m of going) expect(m.delay + m.life, `${by} its shot reaches the mark as it lands`).toBeCloseTo(0.6, 6);
    }
  });

  it('the long guns show their aim before the shot: a lock on the mark or the ground it falls on; the quick guns show none', () => {
    for (const by of ['SNIPER', 'LANCER']) {
      const motes = motesOf(moment({ kind: 'AIM', by, aim: 0.5 }), none);
      const lock = motes.find((m) => m.art === 'LOCK')!;
      expect(lock.from[0], by).toBe(13);
      expect(lock.from[1], by).toBe(14);
      expect(lock.delay + lock.life).toBeCloseTo(0.5, 6);
      expect(motes.some((m) => m.reach === 'BEAM'), `${by} draws no line to its mark`).toBe(false);
    }
    const fall = motesOf(moment({ kind: 'AIM', by: 'BOMBER', aim: 0.45 }), none);
    expect(fall.some((m) => m.ground && m.from[0] === 13 && m.from[1] === 14)).toBe(true);
    for (const m of fall) expect(fiery(m.color), m.color).toBe(true);
    for (const by of ['COLOSSUS', 'HOOK', 'VORTEX', 'EMP'] as const) {
      const tele = motesOf(moment({ kind: 'AIM', by, aim: 0.5 }), none);
      expect(tele.length, `${by} aim telegraph`).toBeGreaterThan(0);
      expect(tele.some((m) => m.delay + m.life >= 0.49), `${by} lasts aim duration`).toBe(true);
    }
    expect(motesOf(moment({ kind: 'AIM', by: 'SWARM', aim: 0.08 }), none)).toEqual([]);
  });

  it('a Mirror barrier shows a distinct reflective crescent plate over its arc on GUARD and RAISE', () => {
    const mirrorGuard = motesOf(moment({ kind: 'GUARD', by: 'MIRROR', from: 0, to: 1, x0: 10, y0: 20, x1: 10, y1: 10, flight: 0.3 }), none);
    const shieldGuard = motesOf(moment({ kind: 'GUARD', by: 'SHIELD', from: 0, to: 1, x0: 10, y0: 20, x1: 10, y1: 10, flight: 0.3 }), none);
    expect(mirrorGuard.some((m) => m.art === 'CRESCENT')).toBe(true);
    expect(shieldGuard.some((m) => m.art === 'CRESCENT')).toBe(false);
    const mirrorRaise = motesOf(moment({ kind: 'RAISE', by: 'MIRROR', x0: 10, y0: 10, x1: 10, y1: 20 }), none);
    expect(mirrorRaise.some((m) => m.art === 'CRESCENT')).toBe(true);
  });

  it('a stopped shot lights a barrier arc on the Shield, facing the shooter, when the shot gets there (K1)', () => {
    const motes = motesOf(moment({ kind: 'GUARD', by: 'SHIELD', from: 0, to: 1, x0: 10, y0: 20, x1: 10, y1: 10, flight: 0.4 }), none);
    const arc = motes.find((m) => m.art === 'BARRIER')!;
    expect(arc.from[0]).toBe(10);
    expect(arc.from[1]).toBe(10);
    expect(arc.delay).toBeCloseTo(0.4, 6);
    const other = motesOf(moment({ kind: 'GUARD', by: 'SHIELD', from: 0, to: 1, x0: 20, y0: 10, x1: 10, y1: 10, flight: 0.4 }), none).find((m) => m.art === 'BARRIER')!;
    expect(other.turn).not.toBeCloseTo(arc.turn, 3);
    // Where the shot meets the wall its hex cells light and a wave runs out (B1 E4, savaş kalbi §10.5 lane 2).
    const hex = motes.find((m) => m.art === 'HEX')!;
    expect(hex.delay).toBeCloseTo(0.4, 6);
    expect(hex.from[1]).toBeGreaterThan(10);
    expect(hex.from[1]).toBeLessThan(20);
    expect(hex.play).toBe(true);
    expect(hex.life).toBeLessThanOrEqual(0.5);
  });

  it('on the field every shot is a round that leaves the gun and flies, never a beam laid from gun to mark (owner 2026-12-07)', () => {
    for (const by of SHIP_TYPES.filter((t) => t !== 'REPAIR')) {
      const motes = motesOf(moment({ by, flight: 0.5 }), none);
      expect(motes.some((m) => m.reach === 'BEAM' && m.to[0] === 13 && m.to[1] === 14), by).toBe(false); // A muzzle blast is short; nothing spans to the mark.
      expect(motes.some((m) => m.reach === 'ALONG' && m.to[0] === 13), `${by} has a round in flight`).toBe(true);
    }
  });

  it('a broken barrier shatters: the arc flashes and breaks into pieces flying off its front; woven again it fades in (X4)', () => {
    const broke = motesOf(moment({ kind: 'SHATTER', by: 'SHIELD', from: 0, x0: 10, y0: 10, x1: 10, y1: 4 }), none);
    expect(broke.some((m) => m.art === 'BARRIER' && m.life <= 0.25)).toBe(true);
    const bits = broke.filter((m) => m.art !== 'BARRIER' && m.to[1] < 10);
    expect(bits.length).toBeGreaterThanOrEqual(5);
    const back = motesOf(moment({ kind: 'RAISE', by: 'SHIELD', from: 0, x0: 10, y0: 10, x1: 10, y1: 4 }), none);
    const arc = back.find((m) => m.art === 'BARRIER')!;
    expect(arc.fade[0]).toBeGreaterThan(0.2);
  });

  it('a deflected round sparks on the armour and one streak glances off sideways (Faz 4)', () => {
    const motes = motesOf(moment({ kind: 'DEFLECT', by: 'SWARM', from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10 }), none);
    expect(motes.some((m) => m.art === 'SPARK' && m.from[1] === 10)).toBe(true);
    const off = motes.filter((m) => m.art === 'STREAK');
    expect(off).toHaveLength(1);
    expect(Math.abs(off[0]!.to[0] - 10)).toBeGreaterThan(0.3); // glances sideways, not straight back
  });

  it('torn armour cracks on the hull and throws splinters (Faz 4)', () => {
    const motes = motesOf(moment({ kind: 'SHRED', by: 'SHREDDER', from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10 }), none);
    expect(motes.some((m) => m.art === 'CRACK' && m.from[1] === 10)).toBe(true);
    expect(motes.filter((m) => m.art === 'STREAK').length).toBeGreaterThanOrEqual(3);
  });

  it('shrapnel throws splinters out to its real reach and marks that reach with a still dashed ring, never a growing halo (Faz 4)', () => {
    const motes = motesOf(moment({ kind: 'SHRAPNEL', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 10, y1: 10, reach: 5 }), none);
    const bits = motes.filter((m) => m.art === 'STREAK');
    expect(bits.length).toBeGreaterThanOrEqual(10);
    const far = Math.max(...bits.map((m) => Math.hypot(m.to[0] - 10, m.to[1] - 10)));
    expect(far).toBeGreaterThan(4);
    expect(far).toBeLessThanOrEqual(5.01);
    const ring = motes.find((m) => m.art === 'DASHES')!;
    expect(ring.ground).toBe(true);
    expect(ring.size[0]).toBe(ring.size[1]);
    expect(ring.size[0]).toBeCloseTo(10, 6);
    expect(motes.some((m) => m.art === 'RING' || m.art === 'BURST')).toBe(false);
  });

  it('a lance is a charged head that runs the whole line, striking each ship it passes when it gets there (K2)', () => {
    const motes = motesOf(moment({ by: 'LANCER', x0: 10, y0: 30, x1: 10, y1: 10, flight: 0.6, through: [{ x: 10, y: 20, delay: 0.3 }, { x: 10, y: 15, delay: 0.45 }] }), none);
    const head = motes.find((m) => m.reach === 'ALONG' && m.to[1] === 10)!;
    expect(head.delay + head.life).toBeCloseTo(0.6, 6);
    expect(motes.some((m) => m.reach === 'BEAM' && m.to[1] === 10)).toBe(false);
    for (const p of [{ y: 20, delay: 0.3 }, { y: 15, delay: 0.45 }]) {
      const at = motes.filter((m) => m.from[1] === p.y);
      expect(at.length, String(p.y)).toBeGreaterThan(0);
      expect(Math.min(...at.map((m) => m.delay))).toBeCloseTo(p.delay, 6);
    }
  });
});


/**
 * ONE SHOT, ONE OUTCOME (savaş okunabilirliği 2026-12-17 R1, R6). On the field the round's landing is its own moment:
 * a hull hit pops hot, sized by how much of the ship it took; a glancing one pops smaller and its round skips away; a
 * stopped one ends on the barrier and puts nothing on the hull.
 */
describe('v2 battle: one shot, one outcome (savaş okunabilirliği R1, R6)', () => {
  const hull = (motes: readonly Mote[]): Mote[] => motes.filter((m) => m.art === 'HULL');
  const onShip = (motes: readonly Mote[], x: number, y: number): Mote[] => motes.filter((m) => Math.hypot(m.from[0] - x, m.from[1] - y) < 0.01);

  it('a field shot draws its flight and its weapon\'s mark, never the hull\'s hurt: that is its own moment', () => {
    for (const by of SHIP_TYPES.filter((t) => t !== 'REPAIR')) {
      const field = motesOf(moment({ by, to: 1, flight: 0.5, hurtApart: true }), none);
      expect(hull(field), by).toEqual([]);
      expect(field.some((m) => m.reach === 'ALONG' && m.to[0] === 13), `${by} still flies`).toBe(true);
      // The siege has no landing moments: there the blow still lands by itself (a Vortex's twist never popped).
      if (by !== 'VORTEX') expect(hull(motesOf(moment({ by, to: 1 }), none)).length, `${by} in the siege`).toBeGreaterThan(0);
    }
    const lance = motesOf(moment({ by: 'LANCER', x0: 10, y0: 30, x1: 10, y1: 10, flight: 0.6, through: [{ x: 10, y: 20, delay: 0.3 }], hurtApart: true }), none);
    expect(onShip(lance, 10, 20), 'the lance strikes no ship on its line by itself').toEqual([]);
  });

  it('a hit pops on the hull it lands on, bigger as it takes more of the ship: light, medium, heavy', () => {
    const pop = (weight: number) => motesOf(moment({ kind: 'HIT', by: 'HUNTER', from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10, amount: 9, weight }), none);
    const [light, medium, heavy] = [pop(0.03), pop(0.1), pop(0.3)];
    const size = (m: readonly Mote[]) => Math.max(...hull(m).map((x) => x.size[1]));
    expect(hull(light)).toHaveLength(1);
    expect(hull(light)[0]!.from[1]).toBe(10);
    expect(hull(light)[0]!.delay).toBe(0);
    expect(size(light)).toBeLessThan(size(medium));
    expect(size(medium)).toBeLessThan(size(heavy));
    expect(size(light)).toBeLessThanOrEqual(0.6);
    expect(size(heavy)).toBeGreaterThanOrEqual(1.1);
    expect(size(heavy), 'one blow never hides the fight (owner 2026-12-06)').toBeLessThanOrEqual(1.2);
    const bits = (m: readonly Mote[]) => m.filter((x) => x.art === 'STREAK').length;
    expect(bits(light)).toBeLessThan(bits(heavy));
    // The same weight a step either side of a band edge lands in the band.
    expect(size(pop(0.099))).toBeCloseTo(size(light), 9);
    expect(size(pop(0.299))).toBeCloseTo(size(medium), 9);
    expect(size(pop(0.9))).toBeCloseTo(size(heavy), 9);
    // A hit with no weight (a building's, the siege's) draws as before: nothing on a building, a flicker on a wall.
    expect(motesOf(moment({ kind: 'HIT', id: 'b1', x0: 10, y0: 10, x1: 10, y1: 10 }), none)).toEqual([]);
  });

  it('a glancing hit pops smaller by the share that got through, never under a third, and its round skips off sideways', () => {
    const at = { from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10, amount: 4, weight: 0.1 };
    const plain = Math.max(...hull(motesOf(moment({ kind: 'HIT', by: 'SWARM', ...at }), none)).map((m) => m.size[1]));
    const glance = (share: number) => motesOf(moment({ kind: 'DEFLECT', by: 'SWARM', ...at, share }), none);
    const half = glance(0.5);
    expect(Math.max(...hull(half).map((m) => m.size[1]))).toBeCloseTo(plain * 0.5, 9);
    expect(Math.max(...hull(glance(0.05)).map((m) => m.size[1]))).toBeCloseTo(plain * 0.35, 9);
    const skip = half.filter((m) => m.art === 'STREAK' && m.reach === 'ALONG' && Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) >= 1.6);
    expect(skip, 'one round skipping off, far enough to read').toHaveLength(1);
    expect(Math.abs(skip[0]!.to[0] - 10), 'off to a side, not straight back').toBeGreaterThan(0.8);
    expect(skip[0]!.life).toBeLessThanOrEqual(0.25);
    expect(half.some((m) => m.art === 'SPARK' && m.color === '#ffffff'), 'a white spark where it struck the plate').toBe(true);
  });

  it('a blocked shot ends on the barrier in front of the Shield and puts nothing on its hull', () => {
    for (const by of SHIP_TYPES.filter((t) => t !== 'REPAIR' && t !== 'BOMBER' && t !== 'LANCER')) {
      const motes = motesOf(moment({ by, from: 0, to: 1, x0: 10, y0: 20, x1: 10, y1: 10, flight: 0.4, hurtApart: true, blocked: true }), none);
      expect(onShip(motes, 10, 10), by).toEqual([]);
      const round = motes.filter((m) => m.reach === 'ALONG' && m.from[1] > 10.5);
      expect(round.length, `${by} still flies`).toBeGreaterThan(0);
      for (const m of round) expect(m.to[1], `${by} ends on the barrier, toward the shooter`).toBeGreaterThan(10.5);
    }
  });

  it('a turret\'s stopped shot ends on the barrier or the dome\'s edge, and nothing of it lands past that (owner 2026-12-22)', () => {
    for (const by of DEFENSES) {
      const at = { kind: 'SHOT' as const, by, id: 'g', x0: 10, y0: 20, x1: 10, y1: 10 };
      const ends = (m: readonly Mote[]) => Math.min(...m.flatMap((x) => [x.from[1], x.to[1]]));
      const { from: _none, ...plain } = moment(at);
      expect(ends(motesOf({ ...plain, to: 1 }, none)), `${by} reaches its mark`).toBeLessThanOrEqual(10);
      const shield = motesOf({ ...plain, to: 1, blocked: true }, none);
      expect(ends(shield), `${by} stops in front of the Shield`).toBeGreaterThan(10.5);
      expect(shield.some((m) => m.from[1] > 18 && m.to[1] < 12), `${by} still flies there`).toBe(true);
      const dome = motesOf({ ...plain, blocked: true }, none).filter((m) => m.art !== 'BOOM' && m.art !== 'SMOKE');
      expect(ends(dome), `${by} flies to the dome's edge and no further`).toBeCloseTo(10, 6);
    }
  });

  it('a cleave sweeps from the struck ship into each ship beside it, in the shooter\'s colour, and is gone at once', () => {
    const sweep = [{ idx: 2, x: 12, y: 10 }, { idx: 3, x: 8, y: 11 }];
    const motes = motesOf(moment({ kind: 'HIT', by: 'BULWARK', from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10, amount: 17, weight: 0.1, sweep }), none);
    for (const p of sweep) {
      const run = motes.filter((m) => m.from[0] === 10 && m.from[1] === 10 && m.to[0] === p.x && m.to[1] === p.y);
      expect(run.length, String(p.idx)).toBeGreaterThan(0);
      for (const m of run) expect(m.delay + m.life).toBeLessThanOrEqual(0.3);
    }
    const theirs = motesOf(moment({ kind: 'HIT', by: 'BULWARK', from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10, amount: 17, weight: 0.1, sweep, foe: true }), none);
    const colour = (m: readonly Mote[]) => m.find((x) => x.to[0] === 12 && x.to[1] === 10)!.color;
    expect(colour(theirs)).not.toBe(colour(motes));
  });
});

describe('v2 battle: an Assassin\'s first strike (savaş okunabilirliği R8)', () => {
  it('lands as a heavy hit whatever it took, with a sickle cut across the hull in its colour, there and gone in 0.2 s', () => {
    const at = { kind: 'HIT' as const, by: 'ASSASSIN' as const, from: 0, to: 1, x0: 10, y0: 4, x1: 10, y1: 10, amount: 73, weight: 0.03 };
    const plain = motesOf(moment(at), none);
    const first = motesOf(moment({ ...at, first: true }), none);
    const big = (m: readonly Mote[]) => Math.max(...m.filter((x) => x.art === 'HULL').map((x) => x.size[1]));
    expect(big(first)).toBeGreaterThan(big(plain));
    expect(big(first)).toBeGreaterThanOrEqual(1.1);
    const tear = first.filter((m) => m.art === TEAR_ART);
    expect(tear).toHaveLength(1);
    expect(tear[0]!.delay + tear[0]!.life).toBeLessThanOrEqual(0.2);
    expect(plain.some((m) => m.art === TEAR_ART)).toBe(false);
  });
});

describe('v2 battle: a lobbed shell marks where it lands', () => {
  it('a Bomber\'s shell draws a dashed ring on the ground at its mark, closing to the blast\'s reach as it falls (decision support: step out)', () => {
    const shell = moment({ kind: 'BLOW', by: 'BOMBER', to: undefined, x1: 20, y1: 22, flight: 1.2 });
    const mark = motesOf(shell, none).find((m) => m.art === 'DASHES')!;
    expect(mark.ground).toBe(true);
    expect(mark.from).toEqual([20, 22, expect.closeTo(0.08, 1)]);
    expect(mark.delay).toBe(0);
    expect(mark.life).toBeCloseTo(1.2, 6);
    expect(mark.size[0]).toBeGreaterThan(mark.size[1]);
    expect(mark.size[1]).toBeCloseTo(SHELL_RADIUS * 2, 6);
    const theirs = motesOf({ ...shell, kind: 'SHOT' }, none).find((m) => m.art === 'DASHES')!;
    expect(theirs.color).not.toBe(mark.color);
    // Both fire coloured (owner 2026-12-15: orange/red): ours orange, theirs red.
    expect(fiery(mark.color), mark.color).toBe(true);
    expect(fiery(theirs.color), theirs.color).toBe(true);
    expect(channels(theirs.color)[1]).toBeLessThan(channels(mark.color)[1]);
  });

  it('a shot at a ship, or a shell with no flight, draws no mark', () => {
    expect(motesOf(moment({ kind: 'BLOW', by: 'BOMBER', to: 3, flight: 1.2 }), none).some((m) => m.art === 'DASHES')).toBe(false);
    expect(motesOf(moment({ kind: 'BLOW', by: 'BOMBER' }), none).some((m) => m.art === 'DASHES')).toBe(false);
  });
});

/**
 * A VORTEX WELL (savaş okunabilirliği R5; VFX brief): where a Vortex's round lands, space twists for 2.5 s and drags
 * and slows the ships in it. Drawn from the rules' wells: a dark violet swirl on the deck, its reach wide, turning slowly,
 * gone over its last 0.3 s.
 */
describe('v2 battle: a Vortex well on the deck', () => {
  it('lies on the deck where the well is, as wide as its reach, turning, held as far into its life as it has run', () => {
    expect(WELL_S).toBe(2.5);
    const [w, ...rest] = wellMotes([{ x: 8, y: 9, radius: 3, left: 2 }]);
    expect(rest).toEqual([]);
    expect(w!.mote.ground).toBe(true);
    expect(w!.mote.from).toEqual([8, 9, expect.any(Number)]);
    expect(w!.mote.size[1]).toBeCloseTo(6, 6);
    expect(w!.mote.spin).not.toBe(0);
    expect(w!.mote.life).toBe(WELL_S);
    expect(w!.age).toBeCloseTo(0.5, 9);
    // Gone over its last 0.3 s.
    expect(w!.mote.fade[1] * WELL_S).toBeCloseTo(0.3, 6);
  });

  it('a well that has run out is not drawn', () => {
    expect(wellMotes([{ x: 8, y: 9, radius: 3, left: 0 }])).toEqual([]);
  });
});

/** Savaş kalbi §10.5 lane 3: what a ship is going through stays drawn on it while it lasts (the old `battleView` gap). */
describe('v2 battle: a ship wears its state', () => {
  const ship = (over: Partial<Parameters<typeof statusMotes>[0][number]> = {}) =>
    ({ idx: 1, ship: 'SNIPER' as const, x: 10, y: 12, h: 1.4, health: 1, jammed: false, ...over });

  it('torn armour glows in hot seams on the hull for as long as it is torn (savaş okunabilirliği R5)', () => {
    const torn = statusMotes([ship({ shredded: true })], 1).filter((h) => h.mote.art === 'CRACK');
    expect(torn).toHaveLength(1);
    expect(torn[0]!.mote.color).toMatch(/^#ff/i);
    expect(statusMotes([ship()], 1).some((h) => h.mote.art === 'CRACK')).toBe(false);
  });

  it('one state mark a ship at a time: a jam over torn armour; the smoke of its wounds apart (R5)', () => {
    const arts = statusMotes([ship({ jammed: true, shredded: true, health: 0.4 })], 1).map((h) => h.mote.art).sort();
    expect(arts).toEqual(['ARC', 'SMOKE']);
  });

  it('a whole, free ship carries nothing', () => {
    expect(statusMotes([ship()], 3)).toEqual([]);
  });

  it('a jammed ship crackles with the rendered EMP arc on its hull, looping for as long as it is jammed', () => {
    const held = statusMotes([ship({ jammed: true })], 0.2);
    const arc = held.find((h) => h.mote.art === 'ARC')!;
    expect(arc.mote.play).toBe(true);
    expect(arc.mote.from).toEqual([10, 12, expect.closeTo(1.45, 1)]);
    expect(arc.age).toBeGreaterThanOrEqual(0);
    expect(arc.age).toBeLessThan(arc.mote.life);
    const later = statusMotes([ship({ jammed: true })], 0.2 + arc.mote.life).find((h) => h.mote.art === 'ARC')!;
    expect(later.age).toBeCloseTo(arc.age, 6);
    const other = statusMotes([ship({ idx: 2, jammed: true })], 0.2).find((h) => h.mote.art === 'ARC')!;
    expect(other.age).not.toBeCloseTo(arc.age, 3);
  });

  it('a hurt heavy ship trails smoke from half its health, burns from a third and sparks from a quarter; a Swarm drone shows none (owner 2026-12-31)', () => {
    const arts = (over: Partial<Parameters<typeof statusMotes>[0][number]>) => statusMotes([ship(over)], 1).map((h) => h.mote.art).sort();
    expect(arts({ health: 0.6 })).toEqual([]);
    expect(arts({ health: 0.5 })).toEqual(['SMOKE']);
    expect(arts({ health: 0.33 })).toEqual(['SMOKE', 'SMOKE', 'TONGUE']);
    expect(arts({ health: 0.2 })).toEqual(['SMOKE', 'SMOKE', 'SPARK', 'TONGUE']);
    expect(arts({ ship: 'SWARM', health: 0.2 })).toEqual([]);
    const smoke = statusMotes([ship({ health: 0.4 })], 1)[0]!.mote;
    expect(smoke.glow).toBe(0);
    expect(smoke.to[2]).toBeGreaterThan(smoke.from[2]);
    // It is left behind: nose along +y (yaw 0), the smoke goes to −y, and its fire licks that way from the hull.
    const astern = statusMotes([ship({ health: 0.3, yaw: 0 })], 1).map((h) => h.mote);
    for (const m of astern) expect(m.to[1], m.art).toBeLessThan(m.from[1]);
    for (const m of astern.filter((x) => x.art === 'TONGUE')) { expect(m.heat).toBe(true); expect(m.size[1]).toBeLessThan(1.6); }
  });
});

describe('v2 battle: the field keeps its scars (owner 2026-12-31)', () => {
  it('where a ship digs in, the ground glows and cools, and its burn stays for the rest of the fight', () => {
    const lost = motesOf(moment({ kind: 'LOSS', by: 'SHIELD' }), none);
    const burn = lost.find((m) => m.art === 'SMOKE' && m.ground)!, slag = lost.find((m) => m.art === 'CRACK')!;
    expect(burn.life).toBeGreaterThanOrEqual(30);
    expect(burn.glow).toBe(0);
    expect(burn.play).toBe(false);
    expect(slag.ground).toBe(true);
    expect(slag.life).toBeLessThan(6);
    expect([slag.from[0], slag.from[1]]).toEqual([burn.from[0], burn.from[1]]);
    // Ash, warmer than the ground: black, it read as the shadow of a ship that is not there (review 2026-12-31).
    const tone = Number.parseInt(burn.color.slice(1), 16);
    expect(tone >> 16).toBeGreaterThan(tone & 255);
    // A drone is too small to melt the ground.
    expect(motesOf(moment({ kind: 'LOSS', by: 'SWARM' }), none).some((m) => m.art === 'CRACK')).toBe(false);
  });
});

describe('v2 battle: the Colossus\'s beam is a blade, not a wall (owner 2026-12-31)', () => {
  const swept = motesOf(moment({ kind: 'SWEEP', by: 'COLOSSUS', arc: [-0.5, 0.5], reach: 8, flight: 0.8 }), none).filter((m) => m.reach === 'BEAM');
  it('is thin enough to see the ships in it, and only a few strokes of it show at once', () => {
    for (const m of swept) expect(Math.max(...m.size)).toBeLessThanOrEqual(1.7);
    for (let t = 0; t < 0.8; t += 0.05) {
      const showing = swept.filter((m) => m.art === 'RAIL' && t >= m.delay && t < m.delay + m.life);
      expect(showing.length, String(t)).toBeLessThanOrEqual(3);
      expect(showing.length, String(t)).toBeGreaterThan(0);
    }
  });
});

/**
 * A fireball cools and breaks up (review 2026-12-15 C2; GF-15). Before: one heat ramp for its whole life, so a blast stayed
 * white-hot until it faded — a soft orange ball. Now its fire cools (white, yellow, red, soot) and its dim edges eat away.
 */
describe('v2 battle: a blast cools and breaks up', () => {
  const blasts = () => [
    ...motesOf(moment({ kind: 'LOSS', by: 'SHIELD', from: 3 }), none).filter((m) => m.art === 'DEATH'),
    ...motesOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER', id: 'c', size: 4 }), none).filter((m) => m.art === 'BOOM'),
  ];

  it('the blasts of a lost ship and a fallen building cool', () => {
    const all = blasts();
    expect(all.length).toBeGreaterThan(0);
    for (const m of all) expect(m.cool, m.art).toBe(true);
  });

  it('starts white-hot and whole, ends cooled and eaten away, never warming again', () => {
    const m = blasts()[0]!;
    expect(fireOf(m, 0)).toEqual({ heat: 1, erode: 0 });
    const end = fireOf(m, 1);
    expect(end.heat).toBeLessThanOrEqual(0.45);
    expect(end.erode).toBeGreaterThanOrEqual(0.6);
    let last = fireOf(m, 0);
    for (let t = 0.05; t <= 1.0001; t += 0.05) {
      const now = fireOf(m, t);
      expect(now.heat).toBeLessThanOrEqual(last.heat);
      expect(now.erode).toBeGreaterThanOrEqual(last.erode);
      last = now;
    }
  });

  it('dust is puffs rolling off the floor, never the soft ring (fx-lab 2026-12-15, picked of 4; no glow halo)', () => {
    const kinds: SiegeMoment['kind'][] = ['SHOT', 'BLOW', 'HEAL', 'TRAP', 'FALL', 'BREAK', 'LAND', 'OUT', 'LOSS'];
    const all = kinds.flatMap((kind) => [...SHIP_TYPES, ...DEFENSES].flatMap((by) => motesOf(moment({ kind, by, id: 'g', size: 2 }), none)));
    expect(all.some((m) => m.art === 'DUST')).toBe(false);
    const puffs = rolls(motesOf(moment({ kind: 'OUT', by: 'SHIELD', from: 2 }), none));
    // Not a flower: each puff its own way out, its own size.
    expect(new Set(puffs.map((m) => Math.round(Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) * 100))).size).toBeGreaterThan(2);
    expect(new Set(puffs.map((m) => Math.round(m.size[1] * 100))).size).toBeGreaterThan(2);
    for (const m of puffs) expect(m.glow).toBe(0);
  });

  it('a blast\'s floor wave is the torn ring-burst, never the soft shockwave disc (fx-lab 2026-12-15, picked of 4)', () => {
    const bomb = motesOf(moment({ kind: 'BLOW', by: 'BOMBER' }), none);
    const fall = motesOf(moment({ kind: 'FALL', by: 'COMMAND_CENTER', id: 'c', size: 4 }), none);
    for (const motes of [bomb, fall]) {
      const wave = motes.find((m) => m.art === 'WAVE')!;
      expect(wave.ground).toBe(true);
    }
    // The bomb's wave still reaches as far as its burst hurts.
    expect(bomb.find((m) => m.art === 'WAVE')!.size[1]).toBeCloseTo(3.2, 6);
    expect(Object.hasOwn(FX_ART, 'SHOCK')).toBe(false);
  });

  it('a lost ship burns in two layers: the spiked core, then a rolling fireball inside it (fx-lab 2026-12-15, picked of 4)', () => {
    const motes = motesOf(moment({ kind: 'LOSS', by: 'SHIELD', from: 3 }), none);
    const core = motes.find((m) => m.art === 'DEATH')!;
    const roll = motes.find((m) => m.art === 'BOOM')!;
    expect(roll.cool).toBe(true);
    expect(roll.delay).toBeGreaterThan(core.delay);
    expect(roll.size[1]).toBeLessThan(core.size[1]);
    expect(roll.from[2]).toBeGreaterThan(core.from[2]);
  });

  it('a mote that does not cool keeps its fire for its whole life', () => {
    const shot = motesOf(moment({ kind: 'BLOW', by: 'SWARM' }), none)[0]!;
    expect(shot.cool).toBe(false);
    for (const t of [0, 0.5, 1]) expect(fireOf(shot, t)).toEqual({ heat: 1, erode: 0 });
  });
});

/**
 * A fallen building keeps burning (review 2026-12-15 C5; VFX brief): before, a ruin only darkened. Now its fire smoulders
 * on for the rest of the battle — a dark smoke column rising and leaning, and embers glowing low in the rubble.
 */
describe('v2 battle: a ruin burns on', () => {
  const building = (over: Partial<Parameters<typeof ruinMotes>[0][number]> = {}) =>
    ({ id: 'b1', type: 'ALLOY_REFINERY', cx: 20, cy: 14, w: 3, h: 3, alive: false, ...over });

  it('a standing building and a broken wall do not burn', () => {
    expect(ruinMotes([building({ alive: true })], 5)).toEqual([]);
    expect(ruinMotes([building({ type: 'ENERGY_WALL', w: 1, h: 1 })], 5)).toEqual([]);
  });

  it('smoke rises from it, grey and dull (dark soot vanishes on the dark floor), staggered so the column never breaks', () => {
    const held = ruinMotes([building()], 5);
    const smoke = held.filter((h) => h.mote.art === 'SMOKE');
    expect(smoke.length).toBeGreaterThanOrEqual(3);
    for (const h of smoke) {
      expect(h.mote.glow).toBe(0);
      expect(h.mote.to[2]).toBeGreaterThan(h.mote.from[2] + 1);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.mote.color.slice(i, i + 2), 16));
      expect(r!).toBeLessThan(0x80);
      expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThan(0x18);
      expect(Math.hypot(h.mote.from[0] - 20, h.mote.from[1] - 14)).toBeLessThan(1.6);
    }
    const ages = smoke.map((h) => h.age / h.mote.life);
    expect(Math.max(...ages) - Math.min(...ages)).toBeGreaterThan(0.3);
  });

  it('embers glow low in the rubble in a fire\'s colour', () => {
    const embers = ruinMotes([building()], 5).filter((h) => h.mote.art !== 'SMOKE');
    expect(embers.length).toBeGreaterThan(0);
    for (const h of embers) {
      expect(h.mote.from[2]).toBeLessThan(0.8);
      expect(parseInt(h.mote.color.slice(1, 3), 16)).toBeGreaterThan(0xc0);
    }
  });

  it('a bigger ruin smokes higher; each ruin is out of step with the next', () => {
    const top = (b: ReturnType<typeof building>) => Math.max(...ruinMotes([b], 5).filter((h) => h.mote.art === 'SMOKE').map((h) => h.mote.to[2]));
    expect(top(building({ w: 4, h: 4 }))).toBeGreaterThan(top(building({ w: 2, h: 2 })));
    const a = ruinMotes([building({ id: 'a' })], 5)[0]!.age;
    const b = ruinMotes([building({ id: 'zz' })], 5)[0]!.age;
    expect(a).not.toBeCloseTo(b, 3);
  });
});

/**
 * A MEND'S FLOW (savaş okunabilirliği R2, owner 2026-12-17: "görünüm olarak kısa akışa çevirebiliriz"): each mend sends a
 * few small green packets on a short arc from the Repair ship's nose to the hull it mends, there and gone in 0.35 s. No
 * standing link: a mend is feedback, never in front of a threat. A tired mender (`pace`, the rules' mend fatigue) sends
 * fewer.
 */
describe('a mend\'s flow', () => {
  const healer: Place = { x: 10, y: 10, h: 2, yaw: 0, width: 1.4 };
  const mended: Place = { x: 14, y: 11, h: 3, yaw: 0, width: 1.2 };
  const place = (idx: number) => (idx === 0 ? healer : idx === 1 ? mended : undefined);
  const heal = (over: Partial<SiegeMoment> = {}) => motesOf(moment({ kind: 'HEAL', by: 'REPAIR', from: 0, to: 1, x0: 10, y0: 10, x1: 14, y1: 11, ...over }), place);
  const packets = (motes: readonly Mote[]) => motes.filter((m) => m.reach === 'ALONG');

  it('flows in a few small packets on a short arc from the healer\'s nose to the mended hull, gone within 0.35 s', () => {
    const motes = heal();
    expect(MEND_FLOW_S).toBe(0.35);
    const flow = packets(motes);
    expect(flow).toHaveLength(3);
    for (const m of flow) {
      expect(Math.hypot(m.from[0] - healer.x, m.from[1] - healer.y), 'from the nose, not the middle').toBeGreaterThan(0.3);
      expect(m.to).toEqual([mended.x, mended.y, mended.h]);
      expect(m.lob, 'a short arc').toBeGreaterThan(0);
      expect(m.delay + m.life).toBeLessThanOrEqual(MEND_FLOW_S + 1e-9);
      expect(m.size[1], 'small').toBeLessThanOrEqual(0.2);
    }
    expect(new Set(flow.map((m) => m.delay)).size, 'one after another').toBe(3);
  });

  it('draws no line between them: nothing stretched from end to end', () => {
    expect(heal().filter((m) => m.reach === 'BEAM')).toEqual([]);
  });

  it('its crosses still rise off the mended hull as the flow arrives', () => {
    const plus = heal().filter((m) => m.art === 'PLUS');
    expect(plus.length).toBeGreaterThan(0);
    for (const m of plus) expect(m.delay).toBeGreaterThanOrEqual(MEND_FLOW_S * 0.5);
  });

  it('a tired mender sends fewer packets: three at full strength, two past the charge, one near the floor', () => {
    expect(packets(heal({ pace: 1 }))).toHaveLength(3);
    expect(packets(heal({ pace: 0.7 }))).toHaveLength(2);
    expect(packets(heal({ pace: 0.4 }))).toHaveLength(1);
  });

  it('a mend\'s splash on a hull beside its mark draws only the rising crosses', () => {
    const splash = heal({ splash: true });
    expect(packets(splash)).toEqual([]);
    expect(splash.some((m) => m.art === 'PLUS')).toBe(true);
  });
});

/**
 * Owner 2026-12-15: whether ships strike a wall could not be told. VFX brief — a blow lands on an energy-wall piece: its
 * field flickers where it is struck and chips of its frame fly off (library: the BREAK's `ELECTRIC`, spark and dust from
 * siege-fx.webp, smaller); the wall's own break, told small, so each blow on it reads and its fall still reads bigger.
 */
describe('a blow on a wall piece', () => {
  it('flickers and chips where it lands, smaller than the piece breaking, however hard the blow', () => {
    const chip = motesOf(moment({ kind: 'HIT', wall: true, weight: 1 }), none);
    const brk = motesOf(moment({ kind: 'BREAK' }), none);
    expect(chip.length).toBeGreaterThan(0);
    expect(chip.some((m) => m.art === 'ELECTRIC')).toBe(true);
    const biggest = (ms: readonly { size: readonly number[] }[]) => Math.max(...ms.map((m) => Math.max(...m.size)));
    expect(biggest(chip)).toBeLessThan(biggest(brk));
  });
});

/**
 * A REPAIR FIELD (owner 2026-12-24: "heal atan bir yapıya çevir, vfx'ini de baştan seç"). The canister unlocks into a
 * repair collar on the deck; hull plates leave it and lock onto each of my ships inside, as many as the percent it heals
 * a second, and a solid cross lifts off the hull.
 */
describe('v2 battle: a repair field', () => {
  const field = { id: 3, x: 10, y: 12, radius: 2.5, open: 2, left: 4, rate: 2, hulls: [{ idx: 0, ship: 'SWARM' as const, x: 10.5, y: 12, h: 2.3 }, { idx: 4, ship: 'BULWARK' as const, x: 9, y: 13, h: 2.4 }] };
  const arts = (over: Partial<typeof field> = {}, now = 1.3) => mendMotes([{ ...field, ...over }], now);
  const of = (art: Mote['art'], over: Partial<typeof field> = {}) => arts(over).filter((h) => h.mote.art === art);

  it('lays one collar on the deck, inside its reach, turning', () => {
    const [collar, ...rest] = of('COUPLER');
    expect(rest).toEqual([]);
    expect(collar!.mote.ground).toBe(true);
    expect(collar!.mote.from.slice(0, 2)).toEqual([10, 12]);
    expect(collar!.mote.size[0]).toBe(collar!.mote.size[1]);
    expect(mendMotes([field], 2.3).find((h) => h.mote.art === 'COUPLER')!.mote.turn).not.toBeCloseTo(collar!.mote.turn, 3);
  });

  it('its collar snaps open as the canister lands and fades over its last moments', () => {
    expect(of('COUPLER', { open: 0.02 })[0]!.mote.size[1]).toBeLessThan(of('COUPLER')[0]!.mote.size[1] * 0.7);
    const late = of('COUPLER', { open: 5.9, left: 0.1 })[0]!;
    expect(moteAt(late.mote, late.age / late.mote.life).alpha).toBeLessThan(0.5);
  });

  it('sends as many plates to each hull as the percent it heals a second, from the deck onto the hull', () => {
    for (const rate of [2, 3, 4, 5]) expect(of('CELL', { rate })).toHaveLength(rate * 2);
    for (const { mote: m, age } of of('CELL')) {
      const hull = field.hulls.find((h) => Math.hypot(m.to[0] - h.x, m.to[1] - h.y) < 0.8);
      expect(hull).toBeDefined();
      expect(m.from[2]).toBeLessThan(1);
      expect(m.to[2]).toBeCloseTo(hull!.h, 0);
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThan(m.life);
    }
  });

  it('one solid cross climbs off each hull it mends; an empty field shows only its collar', () => {
    expect(of('PLUS')).toHaveLength(2);
    for (const { mote: m } of of('PLUS')) expect(m.to[2]).toBeGreaterThan(m.from[2]);
    expect(arts({ hulls: [] }).map((h) => h.mote.art)).toEqual(['COUPLER']);
  });

  it('is never a soft wave or a glow ball, and stays cheap with a whole fleet inside', () => {
    const fleet = Array.from({ length: 60 }, (_, idx) => ({ idx, ship: 'SWARM' as const, x: 10, y: 12, h: 2.3 }));
    expect(arts({ rate: 5, hulls: fleet }).length).toBeLessThanOrEqual(260);
    expect(new Set(arts().map((h) => h.mote.art))).toEqual(new Set(['COUPLER', 'CELL', 'PLUS']));
  });
});

describe('EMP Trap 0.7 s telegraph (Phase 1 — 2.4a)', () => {
  it('draws ground blast-radius warning rings and electric arcs across the 0.7 s fuse', () => {
    const motes = motesOf(moment({ kind: 'TRAP_ARM', by: 'EMP_TRAP', reach: 3, flight: 0.7 }), none);
    const rings = motes.filter((m) => m.art === 'RING' && m.ground);
    expect(rings).toHaveLength(2);
    expect(rings.every((r) => r.life === 0.7)).toBe(true);
    expect(rings.some((r) => r.size[1] === 6)).toBe(true);
    const arcs = motes.filter((m) => m.art === 'ELECTRIC');
    expect(arcs).toHaveLength(2);
  });
});
