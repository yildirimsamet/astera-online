/**
 * THE FINGERS ON THE BASE, in one place (owner 2026-12-03; measured on CoC, notebook §10.10). Plain numbers in,
 * what they mean out; the scene does the rest. One finger: a still press is a tap, one that moves pans, one held
 * still streams (where ships are dropped) or lifts a thing, one on the chosen thing drags it. Two fingers pinch and turn
 * the view, or, side by side and dragged up or down together, tilt it (a map app's "shove", owner 2026-12-09).
 * Every change of meaning starts from where the fingers are, so nothing on the screen ever leaps.
 */
export type Gesture =
  | { kind: 'tap'; x: number; y: number }
  | { kind: 'badgeTap'; x: number; y: number }
  /** The finger was at (x, y) and moved (dx, dy): in a 3D view a pixel near the horizon is more ground than one near by. */
  | { kind: 'pan'; x: number; y: number; dx: number; dy: number }
  | { kind: 'fling'; x: number; y: number; vx: number; vy: number }
  /** Two fingers side by side went up (dy < 0) or down together by `dy` pixels. */
  | { kind: 'tilt'; dy: number }
  /** Farther apart by `factor` about (x, y), whose middle moved by (dx, dy). */
  /** `turn`: how far the fingers twisted since the last one (radians, clockwise on screen), once past `TWIST_RAD`. */
  | { kind: 'pinch'; factor: number; x: number; y: number; dx: number; dy: number; turn: number }
  | { kind: 'grab'; x: number; y: number }
  | { kind: 'lift'; x: number; y: number }
  | { kind: 'drag'; x: number; y: number }
  | { kind: 'drop'; x: number; y: number }
  | { kind: 'stream'; x: number; y: number }
  | { kind: 'streamEnd' };

export interface GestureRules {
  /** The chosen thing is under this point: a drag moves it. */
  grip: (x: number, y: number) => boolean;
  /** Ships are dropped here: a held press streams them. */
  stream: (x: number, y: number) => boolean;
  /** Something that can be picked up is under this point: a long press lifts it. */
  lift: (x: number, y: number) => boolean;
  /** A floating scene badge sits under this point: clean tap clicks it, drag pans the view. */
  badge?: (x: number, y: number) => boolean;
}

const SLOP_PX = 8;
export const HOLD_MS = 280;
export const STREAM_MS = 130;
const LIFT_MS = 450;
/** A fling reads the finger's last moments; a finger that rested this long before lifting does not fling. */
const FLING_WINDOW_MS = 90;
const FLING_MIN = 120;
/** A pinch turns the view only once its fingers have twisted this far: a plain pinch never tilts the base. */
const TWIST_RAD = (12 * Math.PI) / 180;
/** Two fingers mean nothing until one has moved this far; then they are a tilt or a pinch for good. */
const TWO_SLOP_PX = 10;
/** A tilt's fingers lie side by side: their line is at most this far off the screen's level (a map app's shove). */
const TILT_LEVEL_RAD = (30 * Math.PI) / 180;

interface Finger { x: number; y: number }
type Mode = 'none' | 'press' | 'pan' | 'two' | 'pinch' | 'tilt' | 'drag' | 'stream' | 'spent';

export class Gestures {
  private readonly fingers = new Map<number, Finger>();
  private mode: Mode = 'none';
  /** The finger that drags or streams. */
  private lead = -1;
  private start = { x: 0, y: 0, t: 0, mark: false, badge: false };
  private nextStream = 0;
  private trail: { x: number; y: number; t: number }[] = [];
  /** This pinch's twist so far, and whether it has begun turning the view. */
  private twist = { sum: 0, on: false };
  /** Where each of two fingers was when the second came down. */
  private twoFrom = new Map<number, Finger>();

  constructor(private readonly rules: GestureRules) {}

  /** True while the fingers are moving the camera. */
  get panning(): boolean { return this.mode === 'pan' || this.mode === 'two' || this.mode === 'pinch' || this.mode === 'tilt'; }

  /** A thing of ours under the finger (a mark over a roof) takes the tap itself: pass `mark`. */
  down(id: number, x: number, y: number, t: number, mark = false): Gesture[] {
    if (this.mode === 'drag' || this.mode === 'stream') return [];
    this.fingers.set(id, { x, y });
    if (this.fingers.size === 1) {
      this.mode = 'press';
      this.lead = id;
      this.start = { x, y, t, mark, badge: !mark && (this.rules.badge?.(x, y) ?? false) };
      this.trail = [{ x, y, t }];
      return [];
    }
    this.mode = this.fingers.size === 2 ? 'two' : 'spent';
    this.twist = { sum: 0, on: false };
    this.twoFrom = new Map([...this.fingers].map(([key, f]) => [key, { ...f }]));
    return [];
  }

  move(id: number, x: number, y: number, t: number): Gesture[] {
    const finger = this.fingers.get(id);
    if (!finger) return [];
    const was = { ...finger };
    if (this.mode === 'two') {
      finger.x = x;
      finger.y = y;
      return this.decideTwo();
    }
    if (this.mode === 'tilt') {
      const before = this.pair();
      finger.x = x;
      finger.y = y;
      const after = this.pair();
      return before && after ? [{ kind: 'tilt', dy: after.y - before.y }] : [];
    }
    if (this.mode === 'pinch') {
      const before = this.pair();
      finger.x = x;
      finger.y = y;
      const after = this.pair();
      if (!before || !after) return [];
      return this.pinchStep(before, after);
    }
    finger.x = x;
    finger.y = y;
    switch (this.mode) {
      case 'press': {
        if (Math.hypot(x - this.start.x, y - this.start.y) <= SLOP_PX) return [];
        if (!this.start.mark && !this.start.badge && this.rules.grip(this.start.x, this.start.y)) {
          this.mode = 'drag';
          return [{ kind: 'grab', x: this.start.x, y: this.start.y }, { kind: 'drag', x, y }];
        }
        this.mode = 'pan';
        this.trail = [{ x, y, t }];
        return [{ kind: 'pan', x, y, dx: 0, dy: 0 }];
      }
      case 'pan':
        this.trail.push({ x, y, t });
        if (this.trail.length > 12) this.trail.shift();
        return [{ kind: 'pan', x: was.x, y: was.y, dx: x - was.x, dy: y - was.y }];
      case 'drag': return id === this.lead ? [{ kind: 'drag', x, y }] : [];
      default: return [];
    }
  }

  /** Two fingers that have just begun moving: side by side and both going up or down is a tilt; anything else pinches. */
  private decideTwo(): Gesture[] {
    const [a, b] = [...this.fingers];
    const fromA = a && this.twoFrom.get(a[0]), fromB = b && this.twoFrom.get(b[0]);
    if (!a || !b || !fromA || !fromB) return [];
    const da = { x: a[1].x - fromA.x, y: a[1].y - fromA.y }, db = { x: b[1].x - fromB.x, y: b[1].y - fromB.y };
    const far = Math.max(Math.hypot(da.x, da.y), Math.hypot(db.x, db.y)), near = Math.min(Math.hypot(da.x, da.y), Math.hypot(db.x, db.y));
    if (far < TWO_SLOP_PX) return [];
    // One finger off and the other not yet: wait a little for it (touches come in one finger at a time); a finger that
    // stays put while the other goes on is a thumb-anchored pinch.
    if (near < TWO_SLOP_PX / 2 && far < 2 * TWO_SLOP_PX) return [];
    const before = { x: (fromA.x + fromB.x) / 2, y: (fromA.y + fromB.y) / 2, far: Math.hypot(fromA.x - fromB.x, fromA.y - fromB.y), angle: Math.atan2(fromB.y - fromA.y, fromB.x - fromA.x) };
    const after = this.pair();
    if (!after) return [];
    const level = Math.abs(Math.sin(before.angle)) <= Math.sin(TILT_LEVEL_RAD);
    const together = Math.sign(da.y) === Math.sign(db.y) && da.y !== 0 && Math.abs(da.x) <= Math.abs(da.y) && Math.abs(db.x) <= Math.abs(db.y);
    if (level && together && Math.abs(after.far - before.far) < Math.abs(after.y - before.y)) {
      this.mode = 'tilt';
      return [{ kind: 'tilt', dy: after.y - before.y }];
    }
    this.mode = 'pinch';
    return this.pinchStep(before, after);
  }

  private pinchStep(before: { x: number; y: number; far: number; angle: number }, after: { x: number; y: number; far: number; angle: number }): Gesture[] {
    const step = after.angle - before.angle;
    let turn = step - 2 * Math.PI * Math.round(step / (2 * Math.PI));
    if (!this.twist.on) {
      this.twist.sum += turn;
      this.twist.on = Math.abs(this.twist.sum) > TWIST_RAD;
      turn = this.twist.on ? this.twist.sum : 0;
    }
    return [{ kind: 'pinch', factor: before.far > 0 ? after.far / before.far : 1, x: before.x, y: before.y, dx: after.x - before.x, dy: after.y - before.y, turn }];
  }

  up(id: number, x: number, y: number, t: number): Gesture[] {
    if (!this.fingers.delete(id)) return [];
    if ((this.mode === 'two' || this.mode === 'pinch' || this.mode === 'tilt') && this.fingers.size === 1) {
      const [left] = this.fingers;
      if (left) {
        this.mode = 'pan';
        this.lead = left[0];
        this.trail = [{ ...left[1], t }];
      }
      return [];
    }
    if (this.fingers.size > 0) return [];
    const mode = this.mode;
    this.mode = 'none';
    switch (mode) {
      case 'press': return this.start.mark ? [] : [{ kind: this.start.badge ? 'badgeTap' : 'tap', x: this.start.x, y: this.start.y }];
      case 'drag': return [{ kind: 'drop', x, y }];
      case 'stream': return [{ kind: 'streamEnd' }];
      case 'pan': return this.flung(t);
      default: return [];
    }
  }

  /** The system took the pointer: what was held is let go where it was. */
  cancel(id: number): Gesture[] {
    const finger = this.fingers.get(id);
    if (!finger) return [];
    const mode = this.mode;
    this.fingers.clear();
    this.mode = 'none';
    if (mode === 'drag') return [{ kind: 'drop', x: finger.x, y: finger.y }];
    return mode === 'stream' ? [{ kind: 'streamEnd' }] : [];
  }

  /** Once a frame: what a finger held still means by now. */
  tick(t: number): Gesture[] {
    const finger = this.fingers.get(this.lead);
    if (!finger) return [];
    if (this.mode === 'press' && !this.start.mark && !this.start.badge) {
      const { x, y } = this.start;
      const held = t - this.start.t;
      if (held >= HOLD_MS && this.rules.stream(x, y)) {
        this.mode = 'stream';
        this.nextStream = t + STREAM_MS;
        return [{ kind: 'stream', x: finger.x, y: finger.y }];
      }
      if (held >= LIFT_MS && this.rules.lift(x, y)) {
        this.mode = 'drag';
        return [{ kind: 'lift', x, y }];
      }
      return [];
    }
    if (this.mode !== 'stream' || t < this.nextStream) return [];
    this.nextStream = t + STREAM_MS;
    return [{ kind: 'stream', x: finger.x, y: finger.y }];
  }

  private pair(): { x: number; y: number; far: number; angle: number } | null {
    const [a, b] = [...this.fingers.values()];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) } : null;
  }

  private flung(t: number): Gesture[] {
    const recent = this.trail.filter((p) => t - p.t <= FLING_WINDOW_MS);
    const first = recent[0];
    const last = recent.at(-1);
    if (!first || !last || last.t <= first.t) return [];
    const seconds = (last.t - first.t) / 1000;
    const vx = (last.x - first.x) / seconds;
    const vy = (last.y - first.y) / seconds;
    return Math.hypot(vx, vy) < FLING_MIN ? [] : [{ kind: 'fling', x: last.x, y: last.y, vx, vy }];
  }
}
