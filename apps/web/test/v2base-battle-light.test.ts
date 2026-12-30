import { describe, expect, it } from 'vitest';
import { LIGHT_SLOTS, flashesOf, litSlots, powerOf, type Flash } from '../src/v2base/battleLight.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/* Review D2/C7 (owner 2026-12-15: "hafif ve cihazı yormayacak ama çirkin görünmeyen"): a blast, a broken barrier and a
 * heavy hit light the deck under them for a moment. The light is a few numbers the ground's shader reads, never a lamp. */

const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'SHOT', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 13, y1: 14, ...over });
const none = () => undefined;
const one = (m: SiegeMoment): Flash => {
  const f = flashesOf(m, none);
  expect(f, m.kind).toHaveLength(1);
  return f[0]!;
};
const warm = (f: Flash) => f.color[0] > f.color[2];
const cold = (f: Flash) => f.color[2] > f.color[0];

describe('what lights the deck', () => {
  it('a lost ship flares warm where it burst, a short flare that does not wash the fight (savaş okunabilirliği R9)', () => {
    const f = one(moment({ kind: 'LOSS', by: 'BULWARK' }));
    expect(warm(f)).toBe(true);
    expect([f.x, f.y]).toEqual([10, 10]);
    expect(f.life).toBe(0.18);
  });

  it('a falling building\'s flash is short too: a quarter second, the command centre\'s a third (R9)', () => {
    expect(one(moment({ kind: 'FALL', by: 'HANGAR', size: 3 })).life).toBe(0.25);
    expect(one(moment({ kind: 'FALL', by: 'COMMAND_CENTER', size: 4 })).life).toBe(0.35);
  });

  it('a bigger hull lights more deck; a falling building more still, the command centre most', () => {
    const small = one(moment({ kind: 'LOSS', by: 'SWARM' }));
    const big = one(moment({ kind: 'LOSS', by: 'BULWARK' }));
    const fall = one(moment({ kind: 'FALL', by: 'HANGAR', size: 3 }));
    const cc = one(moment({ kind: 'FALL', by: 'COMMAND_CENTER', size: 4 }));
    expect(big.reach).toBeGreaterThan(small.reach);
    expect(fall.reach).toBeGreaterThan(big.reach);
    expect(cc.reach).toBeGreaterThan(fall.reach);
    expect(cc.peak).toBeGreaterThanOrEqual(fall.peak);
  });

  it('a shield struck or broken lights blue; a barrier letting go too', () => {
    expect(cold(one(moment({ kind: 'SHATTER', by: 'SHIELD' })))).toBe(true);
    expect(cold(one(moment({ kind: 'BREAK', by: 'WALL' })))).toBe(true);
  });

  it('a bomb, a mortar shell and a blast trap light warm where they land', () => {
    const bomb = one(moment({ kind: 'BLOW', by: 'BOMBER' }));
    expect(warm(bomb)).toBe(true);
    expect([bomb.x, bomb.y]).toEqual([13, 14]);
    expect(bomb.delay).toBe(0);
    expect(one(moment({ kind: 'BLOW', by: 'BOMBER', flight: 0.6 })).delay).toBe(0.6);
    expect(warm(one(moment({ kind: 'BURST', by: 'MORTAR', from: undefined })))).toBe(true);
    expect(warm(one(moment({ kind: 'TRAP', by: 'PLASMA_MINE', x1: 10, y1: 10 })))).toBe(true);
  });

  it('the crowd of ordinary shots, aims, mends and spring shoves lights nothing (it would flicker the whole deck)', () => {
    for (const m of [moment({}), moment({ kind: 'AIM' }), moment({ kind: 'HEAL', by: 'REPAIR' }), moment({ kind: 'BLOW', by: 'SWARM' }), moment({ kind: 'TRAP', by: 'PULSE_SPRING' })]) {
      expect(flashesOf(m, none), `${m.kind} ${m.by ?? ''}`).toEqual([]);
    }
  });

  it('lights from the height the blast is drawn at', () => {
    const f = flashesOf(moment({ kind: 'LOSS', by: 'SNIPER' }), () => ({ x: 11, y: 12, h: 5, yaw: 0, width: 1 }));
    expect(f[0]).toMatchObject({ x: 11, y: 12, h: 5 });
  });
});

describe('how a flash burns down', () => {
  const f = one(moment({ kind: 'LOSS', by: 'BULWARK' }));

  it('is dark before its delay, flares in a few hundredths of a second, then dies by the end of its life', () => {
    const late: Flash = { ...f, delay: 0.5 };
    expect(powerOf(late, 0.4)).toBe(0);
    expect(powerOf(f, 0.01)).toBeGreaterThan(0);
    expect(powerOf(f, 0.03)).toBeCloseTo(f.peak, 1);
    expect(powerOf(f, f.life * 0.5)).toBeLessThan(f.peak * 0.5);
    expect(powerOf(f, f.life)).toBe(0);
    expect(powerOf(f, f.life + 1)).toBe(0);
  });
});

describe('the slots the deck reads', () => {
  const flash = (x: number, peak: number): Flash => ({ x, y: 0, h: 2, reach: 3, color: [1, 0.5, 0.2], peak, life: 0.4, delay: 0 });

  it('keeps at most the slots there are, the brightest now, and forgets the dead', () => {
    const live = Array.from({ length: 12 }, (_, i) => ({ flash: flash(i, i + 1), age: 0.05 }));
    const dead = { flash: flash(99, 50), age: 2 };
    const { slots, kept } = litSlots([...live, dead]);
    expect(slots).toHaveLength(LIGHT_SLOTS);
    expect(slots.map((s) => s.x).sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
    expect(kept).not.toContain(dead);
    expect(kept).toHaveLength(12);
  });

  it('keeps a flash that has not started yet, without lighting it', () => {
    const waiting = { flash: { ...flash(1, 1), delay: 0.5 }, age: 0.1 };
    const { slots, kept } = litSlots([waiting]);
    expect(slots).toEqual([]);
    expect(kept).toEqual([waiting]);
  });
});
