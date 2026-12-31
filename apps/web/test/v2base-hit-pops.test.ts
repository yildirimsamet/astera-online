import { describe, expect, it } from 'vitest';
import { HitPops, fireOf, isTracer, motesOf } from '../src/v2base/siegeFx.js';
import { heroActiveMotes } from '../src/v2base/commanderBattleFx.js';
import { flashFrom, flashOf } from '../src/v2base/shipLook.js';

/** Review 2026-12-31: a ship under heavy fire is still a ship, and a solid thing in flight keeps its tail. */
describe('a ship under heavy fire', () => {
  it('bursts at most four or five times a second, however many rounds land', () => {
    const pops = new HitPops();
    let shown = 0;
    for (let i = 0; i < 120; i++) if (pops.shows(7, i / 60)) shown++;
    expect(shown).toBeGreaterThanOrEqual(7);
    expect(shown).toBeLessThanOrEqual(10);
  });

  it('each ship on its own, and the first hit always', () => {
    const pops = new HitPops();
    expect([pops.shows(1, 5), pops.shows(2, 5), pops.shows(1, 5.05), pops.shows(1, 6)]).toEqual([true, true, false, true]);
  });

  it('flashes and lets go, instead of staying white while the hits keep coming', () => {
    let at = Number.NEGATIVE_INFINITY, white = 0;
    for (let i = 0; i < 120; i++) { const now = i / 60; at = flashFrom(at, now); if (flashOf(now - at) > 0.3) white++; }
    expect(white / 120).toBeLessThan(0.45);
    expect(white).toBeGreaterThan(20);
  });
});

describe('a hit\'s burst', () => {
  it('glows orange on the plate, never white-hot over the whole hull; a lost ship\'s blast is', () => {
    const at = { kind: 'HIT', by: 'HUNTER', from: 0, to: 1, x0: 5, y0: 5, x1: 5, y1: 9, amount: 9, weight: 0.4 } as const;
    const pop = motesOf(at, () => undefined).find((m) => m.art === 'HULL')!;
    expect(fireOf(pop, 0).heat).toBeLessThan(0.75);
    expect(fireOf(pop, 1).heat).toBeLessThan(fireOf(pop, 0).heat);
    const blast = motesOf({ kind: 'LOSS', by: 'SHIELD', from: 0, x0: 5, y0: 5, x1: 5, y1: 5 }, () => undefined).find((m) => m.cool)!;
    expect(fireOf(blast, 0).heat).toBe(1);
  });
});

describe('what is drawn as a tracer', () => {
  it('a round of light is; a rocket and a steel cable keep their whole picture', () => {
    const shot = motesOf({ kind: 'BLOW', by: 'SWARM', from: 0, to: 1, x0: 5, y0: 5, x1: 5, y1: 9, hurtApart: true }, () => undefined);
    expect(shot.filter((m) => m.art === 'PULSE').every(isTracer)).toBe(true);
    const salvo = heroActiveMotes({ kind: 'HERO_ACTIVE', by: 'AKINCI', x0: 5, y0: 5, x1: 5, y1: 12, through: [] }, [5, 5, 1.4], [5, 12, 1.4], 0);
    const rockets = salvo.filter((m) => m.art === 'ROCKET');
    expect(rockets.length).toBeGreaterThan(0);
    expect(rockets.some(isTracer)).toBe(false);
    const claw = motesOf({ kind: 'BLOW', by: 'HOOK', from: 0, to: 1, x0: 5, y0: 5, x1: 5, y1: 9, hurtApart: true }, () => undefined);
    const cable = claw.filter((m) => m.art === 'STREAK' && m.glow === 0);
    expect(cable.length).toBeGreaterThan(0);
    expect(cable.some(isTracer)).toBe(false);
  });
});
