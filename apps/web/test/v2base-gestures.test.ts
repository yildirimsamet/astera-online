import { describe, expect, it } from 'vitest';
import { Gestures, type Gesture } from '../src/v2base/gestures.js';

/**
 * ONE OWNER OF THE FINGERS (owner 2026-12-03: "ikinci parmağı bastığımda ekran sekiyor", "üs dışından kaydıramıyorum",
 * "basılı tutulabiliyor mu?"). Measured on CoC: a press that moves at once pans from anywhere, a still press held
 * drops ships one after another and then along the finger's path, two fingers pinch without a jump, and a chosen
 * building under the finger is dragged.
 */
const make = (over: Partial<ConstructorParameters<typeof Gestures>[0]> = {}) => new Gestures({ grip: () => false, stream: () => false, lift: () => false, ...over });
const kinds = (list: readonly Gesture[]) => list.map((g) => g.kind);

describe('v2 base gestures', () => {
  it('a press that barely moves is a tap where it began', () => {
    const g = make();
    expect(g.down(1, 100, 100, 0)).toEqual([]);
    expect(g.move(1, 103, 102, 40)).toEqual([]);
    expect(g.up(1, 103, 102, 90)).toEqual([{ kind: 'tap', x: 100, y: 100 }]);
  });

  it('a press that moves pans by exactly what the finger moved after it is known to be a pan, with no leap of the slop', () => {
    const g = make();
    g.down(1, 100, 100, 0);
    const first = g.move(1, 112, 100, 16);
    expect(first).toEqual([{ kind: 'pan', x: 112, y: 100, dx: 0, dy: 0 }]);
    // Where the finger was comes with the step: in a 3D view a pixel near the horizon is more ground than one close by.
    expect(g.move(1, 120, 105, 32)).toEqual([{ kind: 'pan', x: 112, y: 100, dx: 8, dy: 5 }]);
    expect(kinds(g.up(1, 120, 105, 40))).toEqual(['fling']);
  });

  it('a finger that stopped before it lifted does not fling', () => {
    const g = make();
    g.down(1, 0, 0, 0);
    g.move(1, 40, 0, 16);
    g.move(1, 80, 0, 32);
    expect(g.up(1, 80, 0, 300)).toEqual([]);
  });

  it('a fling carries the speed of the last moments, in px per second', () => {
    const g = make();
    g.down(1, 0, 0, 0);
    for (let i = 1; i <= 6; i++) g.move(1, i * 20, 0, i * 16);
    const [fling] = g.up(1, 120, 0, 97);
    expect(fling).toMatchObject({ kind: 'fling' });
    if (fling?.kind !== 'fling') throw new Error('no fling');
    expect(fling.vx).toBeGreaterThan(1000);
    expect(fling.vx).toBeLessThan(1500);
    expect(fling.vy).toBe(0);
    expect(fling.x).toBe(120);
    expect(fling.y).toBe(0);
  });

  it('a second finger turns a pan into a pinch without moving the view at that instant', () => {
    const g = make();
    g.down(1, 100, 100, 0);
    g.move(1, 130, 100, 16);
    expect(g.down(2, 230, 100, 30)).toEqual([]);
    // Neither finger moved: nothing moves.
    expect(g.move(2, 230, 100, 40)).toEqual([]);
    // Spread evenly: twice as far apart, same middle.
    expect(g.move(1, 80, 100, 50)).toEqual([{ kind: 'pinch', factor: 1.5, x: 180, y: 100, dx: -25, dy: 0, turn: 0 }]);
    expect(g.move(2, 280, 100, 50)).toEqual([{ kind: 'pinch', factor: 200 / 150, x: 155, y: 100, dx: 25, dy: 0, turn: 0 }]);
  });

  it('a pinch reports how much farther apart the fingers are than a moment before, about their middle', () => {
    const g = make();
    g.down(1, 0, 0, 0);
    g.down(2, 100, 0, 5);
    const [p] = g.move(2, 200, 0, 20);
    expect(p).toEqual({ kind: 'pinch', factor: 2, x: 50, y: 0, dx: 50, dy: 0, turn: 0 });
  });

  /** Owner 2026-12-08: "üs üzerinde ekranı döndürebilmeliyim" — two fingers twist the base round. */
  it('a pinch turns only once the fingers have twisted past 12°, so a plain pinch never turns the base', () => {
    const g = make();
    g.down(1, 0, 0, 0);
    g.down(2, 100, 0, 5);
    expect(g.move(2, 120, 0, 10)).toMatchObject([{ kind: 'pinch', turn: 0 }]);
    const deg = (d: number) => (d * Math.PI) / 180;
    const at = (d: number): [number, number] => [120 * Math.cos(deg(d)), 120 * Math.sin(deg(d))];
    const [small] = g.move(2, ...at(8), 20);
    expect(small).toMatchObject({ kind: 'pinch', turn: 0 });
    const [past] = g.move(2, ...at(30), 30);
    if (past?.kind !== 'pinch') throw new Error('no pinch');
    // Engaged: the whole twist so far comes through at once, so the base catches up with the fingers.
    expect(past.turn).toBeCloseTo(deg(30), 4);
    const [more] = g.move(2, ...at(50), 40);
    if (more?.kind !== 'pinch') throw new Error('no pinch');
    expect(more.turn).toBeCloseTo(deg(20), 4);
  });

  /**
   * Owner 2026-12-09: the base tilts like a map app (Google Maps, Mapbox "shove"): two fingers side by side drag up or
   * down together. A tilt is its own gesture, never mixed with a pinch or a turn.
   */
  it('two fingers side by side dragged up together tilt, and only tilt', () => {
    const g = make();
    g.down(1, 100, 400, 0);
    g.down(2, 200, 410, 5);
    expect(g.move(1, 100, 396, 10)).toEqual([]);
    const first = [...g.move(2, 201, 396, 15), ...g.move(1, 101, 380, 20)];
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(kinds(first))).toEqual(new Set(['tilt']));
    expect(first[0]).toEqual({ kind: 'tilt', dy: -17 });
    const [next] = g.move(2, 205, 370, 30);
    expect(next).toEqual({ kind: 'tilt', dy: -13 });
    // Locked to a tilt: spreading the fingers now does not zoom or turn.
    expect(kinds(g.move(2, 260, 300, 40))).toEqual(['tilt']);
    expect(g.panning).toBe(true);
  });

  it('a tilt reports how far the fingers\' middle went up or down since the start, all of it, once it is known', () => {
    const g = make();
    g.down(1, 100, 400, 0);
    g.down(2, 200, 400, 5);
    g.move(1, 100, 394, 10);
    const [t] = g.move(2, 200, 388, 15);
    expect(t).toEqual({ kind: 'tilt', dy: -9 });
  });

  it('one finger held still while the other moves away is a pinch, once that finger has gone far enough to tell', () => {
    const g = make();
    g.down(1, 100, 400, 0);
    g.down(2, 200, 400, 5);
    expect(g.move(2, 200, 386, 10)).toEqual([]);
    expect(kinds(g.move(2, 200, 370, 15))).toEqual(['pinch']);
  });

  it('fingers going opposite ways, or lined up up and down the screen, pinch and turn rather than tilt', () => {
    const apart = make();
    apart.down(1, 100, 400, 0);
    apart.down(2, 200, 400, 5);
    expect(new Set(kinds([...apart.move(1, 100, 420, 10), ...apart.move(2, 200, 380, 15)]))).toEqual(new Set(['pinch']));
    const upright = make();
    upright.down(1, 150, 300, 0);
    upright.down(2, 160, 420, 5);
    expect(new Set(kinds([...upright.move(1, 150, 285, 10), ...upright.move(2, 160, 405, 15)]))).toEqual(new Set(['pinch']));
  });

  it('when one finger of a pinch lifts, the other pans on from where it is: no jump, no tap, no fling from the pinch', () => {
    const g = make();
    g.down(1, 0, 0, 0);
    g.down(2, 100, 0, 5);
    g.move(2, 160, 0, 20);
    expect(g.up(1, 0, 0, 30)).toEqual([]);
    expect(g.move(2, 170, 0, 40)).toEqual([{ kind: 'pan', x: 160, y: 0, dx: 10, dy: 0 }]);
    expect(kinds(g.up(2, 170, 0, 400))).toEqual([]);
  });

  it('two taps with two fingers are no tap at all', () => {
    const g = make();
    g.down(1, 10, 10, 0);
    g.down(2, 60, 10, 10);
    expect(g.up(2, 60, 10, 60)).toEqual([]);
    expect(g.up(1, 10, 10, 70)).toEqual([]);
  });

  it('a finger on the chosen thing drags it from its first real move and lets it go where it lifts; the view stays', () => {
    const g = make({ grip: () => true });
    g.down(1, 50, 50, 0);
    expect(g.move(1, 52, 50, 16)).toEqual([]);
    expect(g.move(1, 70, 50, 32)).toEqual([{ kind: 'grab', x: 50, y: 50 }, { kind: 'drag', x: 70, y: 50 }]);
    expect(g.move(1, 90, 60, 48)).toEqual([{ kind: 'drag', x: 90, y: 60 }]);
    expect(g.up(1, 90, 60, 60)).toEqual([{ kind: 'drop', x: 90, y: 60 }]);
  });

  it('a press on the chosen thing that never moves is still a tap', () => {
    const g = make({ grip: () => true });
    g.down(1, 50, 50, 0);
    expect(g.up(1, 50, 50, 90)).toEqual([{ kind: 'tap', x: 50, y: 50 }]);
  });

  it('a second finger while a thing is dragged is not heard', () => {
    const g = make({ grip: () => true });
    g.down(1, 50, 50, 0);
    g.move(1, 80, 50, 16);
    expect(g.down(2, 200, 200, 20)).toEqual([]);
    expect(g.move(2, 240, 200, 30)).toEqual([]);
    expect(g.up(2, 240, 200, 40)).toEqual([]);
    expect(g.move(1, 90, 50, 50)).toEqual([{ kind: 'drag', x: 90, y: 50 }]);
  });

  it('a thing that can be lifted is picked up by a long press, then follows the finger', () => {
    const g = make({ lift: () => true });
    g.down(1, 50, 50, 0);
    expect(g.tick(300)).toEqual([]);
    expect(g.tick(460)).toEqual([{ kind: 'lift', x: 50, y: 50 }]);
    expect(g.move(1, 56, 50, 480)).toEqual([{ kind: 'drag', x: 56, y: 50 }]);
    expect(g.up(1, 56, 50, 500)).toEqual([{ kind: 'drop', x: 56, y: 50 }]);
  });

  it('a held press streams: one at once when it is known to be held, then about eight a second, along the finger', () => {
    const g = make({ stream: () => true });
    g.down(1, 10, 10, 0);
    expect(g.tick(200)).toEqual([]);
    expect(g.tick(290)).toEqual([{ kind: 'stream', x: 10, y: 10 }]);
    expect(g.tick(350)).toEqual([]);
    expect(g.tick(420)).toEqual([{ kind: 'stream', x: 10, y: 10 }]);
    expect(g.move(1, 60, 10, 430)).toEqual([]);
    expect(g.tick(550)).toEqual([{ kind: 'stream', x: 60, y: 10 }]);
    // The lift is neither a tap nor a fling.
    expect(g.up(1, 60, 10, 560)).toEqual([{ kind: 'streamEnd' }]);
  });

  it('a late frame never pays a burst of missed ships', () => {
    const g = make({ stream: () => true });
    g.down(1, 10, 10, 0);
    g.tick(290);
    expect(g.tick(2000)).toHaveLength(1);
    expect(g.tick(2010)).toEqual([]);
  });

  it('where ships are dropped, a press that moves at once still pans', () => {
    const g = make({ stream: () => true });
    g.down(1, 10, 10, 0);
    expect(g.move(1, 40, 10, 60)).toMatchObject([{ kind: 'pan', dx: 0, dy: 0 }]);
    expect(g.tick(400)).toEqual([]);
  });

  it('a lost pointer drops everything: nothing is left half done', () => {
    const g = make({ grip: () => true });
    g.down(1, 50, 50, 0);
    g.move(1, 80, 50, 16);
    expect(g.cancel(1)).toEqual([{ kind: 'drop', x: 80, y: 50 }]);
    expect(g.move(1, 90, 50, 20)).toEqual([]);
    expect(g.down(2, 0, 0, 30)).toEqual([]);
    expect(kinds(g.up(2, 0, 0, 50))).toEqual(['tap']);
  });

  it('a press that began on a mark over a roof can pan the view but is never a tap on the ground', () => {
    const g = make();
    g.down(1, 10, 10, 0, true);
    expect(g.up(1, 10, 10, 50)).toEqual([]);
    g.down(1, 10, 10, 100, true);
    expect(kinds(g.move(1, 60, 10, 120))).toEqual(['pan']);
  });

  it('a clean tap on a floating scene badge fires badgeTap and never taps the ground', () => {
    const g = make({ badge: () => true, grip: () => true, lift: () => true, stream: () => true });
    expect(g.down(1, 40, 40, 0)).toEqual([]);
    expect(g.move(1, 43, 42, 20)).toEqual([]);
    expect(g.tick(600)).toEqual([]);
    expect(g.up(1, 43, 42, 620)).toEqual([{ kind: 'badgeTap', x: 40, y: 40 }]);
  });

  it('a drag starting on a floating scene badge pans the camera and never fires badgeTap or grabs', () => {
    const g = make({ badge: () => true, grip: () => true, lift: () => true, stream: () => true });
    g.down(1, 40, 40, 0);
    expect(g.move(1, 55, 40, 16)).toMatchObject([{ kind: 'pan', dx: 0, dy: 0 }]);
    expect(g.move(1, 80, 45, 32)).toEqual([{ kind: 'pan', x: 55, y: 40, dx: 25, dy: 5 }]);
    expect(kinds(g.up(1, 80, 45, 40))).toEqual(['fling']);
  });

  it('a pinch starting on a floating scene badge zooms and never fires badgeTap', () => {
    const g = make({ badge: () => true });
    g.down(1, 40, 40, 0);
    g.down(2, 140, 40, 10);
    expect(kinds(g.move(2, 200, 40, 30))).toEqual(['pinch']);
    expect(g.up(1, 40, 40, 50)).toEqual([]);
    expect(g.up(2, 200, 40, 200)).toEqual([]);
  });

  it('reports panning while panning or pinching, and clears it on up, cancel, or drag', () => {
    const g = make();
    expect(g.panning).toBe(false);
    g.down(1, 100, 100, 0);
    expect(g.panning).toBe(false);
    g.move(1, 120, 100, 16);
    expect(g.panning).toBe(true);
    g.down(2, 220, 100, 24);
    expect(g.panning).toBe(true);
    g.up(2, 220, 100, 32);
    expect(g.panning).toBe(true);
    g.up(1, 120, 100, 400);
    expect(g.panning).toBe(false);

    const drag = make({ grip: () => true });
    drag.down(1, 50, 50, 0);
    drag.move(1, 80, 50, 16);
    expect(drag.panning).toBe(false);
  });
});
