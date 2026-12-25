import type { Hands, Point } from './CameraRig.js';
import { LAND, type RoadLine } from './moonLand.js';
import { mote, type Mote } from './siegeFx.js';

/**
 * THE LAND ANSWERS THE FINGER (owner 2026-12-25: trucks that drive and can be played with, things round the base to tap
 * and drag), as numbers; `LandLife.tsx` draws and sounds it. Only play: nothing here is won, spent or sent anywhere.
 */
export interface Car {
  kind: 'truck' | 'scout';
  /** Which of the roads, and how far round it. */
  road: number;
  at: number;
  speed: number;
  /** The speed it drives at when nothing is ahead. */
  cruise: number;
  /** Seconds left of the hurry a tap puts it in. */
  boost: number;
  /** Under a finger: it goes where it is dragged. */
  held: boolean;
}

/** From one car's middle to the next (tiles), at the least. */
export const GAP = 3;
const DRIVE = { truck: 1.9, scout: 2.7, boost: 2.6, pull: 5, ease: 1.1, fling: 11, brakeWithin: 5 } as const;
/** Who drives on each road (`LAND_ROADS`: round the deck, then the crystals, the mine, the solar field, the wreck). */
const ON_ROADS: readonly (readonly Car['kind'][])[] = [['truck', 'scout', 'truck', 'truck', 'scout', 'truck'], ['scout'], ['truck', 'truck'], ['scout'], ['scout']];

export function newTraffic(lines: readonly RoadLine[]): Car[] {
  return ON_ROADS.flatMap((kinds, road) => kinds.map((kind, i): Car =>
    ({ kind, road, at: ((lines[road]?.length ?? 0) * (i + 0.35)) / kinds.length, speed: DRIVE[kind], cruise: DRIVE[kind], boost: 0, held: false })));
}

const round = (v: number, length: number): number => ((v % length) + length) % length;
/** How far the next car on the same road is, ahead (`way` 1) or behind (−1); the whole way round when it is alone. */
function room(cars: readonly Car[], car: Car, length: number, way: 1 | -1): number {
  let least = length;
  for (const o of cars) if (o !== car && o.road === car.road) least = Math.min(least, round((o.at - car.at) * way, length));
  return least;
}

/** A frame of everyone's driving: each to its own speed, slower as it comes up behind another. */
export function stepTraffic(cars: readonly Car[], lines: readonly RoadLine[], seconds: number): void {
  const dt = Math.min(seconds, 0.1);
  for (const car of cars) {
    if (car.held) continue;
    const length = lines[car.road]?.length ?? 0, free = Math.max(0, room(cars, car, length, 1) - GAP);
    car.boost = Math.max(0, car.boost - dt);
    const want = car.cruise * (car.boost > 0 ? DRIVE.boost : 1) * Math.min(1, Math.sqrt(free / DRIVE.brakeWithin));
    // It brakes as brakes do (speed falls with the root of the way left), so it comes to a stand, it does not creep.
    // Quick to pull away and to brake; what a finger flung runs out slowly.
    car.speed += (want - car.speed) * (1 - Math.exp(-(car.speed > car.cruise * DRIVE.boost ? DRIVE.ease : DRIVE.pull) * dt));
    const go = Math.max(-Math.max(0, room(cars, car, length, -1) - GAP), Math.min(free, car.speed * dt));
    if (go < car.speed * dt) car.speed = go / dt;
    car.at += go;
  }
}

/** The finger takes a car to `at` (counted on from where it is), its speed the finger's; true when it runs up against another. */
export function takeCar(cars: readonly Car[], car: Car, lines: readonly RoadLine[], at: number, seconds: number): boolean {
  const length = lines[car.road]?.length ?? 0, want = at - car.at;
  const go = Math.min(Math.max(0, room(cars, car, length, 1) - GAP), Math.max(-Math.max(0, room(cars, car, length, -1) - GAP), want));
  car.held = true;
  car.boost = 0;
  const speed = Math.min(DRIVE.fling, Math.max(-DRIVE.fling, go / Math.max(1e-3, seconds)));
  car.speed += (speed - car.speed) * 0.4;
  car.at += go;
  return Math.abs(want - go) > 0.4;
}

/** Something that answers a finger: what, which of them, a ball round it. */
export interface Toy { kind: 'car' | 'shard' | 'panel' | 'dish' | 'drill' | 'wreck'; i: number; x: number; y: number; z: number; r: number }
/** What the line of sight to a ground point goes through, `thick` (tiles) of finger allowed; of several, the one hit most squarely. */
export function toyAt(toys: readonly Toy[], at: { wx: number; wz: number; eye: { x: number; y: number; z: number } }, thick: number): Toy | null {
  const { eye } = at, dx = at.wx - eye.x, dy = -eye.y, dz = at.wz - eye.z, long = Math.hypot(dx, dy, dz);
  let best: Toy | null = null, least = 1;
  for (const toy of toys) {
    const x = toy.x - eye.x, y = toy.y - eye.y, z = toy.z - eye.z;
    const along = (x * dx + y * dy + z * dz) / long;
    const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)) / (toy.r + thick);
    if (off < least) { least = off; best = toy; }
  }
  return best;
}

export interface Spring { x: number; v: number }
/** A spring's step towards `to`: `stiff` how hard it pulls, `damp` how soon it is still. Cut fine, so any frame rate gives the same. */
export function followSpring(s: Spring, to: number, stiff: number, damp: number, seconds: number): void {
  const left = Math.min(seconds, 0.1), steps = Math.max(1, Math.ceil(left * 240)), dt = left / steps;
  for (let i = 0; i < steps; i++) {
    s.v += ((to - s.x) * stiff - s.v * damp) * dt;
    s.x += s.v * dt;
  }
}

/** The turn nearest to `from` that faces the same way as `to`. */
export const facing = (from: number, to: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How bright a struck crystal still is, `age` seconds after the blow (or the wave from its neighbour) reached it. */
export const pulse = (age: number): number => (age < 0 ? 0 : Math.exp(-age * 2.6));

/** Pentatonic: any two of them sound well together. */
const SCALE = [12, 9, 7, 4, 2, 0, -3, -5, -8, -10, -12];
/** A crystal's note as a playing speed: the tallest an octave down, the smallest an octave up. */
export const chimeRate = (tall: number): number =>
  2 ** (SCALE[Math.min(SCALE.length - 1, Math.max(0, Math.round(((tall - 0.8) / 2.9) * (SCALE.length - 1))))]! / 12);

/** What the land does with a finger (`LandLife`). */
export interface LandHands {
  /** A finger has come down: what is under it now is what it means, though it drives on. */
  press: (at: Point) => void;
  tap: (at: Point) => void;
  /** Something that can be dragged is under the finger. */
  grip: (at: Point) => boolean;
  grab: (at: Point) => void;
  drag: (at: Point) => void;
  drop: () => void;
}

/**
 * The base's hands, and past the deck the land's (`land`: null while it is not to be played with). What the player holds
 * or could pick up on the base comes first. `hold` is whose drag it is, kept by the caller: the base's hands are new with
 * every drawing of the screen, and a drag outlives many of those.
 */
export function withLand(base: Hands, land: () => LandHands | null, hold: { taken: LandHands | null }): Hands {
  const lands = (at: Point): LandHands | null => {
    if (Math.max(Math.abs(at.wx), Math.abs(at.wz)) < LAND.deck || base.liftable?.(at) === true) return null;
    return land();
  };
  return {
    ...base,
    press: (at) => { base.press?.(at); lands(at)?.press(at); },
    tap: (at) => { const its = lands(at); base.tap?.(at); its?.tap(at); },
    grip: (at) => {
      hold.taken = null;
      if (base.grip?.(at) === true) return true;
      const its = lands(at);
      if (its?.grip(at) === true) hold.taken = its;
      return hold.taken !== null;
    },
    grab: (at) => { if (hold.taken) hold.taken.grab(at); else base.grab?.(at); },
    drag: (at) => { if (hold.taken) hold.taken.drag(at); else base.drag?.(at); },
    drop: (at) => { if (hold.taken) hold.taken.drop(); else base.drop?.(at); hold.taken = null; },
  };
}

type At = readonly [x: number, y: number, h: number];
const roll = (k: number): number => { const v = Math.sin(k * 127.1) * 43758.5453; return v - Math.floor(v); };
/**
 * What flies off the land when it is touched, in the battle's own effect sheet. VFX briefs: DUST, a wheel or a finger
 * throws up packed earth, the sheet's smoke puff in the land's slate, low and short, because nothing burns here; CHIPS,
 * the screw bites into ore, its sparks in the ore's orange; SHARDS, a struck crystal sheds splinters of its own colour;
 * SPARKS, the dead ship's broken cables touch.
 */
export function landMotes(kind: 'DUST' | 'CHIPS' | 'SHARDS' | 'SPARKS', [x, y, h]: At, seed: number, big = 1): Mote[] {
  const many = { DUST: 4, CHIPS: 6, SHARDS: 5, SPARKS: 7 }[kind];
  return Array.from({ length: many }, (_, i): Mote => {
    const way = (i + roll(seed + i)) * ((Math.PI * 2) / many), far = (0.5 + 0.6 * roll(seed + i * 7.3)) * big;
    const to = (rise: number): At => [x + Math.cos(way) * far, y + Math.sin(way) * far, h + rise];
    if (kind === 'DUST') return mote('SMOKE', [x, y, h], { to: to(0.25 * big), color: '#8794a8', glow: 0, life: 0.55 + 0.25 * roll(seed + i * 3), size: [0.25 * big, 0.95 * big], turn: way, fade: [0.05, 0.75] });
    const color = { CHIPS: '#ff9a3c', SHARDS: '#7df0ff', SPARKS: '#ffd9a0' }[kind];
    return mote('SPARK', [x, y, h], { to: to(-0.35 * big), lob: 0.7 * big, color, glow: 0.7, life: 0.35 + 0.25 * roll(seed + i * 5), size: [0.2 * big, 0.08 * big], turn: way, fade: [0, 0.5] });
  });
}
