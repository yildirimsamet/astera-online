// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Hands, Point } from '../src/v2base/CameraRig.js';
import { LAND_ROADS } from '../src/v2base/moonRoads.generated.js';
import { roadLine } from '../src/v2base/moonLand.js';
import { GAP, chimeRate, facing, followSpring, newTraffic, pulse, stepTraffic, takeCar, toyAt, withLand, type Car, type LandHands, type Toy } from '../src/v2base/landLife.js';

/**
 * THE LAND ANSWERS THE FINGER (owner 2026-12-25: "yolda arabalar hareket etse, etkileşime geçebilsek... tıklamalı
 * sürüklemeli"). What drives and what is touched, as numbers; `LandLife` draws it. All of it is play: nothing here is won.
 */
const lines = LAND_ROADS.map(roadLine);
/** How far each car is behind the next one on its road, going round. */
const gaps = (cars: readonly Car[]): number[] => cars.map((c) => {
  const length = lines[c.road]!.length;
  const ahead = cars.filter((o) => o !== c && o.road === c.road).map((o) => (((o.at - c.at) % length) + length) % length);
  return Math.min(length, ...ahead);
});
const run = (cars: Car[], seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 30) { stepTraffic(cars, lines, 1 / 30); each?.(); }
};

describe('the traffic round the base', () => {
  it('every road has someone on it, the road round the deck the most, all of them on the move', () => {
    const cars = newTraffic(lines);
    const on = lines.map((_, r) => cars.filter((c) => c.road === r).length);
    expect(Math.min(...on)).toBeGreaterThan(0);
    expect(Math.max(...on)).toBe(on[0]);
    const from = cars.map((c) => c.at);
    run(cars, 5);
    cars.forEach((c, i) => { expect(c.at - from[i]!).toBeGreaterThan(5); });
  });

  it('a fast one comes up behind a slow one and stays behind it: never through it, however long they drive', () => {
    const cars = newTraffic(lines);
    run(cars, 240, () => { expect(Math.min(...gaps(cars))).toBeGreaterThan(GAP * 0.95); });
  });

  it('a held one stands still under the finger; those behind it queue up, and drive on once it is let go', () => {
    const cars = newTraffic(lines);
    const held = cars.find((c) => c.road === 0)!;
    takeCar(cars, held, lines, held.at, 1 / 30);
    const at = held.at;
    // Time for the furthest to come all the way round.
    run(cars, 100, () => {
      takeCar(cars, held, lines, held.at, 1 / 30);
      expect(Math.min(...gaps(cars))).toBeGreaterThan(GAP * 0.95);
    });
    expect(held.at).toBe(at);
    const queue = cars.filter((c) => c.road === 0);
    expect(queue.filter((c) => c.speed < 0.05).length).toBe(queue.length);
    held.held = false;
    run(cars, 12);
    expect(queue.every((c) => c.speed > 1)).toBe(true);
  });

  it('dragged, it goes where the finger goes, both ways, but never through its neighbours: it says when it runs up against one', () => {
    const cars = newTraffic(lines);
    const [a, b] = cars.filter((c) => c.road === 0).sort((x, y) => x.at - y.at) as [Car, Car];
    expect(takeCar(cars, a, lines, a.at + 1, 1 / 30)).toBe(false);
    expect(takeCar(cars, a, lines, a.at - 2, 1 / 30)).toBe(false);
    const free = b.at - a.at;
    expect(takeCar(cars, a, lines, a.at + free + 4, 1 / 30)).toBe(true);
    expect(b.at - a.at).toBeCloseTo(GAP, 6);
  });

  it('let go while it moves, it runs on with the finger\'s speed and settles back to its own', () => {
    const cars = newTraffic(lines);
    const car = cars.find((c) => c.road === 1)!;
    for (let i = 0; i < 20; i++) takeCar(cars, car, lines, car.at + 0.3, 1 / 30); // nine tiles a second
    car.held = false;
    stepTraffic(cars, lines, 1 / 30);
    expect(car.speed).toBeGreaterThan(car.cruise * 2);
    run(cars, 6);
    expect(car.speed).toBeCloseTo(car.cruise, 1);
  });

  it('a hidden tab\'s one long frame moves nobody through anybody', () => {
    const cars = newTraffic(lines);
    stepTraffic(cars, lines, 90);
    expect(Math.min(...gaps(cars))).toBeGreaterThan(GAP * 0.95);
  });
});

describe('the road under a finger', () => {
  it('finds how far round the finger is, near where the car is, so a drag never jumps over to the road\'s other side', () => {
    const line = roadLine([[0, 0], [10, 0], [10, 3], [0, 3], [0, 0]]);
    expect(line.length).toBe(26);
    expect(line.near(4, 0.4, 5, 3)).toBeCloseTo(4, 6);
    // Right between the two long sides: the one the car is on.
    expect(line.near(4, 1.5, 5, 3)).toBeCloseTo(4, 6);
    expect(line.near(4, 1.5, 18, 3)).toBeCloseTo(19, 6);
    // Counted on past the round's end, not back from its beginning.
    expect(line.near(1, 0, 25.5, 3)).toBeCloseTo(27, 6);
  });
});

describe('what the finger is on', () => {
  const eye = { x: 0, y: 40, z: 28 };
  const toys: Toy[] = [
    { kind: 'dish', i: 0, x: 0, y: 2, z: 0, r: 1.5 },
    { kind: 'car', i: 3, x: 6, y: -1, z: 0, r: 0.8 },
    { kind: 'shard', i: 1, x: 7.4, y: -1, z: 0, r: 0.5 },
  ];
  it('is the thing the line of sight goes through, however high it stands over the ground point', () => {
    // The dish stands two tiles up: seen from the south its middle covers ground further north.
    expect(toyAt(toys, { wx: 0, wz: -1.4, eye }, 0)).toEqual(toys[0]);
    expect(toyAt(toys, { wx: 0, wz: 4, eye }, 0)).toBeNull();
  });
  it('a finger is thick: near is enough, and of two the one it is nearer to for its size', () => {
    expect(toyAt(toys, { wx: 4.6, wz: 0.7, eye }, 0)).toBeNull();
    expect(toyAt(toys, { wx: 4.6, wz: 0.7, eye }, 0.9)).toEqual(toys[1]);
    expect(toyAt(toys, { wx: 7.3, wz: 0.7, eye }, 0.9)).toEqual(toys[2]);
  });
});

describe('how things answer', () => {
  it('a spring comes to where it is sent, past it first and then still, the same at any frame rate', () => {
    const at = (fps: number) => {
      const s = { x: 0, v: 0 };
      let most = 0;
      for (let i = 0; i < 3 * fps; i++) { followSpring(s, 1, 90, 7, 1 / fps); most = Math.max(most, s.x); }
      return { end: s.x, most };
    };
    for (const fps of [20, 60, 120]) {
      expect(at(fps).end).toBeCloseTo(1, 2);
      expect(at(fps).most).toBeGreaterThan(1.1);
      expect(at(fps).most).toBeCloseTo(at(120).most, 1);
    }
  });

  it('a turned thing takes the short way round', () => {
    expect(facing(3, -3)).toBeCloseTo(3 + (2 * Math.PI - 6), 9);
    expect(facing(0.2, 0.5)).toBeCloseTo(0.5, 9);
  });

  it('a struck crystal is at its brightest at once and dies away; before the wave reaches it, dark', () => {
    expect(pulse(-0.1)).toBe(0);
    expect(pulse(0)).toBe(1);
    expect(pulse(0.4)).toBeLessThan(pulse(0.1));
    expect(pulse(4)).toBeLessThan(0.01);
  });

  it('the bigger the crystal the deeper its note, all of one scale, inside what the mixer plays', () => {
    const rates = [3.6, 2.4, 1.6, 1].map(chimeRate);
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeGreaterThan(rates[i - 1]!);
    const tones = [0, 2, 4, 7, 9];
    for (const r of rates) {
      expect(r).toBeGreaterThanOrEqual(0.5);
      expect(r).toBeLessThanOrEqual(2);
      const semi = Math.round(12 * Math.log2(r));
      expect(12 * Math.log2(r)).toBeCloseTo(semi, 6);
      expect(tones).toContain(((semi % 12) + 12) % 12);
    }
  });
});

describe('whose finger it is: the base\'s or the land\'s', () => {
  const at = (wx: number, wz: number): Point => ({ wx, wz, sx: 0, sy: 0, eye: { x: 0, y: 40, z: 28 } });
  const setup = (over: Partial<Hands> = {}, on = true) => {
    const heard: string[] = [];
    const say = (what: string) => () => { heard.push(what); };
    const base: Hands = { tap: say('base tap'), grab: say('base grab'), drag: say('base drag'), drop: say('base drop'), grip: () => false, liftable: () => false, ...over };
    const land: LandHands = { press: say('land press'), tap: say('land tap'), grip: ({ wx }) => wx > 30, grab: say('land grab'), drag: say('land drag'), drop: say('land drop') };
    const hold = { taken: null };
    /** The hands as one drawing of the screen makes them: the shell makes new ones every time. */
    const drawn = () => withLand(base, () => (on ? land : null), hold);
    return { heard, hands: drawn(), drawn };
  };

  it('a tap out on the land reaches the land, and the base too (it lets go of what was chosen); one on the deck only the base', () => {
    const { heard, hands } = setup();
    hands.tap?.(at(30, 2));
    expect(heard).toEqual(['base tap', 'land tap']);
    heard.length = 0;
    hands.tap?.(at(3, 2));
    expect(heard).toEqual(['base tap']);
  });

  it('the land is told the moment a finger comes down on it, so a truck pressed is the truck taken however far it drives on', () => {
    const { heard, hands } = setup();
    hands.press?.(at(30, 2));
    hands.press?.(at(3, 2));
    expect(heard).toEqual(['land press']);
  });

  it('a building whose roof stands over the land is still the building', () => {
    const { heard, hands } = setup({ liftable: () => true });
    hands.tap?.(at(-20, -20));
    expect(heard).toEqual(['base tap']);
    expect(hands.grip?.(at(31, 0))).toBe(false);
  });

  it('a drag that begins on something of the land is the land\'s to its end; the next one is asked again', () => {
    const { heard, hands } = setup();
    expect(hands.grip?.(at(31, 0))).toBe(true);
    hands.grab?.(at(31, 0)); hands.drag?.(at(2, 0)); hands.drop?.(at(2, 0));
    expect(heard).toEqual(['land grab', 'land drag', 'land drop']);
    heard.length = 0;
    expect(hands.grip?.(at(25, 0))).toBe(false);
  });

  it('a drag goes on through the screen being drawn anew under it (it is, every second): the truck is not left hanging', () => {
    const { heard, hands, drawn } = setup();
    expect(hands.grip?.(at(31, 0))).toBe(true);
    hands.grab?.(at(31, 0));
    drawn().drag?.(at(33, 0));
    drawn().drop?.(at(33, 0));
    expect(heard).toEqual(['land grab', 'land drag', 'land drop']);
    heard.length = 0;
    drawn().drag?.(at(33, 0));
    expect(heard).toEqual(['base drag']);
  });

  it('what the player holds or drags on the base comes first', () => {
    const { heard, hands } = setup({ grip: () => true });
    expect(hands.grip?.(at(31, 0))).toBe(true);
    hands.grab?.(at(31, 0)); hands.drop?.(at(31, 0));
    expect(heard).toEqual(['base grab', 'base drop']);
  });

  it('while the land is not to be played with, the fingers are the base\'s alone', () => {
    const { heard, hands } = setup({}, false);
    hands.tap?.(at(30, 2));
    expect(hands.grip?.(at(31, 0))).toBe(false);
    expect(heard).toEqual(['base tap']);
  });
});
