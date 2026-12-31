import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHIP_SIZE, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { createSiege, deployShip, type SiegeUnit } from '@astera/rules/siege2d';
import { AT_WALL, BATTLE_HULL, CLOAK_LOOK, COMMANDER_MARK, HIGH, HULL_COLOR, HULL_METAL, LOW, MARK_MAX_PX, MARK_MIN_PX, MARK_SIZE, OUTLINE_PX, SHIP_BAR, TEAM_MARK, TEAM_SHAPE, TRANSIT_LIFT, alongHull, BAR_GHOST, BAR_HOLD_S, BAR_LOW, barGhost, barShown, refillDashes, bobOf, cloakMaterial, cloakTint, cruiseHeight, easeHeight, knockOf, fieldHeight, flashOf, groundShadow, hullDim, hullTint, inTransit, layerOf, markHeight, markPx, outlineOf, shipLook, TEAM_TINT } from '../src/v2base/shipLook.js';

/**
 * A BATTLE YOU CAN READ (owner 2026-12-05). One place for how big a ship looks, how high it flies, where its nose
 * and tail are, and when it flashes or shows a health bar.
 */
describe('how a ship looks and flies', () => {
  it('draws every ship as wide as the battle engine counts it (one size table)', () => {
    for (const ship of SHIP_TYPES) expect(shipLook(ship)).toBe(SHIP_SIZE[ship]);
  });

  it('flies wall-jumpers high, wall-bound ships low, a wall-breaker at work lowest', () => {
    const at = (jumper: boolean, atWall: boolean) => cruiseHeight({ idx: 0, jumper, atWall, moving: false }) - layerOf(0);
    expect(at(true, false)).toBeCloseTo(HIGH, 9);
    expect(at(false, false)).toBeCloseTo(LOW, 9);
    expect(at(false, true)).toBeCloseTo(AT_WALL, 9);
    expect(at(true, true)).toBeCloseTo(AT_WALL, 9);
    expect(HIGH).toBeGreaterThan(LOW);
    expect(LOW).toBeGreaterThan(AT_WALL);
  });

  it('gives each ship its own layer within 0.45, the same every time', () => {
    const layers = Array.from({ length: 200 }, (_, i) => layerOf(i));
    for (const l of layers) expect(Math.abs(l)).toBeLessThanOrEqual(0.45);
    expect(layerOf(7)).toBe(layerOf(7));
    expect(new Set(layers.map((l) => l.toFixed(4))).size).toBeGreaterThan(150);
    expect(cruiseHeight({ idx: 5, jumper: false, atWall: false, moving: false })).toBeCloseTo(LOW + layerOf(5), 9);
  });

  it('bobs a little, the same for the same ship and time', () => {
    expect(bobOf(3, 1.5)).toBe(bobOf(3, 1.5));
    for (let t = 0; t < 20; t += 0.37) expect(Math.abs(bobOf(4, t))).toBeLessThanOrEqual(0.14 + 1e-9);
  });

  it('finds the nose and the tail along its yaw (0 points +y, a quarter turn +x)', () => {
    const nose = alongHull(10, 10, Math.PI / 2, 4, 0.42);
    expect(nose.x).toBeCloseTo(11.68, 6);
    expect(nose.y).toBeCloseTo(10, 6);
    const tail = alongHull(10, 10, 0, 4, -0.45);
    expect(tail.x).toBeCloseTo(10, 6);
    expect(tail.y).toBeCloseTo(8.2, 6);
  });

  it('flashes white-hot for 0.15 s after a hit, then not at all', () => {
    expect(flashOf(0)).toBe(1);
    expect(flashOf(0.075)).toBeCloseTo(0.5, 9);
    expect(flashOf(0.15)).toBe(0);
    expect(flashOf(3)).toBe(0);
  });

  it('a hit ship jolts sideways and settles in 0.18 s, the jolt smaller each swing (review 2026-12-15 C1; GF-03)', () => {
    expect(knockOf(0)).toBe(0);
    const peaks: number[] = [0];
    let last = 0;
    for (let t = 0.002; t < 0.18; t += 0.002) {
      const k = knockOf(t);
      expect(Math.abs(k)).toBeLessThanOrEqual(0.14);
      if (Math.sign(k) !== Math.sign(last) && last !== 0) peaks.push(0);
      peaks[peaks.length - 1] = Math.max(peaks.at(-1) ?? 0, Math.abs(k));
      last = k;
    }
    expect(peaks.length).toBe(3);
    expect(peaks[0]).toBeGreaterThan(0.07);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThan(peaks[i - 1]!);
    expect(knockOf(0.18)).toBe(0);
    expect(knockOf(3)).toBe(0);
    expect(knockOf(-1)).toBe(0);
  });

  it('shows a health bar only on a hurt ship', () => {
    expect(barShown(1, 0)).toBe(false);
    expect(barShown(0.9995, 0)).toBe(false);
    expect(barShown(0.99, 0)).toBe(true);
    expect(barShown(0.2, 0)).toBe(true);
  });

  it('a hurt ship\'s bar shows just after a hit, then goes; a ship near its end keeps it (review B2, UI-02, GF-15)', () => {
    expect(barShown(0.8, BAR_HOLD_S - 0.1)).toBe(true);
    expect(barShown(0.8, BAR_HOLD_S + 0.1)).toBe(false);
    expect(barShown(0.8, Number.POSITIVE_INFINITY)).toBe(false);
    expect(barShown(BAR_LOW - 0.01, Number.POSITIVE_INFINITY)).toBe(true);
    expect(barShown(1, 0)).toBe(false);
  });
});

describe('hulls in battle wear their own paint (owner 2026-12-31, instead of the calmer metal of 2026-12-17)', () => {
  it('a hull keeps all its colour and more; a white one a little under full so it does not outshine the fire; at the base every hull as painted', () => {
    expect(BATTLE_HULL.saturation).toBeGreaterThan(1);
    expect(BATTLE_HULL.saturation).toBeLessThanOrEqual(1.5);
    expect(BATTLE_HULL.white).toBeGreaterThan(0.85);
    expect(BATTLE_HULL.white).toBeLessThan(1);
    expect(hullDim('SWARM', true)).toBe(BATTLE_HULL.white);
    expect(hullDim('GUARDIAN', true)).toBe(BATTLE_HULL.white);
    expect(hullDim('HUNTER', true)).toBe(1);
    expect(hullDim('SWARM', false)).toBe(1);
  });
});

describe('a side is told by its mark\'s shape too (savaş okunabilirliği R7, colour-blind safe)', () => {
  it('mine a dot, theirs a diamond, the diamond as big as the dot so neither shouts', () => {
    expect(TEAM_SHAPE.ATTACK.diamond).toBe(false);
    expect(TEAM_SHAPE.DEFENSE.diamond).toBe(true);
    // A dot of radius 1 against a diamond reaching `reach` corner to middle: the same area.
    expect(TEAM_SHAPE.ATTACK.reach).toBe(1);
    expect(2 * TEAM_SHAPE.DEFENSE.reach ** 2).toBeCloseTo(Math.PI, 9);
  });
  /** Owner 2026-12-22 (G-02): the hull's colour keeps saying its type; the ground under it says whose it is. */
  it('the tint under a ship says it too, and quietly: past the hull so it shows from above, faint, never a carpet under a packed fleet', () => {
    expect(TEAM_TINT.reach).toBeGreaterThan(0.5);
    expect(TEAM_TINT.reach).toBeLessThanOrEqual(0.75);
    expect(TEAM_TINT.strength).toBeLessThanOrEqual(0.25);
    // Under the hull, not on the deck far below it, where it read as nobody's.
    expect(TEAM_TINT.under).toBeGreaterThan(0);
    expect(TEAM_TINT.under).toBeLessThan(1);
  });
});

/**
 * WHAT A HIT TOOK, AND WHEN A BARRIER COMES BACK (savaş okunabilirliği R3, UI-02). The bar drops to the truth at once;
 * a white piece behind it holds what the hit took for a moment, then melts away, so the eye sees how much went. A broken
 * barrier's bar fills in dashes as its return comes nearer.
 */
describe('a hurt ship\'s bar tells what the hit took (R3)', () => {
  it('the white piece holds what the hit took for a moment, then melts at a steady pace down to the bar', () => {
    expect(BAR_GHOST).toEqual({ hold: 0.4, rate: 1.2 });
    expect(barGhost(0.9, 0.6, 0.1, 1 / 60), 'held just after the hit').toBe(0.9);
    expect(barGhost(0.9, 0.6, BAR_GHOST.hold + 0.01, 0.1)).toBeCloseTo(0.9 - BAR_GHOST.rate * 0.1, 9);
    expect(barGhost(0.62, 0.6, 2, 0.1), 'never under the bar').toBe(0.6);
  });

  it('a mend lifts the bar over the white piece: nothing is left behind it', () => {
    expect(barGhost(0.5, 0.7, 0.1, 1 / 60)).toBe(0.7);
  });

  it('a broken barrier\'s bar fills in five dashes as its return nears, each lit as its share of the wait passes', () => {
    expect(refillDashes(0)).toEqual([]);
    const half = refillDashes(0.5);
    expect(half.map((d) => d.lit)).toEqual([1, 1, 0.5]);
    for (const d of half) expect(d.from + d.width, 'a gap after each').toBeLessThan(d.from + 0.2 + 1e-9);
    expect(refillDashes(1).map((d) => d.lit)).toEqual([1, 1, 1, 1, 1]);
    expect(refillDashes(1)[4]!.from).toBeCloseTo(0.8, 9);
    for (const d of refillDashes(1)) expect(d.width).toBeCloseTo(0.2 * 0.7, 9);
  });
});

describe('the shadow under a flying ship (owner 2026-12-06)', () => {
  it('is 0.8 of the hull wide and 0.55 long, whatever the height', () => {
    for (const ship of SHIP_TYPES) for (const h of [0, 2, 6]) {
      const shadow = groundShadow(ship, h);
      expect(shadow.width).toBeCloseTo(0.8 * SHIP_SIZE[ship], 9);
      expect(shadow.length).toBeCloseTo(0.55 * SHIP_SIZE[ship], 9);
    }
  });

  it('is darkest on the ground, lighter the higher the ship, never lighter than 0.42 (it must read on the dark deck)', () => {
    expect(groundShadow('SWARM', 0).alpha).toBeCloseTo(0.62, 9);
    expect(groundShadow('SWARM', 2).alpha).toBeCloseTo(0.465, 9);
    expect(groundShadow('SWARM', 3).alpha).toBe(0.42);
    expect(groundShadow('SWARM', 50).alpha).toBe(0.42);
    expect(groundShadow('SWARM', 1).alpha).toBeGreaterThan(groundShadow('SWARM', 2).alpha);
  });
});

describe('ships in transit fly on their own layer (owner 2026-12-06, plan §3)', () => {
  it('lifts a moving ship by exactly 1.1 tiles, and leaves a standing one alone', () => {
    expect(TRANSIT_LIFT).toBe(1.1);
    for (const [jumper, atWall] of [[false, false], [true, false], [false, true]] as const) {
      const standing = cruiseHeight({ idx: 3, jumper, atWall, moving: false });
      expect(cruiseHeight({ idx: 3, jumper, atWall, moving: true })).toBeCloseTo(standing + 1.1, 9);
    }
  });

  const unit = (over: Partial<SiegeUnit>): SiegeUnit => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 10.5, y: 10.5 });
    return Object.assign(s.units[0]!, over);
  };

  /** Owner 2026-12-11: "the ships suddenly rise as the base battle begins": the two phases must read as one battle. */
  it('flies on the field at the very height the siege gives it the moment it lands there, every ship type', () => {
    for (const ship of SHIP_TYPES) {
      const s = createSiege({ layout: [], seed: 1 });
      deployShip(s, { ship, level: 1, x: 10.5, y: 10.5 });
      for (const u of s.units) {
        const siegeFirst = cruiseHeight({ idx: u.idx, jumper: u.jumper, atWall: false, moving: inTransit(u) });
        expect(fieldHeight(u.idx, ship), ship).toBeCloseTo(siegeFirst, 9);
      }
    }
  });

  it('is in transit until it stands at its place for its target, and again when it leaves it', () => {
    expect(inTransit(unit({}))).toBe(true);
    const there = unit({ target: { kind: 'BUILDING', idx: 4 }, placedFor: 4, placeX: 10.5, placeY: 10.5 });
    expect(inTransit(there)).toBe(false);
    expect(inTransit(Object.assign(there, { x: 10.54 }))).toBe(false);
    expect(inTransit(Object.assign(there, { x: 10.6 }))).toBe(true);
    // Placed for another target than it has now: moving to the new one.
    expect(inTransit(Object.assign(there, { x: 10.5, target: { kind: 'BUILDING', idx: 5 } }))).toBe(true);
    // No place claimed: it stands where it got within reach, which counts as standing.
    expect(inTransit(unit({ target: { kind: 'BUILDING', idx: 4 }, placedFor: 4 }))).toBe(false);
  });

  it('eases to its height over 0.45 s, both ways', () => {
    let up = 2;
    for (let i = 0; i < 27; i++) up = easeHeight(up, 3.1, 1 / 60);
    expect(up).toBeGreaterThan(2 + 1.1 * 0.94);
    expect(up).toBeLessThan(3.1);
    let down = 3.1;
    for (let i = 0; i < 27; i++) down = easeHeight(down, 2, 1 / 60);
    expect(down).toBeLessThan(2 + 1.1 * 0.06);
    expect(easeHeight(2, 2, 0.1)).toBe(2);
    expect(easeHeight(2, 5, 0)).toBe(2);
  });
});

/**
 * Owner 2026-12-08 (night): "every ship blue in battle makes them hard to tell apart"; "the outline goes round every part,
 * I want the outer border, a silhouette, black"; "a small blue / red mark on top says whose"; "not white: shiny
 * titanium metal". The team moves from the paint to a small mark; the type keeps its own paint.
 */
describe('v2 ships: type by its own colour, team by a mark, a border in the hull\'s colour', () => {
  it('a hull keeps its own paint on either side; a hit flashes it brighter', () => {
    expect(hullTint('ATTACK', 0).getHex()).toBe(hullTint('DEFENSE', 0).getHex());
    expect(hullTint('ATTACK', 0).getHex()).toBe(0xffffff);
    expect(hullTint('DEFENSE', 1).r).toBeGreaterThan(1.5);
    // Savaş okunabilirliği R9 (owner 2026-12-17, may be taken back): in battle a white hull is bare titanium, a fifth darker.
    expect(hullTint('ATTACK', 0, 0.8).getHex()).toBe(new THREE.Color(0.8, 0.8, 0.8).getHex());
  });

  it('a white hull is bordered in black (owner 2026-12-15: "Beyaz gemilerin outline rengi siyah olmalı")', () => {
    for (const ship of ['SWARM', 'GUARDIAN'] as const) {
      const l = outlineOf(ship).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l;
      expect(l, ship).toBeLessThan(0.1);
    }
  });

  it('each hull wears the colour of its own texture, and its border is that colour a tone lighter', () => {
    for (const ship of SHIP_TYPES.filter((t) => t !== 'SWARM' && t !== 'GUARDIAN')) {
      const own = new THREE.Color(HULL_COLOR[ship]);
      const border = outlineOf(ship);
      const a = own.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), b = border.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
      expect(b.l).toBeGreaterThan(a.l + 0.08);
      expect(b.l).toBeLessThan(a.l + 0.3);
      // The same colour: the same hue (a grey hull keeps a grey border).
      if (a.s > 0.15) expect(Math.min(Math.abs(a.h - b.h), 1 - Math.abs(a.h - b.h))).toBeLessThan(0.02);
    }
    // From the textures (owner: "texture'ı kırmızı olan geminin rengi kırmızı"; 2026-12-15 hulls measured off their renders).
    const hsl = (ship: ShipType) => new THREE.Color(HULL_COLOR[ship]).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const hue = (ship: ShipType) => hsl(ship).h * 360;
    const red = (ship: ShipType) => Math.min(hue(ship), 360 - hue(ship));
    for (const ship of ['ASSASSIN', 'HUNTER', 'LANCER'] as const) expect(red(ship), ship).toBeLessThan(15);
    for (const ship of ['SWARM', 'GUARDIAN'] as const) expect(hsl(ship).s, ship).toBeLessThan(0.12); // the white hulls
    expect(hue('SNIPER')).toBeGreaterThan(90);
    expect(hue('SNIPER')).toBeLessThan(150);
    expect(hue('BOMBER')).toBeGreaterThan(15);
    expect(hue('BOMBER')).toBeLessThan(40);
    expect(hue('REPAIR')).toBeGreaterThan(35);
    expect(hue('REPAIR')).toBeLessThan(55);
    expect(hue('BULWARK')).toBeGreaterThan(195);
    expect(hue('BULWARK')).toBeLessThan(230);
    // The owner's hulls of 2026-12-24: acid lime, ice-blue glass, gold.
    for (const [ship, from, to] of [['HOOK', 62, 82], ['MIRROR', 198, 212], ['COLOSSUS', 38, 50]] as const) {
      expect(hue(ship), ship).toBeGreaterThan(from);
      expect(hue(ship), ship).toBeLessThan(to);
    }
    for (const ship of ['SHIELD', 'SHREDDER'] as const) { expect(hue(ship), ship).toBeGreaterThan(175); expect(hue(ship), ship).toBeLessThan(200); }
  });

  it('no two hulls wear the same colour', () => {
    const seen = new Set(SHIP_TYPES.map((s) => HULL_COLOR[s]));
    expect(seen.size).toBe(SHIP_TYPES.length);
  });

  it('the border is thin: a device pixel thinner than 1.05 px on a 3× phone (owner 2026-12-08: "1px daha incelt")', () => {
    expect(OUTLINE_PX).toBeCloseTo(0.7, 5);
  });

  /**
   * Owner 2026-12-09 (M2): "Görünmez gemilerin effecti saçma olmuş. Yarıktaki görünmezlik effectini incele benzer uygun
   * bir şekilde yap." The Yarık's cloak: the hull bends the light, only its grazing edges shimmer, a wave running
   * through them; added light, never a solid shape. Here in its side's colour, so whose it is still reads.
   */
  it('a ship in stealth is readable from above: a translucent silhouette with bright shimmering edges in its side\'s colour (owner 2026-12-09 M2, 2026-12-14)', () => {
    const cloak = cloakMaterial();
    expect(cloak.blending).toBe(THREE.AdditiveBlending);
    expect(cloak.transparent).toBe(true);
    expect(cloak.depthWrite).toBe(false);
    expect(cloak.toneMapped).toBe(false);
    expect(cloak.vertexShader).toContain('instanceMatrix');
    expect(cloak.vertexShader).toContain('instanceColor');
    // Fresnel edge shimmer with a subtle ghost interior so top-down ships never fade out of sight.
    expect(cloak.fragmentShader).toMatch(/pow\(clamp\(1\.0 - abs\(dot\(/);
    expect(cloak.fragmentShader).toContain('uTime');
    expect(cloak.uniforms.uTime).toBeDefined();
    expect(CLOAK_LOOK.core).toBeGreaterThanOrEqual(0.2);
    expect(CLOAK_LOOK.core).toBeLessThanOrEqual(0.35);
    expect(CLOAK_LOOK.rimPower).toBeLessThanOrEqual(1.8);
    expect(CLOAK_LOOK.rimGain).toBeGreaterThanOrEqual(1.0);
    expect(CLOAK_LOOK.waveBase - CLOAK_LOOK.waveAmp).toBeGreaterThanOrEqual(0.5);
    expect(cloak.fragmentShader).toContain(CLOAK_LOOK.core.toFixed(2));
    expect(cloak.fragmentShader).toContain(CLOAK_LOOK.rimPower.toFixed(2));
    const own = cloakTint('ATTACK'), foe = cloakTint('DEFENSE');
    expect(own.b).toBeGreaterThan(own.r);
    expect(foe.r).toBeGreaterThan(foe.b);
  });

  it('each side has a mark of its own colour, small, just over the hull', () => {
    expect(TEAM_MARK.ATTACK).not.toBe(TEAM_MARK.DEFENSE);
    expect(new THREE.Color(TEAM_MARK.ATTACK).b).toBeGreaterThan(new THREE.Color(TEAM_MARK.ATTACK).r);
    expect(new THREE.Color(TEAM_MARK.DEFENSE).r).toBeGreaterThan(new THREE.Color(TEAM_MARK.DEFENSE).b);
    for (const ship of ['SWARM', 'SHIELD'] as const) {
      const over = markHeight(2, ship);
      expect(over).toBeGreaterThan(2);
      expect(over).toBeLessThan(2 + shipLook(ship));
    }
    // A Commander Ship's stays as large as it was: one ship a side, looked for in the crowd.
    expect(COMMANDER_MARK.max).toBeGreaterThan(MARK_MAX_PX * 2);
    expect(MARK_MAX_PX).toBeLessThanOrEqual(14);
  });

  /** Owner 2026-12-09: "mavi ve kırmızı badge'ler neredeyse gözükmüyor", the example a small solid dot, "çok fazla da büyük olmasın". */
  it('the mark is a solid dot a few pixels across at the battle\'s usual zoom, about 40 % smaller than 6 px (owner 2026-12-31: it covered the nose)', () => {
    // A field framed round a big fleet (60+ ships): about 11.5 px a tile (measured in the game, 2026-12-09).
    expect(markPx(11.5)).toBe(MARK_MAX_PX);
    expect(MARK_MAX_PX).toBeGreaterThanOrEqual(3.5);
    expect(MARK_MAX_PX).toBeLessThanOrEqual(4);
  });

  /** Owner 2026-12-09 M7: zoomed out the ships shrank and the marks did not, "gemi boyutu/badge oranı saçma". */
  it('the mark grows and shrinks with the ships as the camera comes in or goes out, never lost, never shouting', () => {
    // Between its floor and its ceiling the mark keeps the ships' scale.
    expect(markPx(10) / markPx(9)).toBeCloseTo(10 / 9, 6);
    expect(markPx(1)).toBe(MARK_MIN_PX);
    expect(markPx(500)).toBe(MARK_MAX_PX);
    // Over the siege the mark hangs clear of its ship, so it covers nothing there and need not shrink further.
    expect(MARK_MIN_PX).toBeGreaterThanOrEqual(3.2);
  });

  /** Owner 2026-12-09 M4: "mavi kırmızı badgelerin rengi çok çirkin. Daha hoş kırmızı ve mavi seç". */
  it('the sides\' marks are a clean azure and a crimson, saturated and mid-light, never sky blue or tomato', () => {
    const hsl = (c: string) => new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const blue = hsl(TEAM_MARK.ATTACK), red = hsl(TEAM_MARK.DEFENSE);
    expect(blue.h * 360).toBeGreaterThanOrEqual(212);
    expect(blue.h * 360).toBeLessThanOrEqual(225);
    const redHue = red.h * 360;
    expect(redHue >= 345 || redHue <= 2).toBe(true);
    // Owner 2026-12-11: "a little lighter; too dark, it jars": lighter, the same hues.
    for (const c of [blue, red]) {
      expect(c.s).toBeGreaterThanOrEqual(0.8);
      expect(c.l).toBeGreaterThanOrEqual(0.68);
      expect(c.l).toBeLessThanOrEqual(0.74);
    }
    expect(TEAM_MARK.ATTACK.toLowerCase()).not.toBe('#4fb2ff');
    expect(TEAM_MARK.DEFENSE.toLowerCase()).not.toBe('#ff4b3e');
  });

  it('the hulls are bare titanium: metal that catches the sky, not paint lit white', () => {
    expect(HULL_METAL.metalness).toBeGreaterThanOrEqual(0.7);
    expect(HULL_METAL.roughness).toBeLessThanOrEqual(0.45);
    expect(HULL_METAL.selfLit).toBeLessThanOrEqual(0.08);
  });
});

/**
 * Owner 2026-12-09 R4: "can göstergesi çıkınca badge'ler yok oluyor, can göstergesi badge'in üstüne çıkıyor." Seen straight
 * down (the battle's camera), heights collapse: the bar stands off the hull toward the screen's top instead, clear of the
 * hull and of the mark on it, and it is big enough to read ("birazcık daha belirgin").
 */
describe('a ship\'s health bar on the screen', () => {
  it('stands past the hull\'s top edge and clear of its mark, for every hull', () => {
    for (const ship of SHIP_TYPES) {
      const half = shipLook(ship) / 2;
      expect(SHIP_BAR.lift(ship) - SHIP_BAR.high / 2, ship).toBeGreaterThan(half);
      expect(SHIP_BAR.lift(ship) - SHIP_BAR.high / 2, ship).toBeGreaterThan(MARK_SIZE.tiles / 2);
    }
  });
  // Review B2 (2026-12-15, e954341d): wider than the old 1.1 tiles so it reads, but thinner so it never outweighs the hull.
  it('is wider than the old 1.1 tiles and thin beside the hull', () => {
    expect(SHIP_BAR.wide).toBeGreaterThan(1.1);
    expect(SHIP_BAR.high).toBeGreaterThan(0.15);
    expect(SHIP_BAR.high).toBeLessThan(0.24);
  });
});
