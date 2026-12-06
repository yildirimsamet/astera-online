import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { bobOf } from '../src/v2base/shipLook.js';
import { DIVE_BACK_S, DIVE_S, MOST_OFFSET, RECOIL_BACK_S, RECOIL_S, roleMotion } from '../src/v2base/roleMotion.js';

/**
 * EACH ROLE SHOWS IN HOW IT MOVES (owner 2026-12-06, plan K7): a small offset on the DRAWN position, height and heading,
 * so the engine's place stays true. `seconds` is the clock, `sinceAct` the time since the ship's last blow or heal.
 */
const still = Number.POSITIVE_INFINITY;
const horizontal = (m: { dx: number; dz: number }): number => Math.hypot(m.dx, m.dz);

describe('role motion', () => {
  it('never moves a ship more than 0.35 tiles off its place, at any time, heading or moment of an act', () => {
    expect(MOST_OFFSET).toBe(0.35);
    for (const ship of SHIP_TYPES) for (let i = 0; i < 40; i++) for (const since of [still, 0, 0.03, 0.1, 0.3, 0.6]) {
      const m = roleMotion(ship, i, i * 0.173, since, i * 0.9);
      expect(horizontal(m), `${ship} ${String(i)} ${String(since)}`).toBeLessThanOrEqual(0.35 + 1e-9);
    }
  });

  it('is the same for the same ship, number, time and moment', () => {
    for (const ship of SHIP_TYPES) expect(roleMotion(ship, 3, 12.4, 0.2, 1.1)).toEqual(roleMotion(ship, 3, 12.4, 0.2, 1.1));
  });

  it('swirls a Swarm drone round its place on a circle of 0.28, a turn in 1.6 s, each drone in its own phase', () => {
    for (const t of [0, 0.4, 1.1, 5]) expect(horizontal(roleMotion('SWARM', 2, t, still, 0))).toBeCloseTo(0.28, 9);
    const a = roleMotion('SWARM', 2, 3, still, 0), b = roleMotion('SWARM', 2, 3 + 1.6, still, 0);
    expect(a.dx).toBeCloseTo(b.dx, 9);
    expect(a.dz).toBeCloseTo(b.dz, 9);
    expect(roleMotion('SWARM', 2, 3, still, 0)).not.toEqual(roleMotion('SWARM', 3, 3, still, 0));
  });

  it('dives a Bomber on each blow: 0.9 down over 0.18 s, up again over 0.5 s, nose down 0.35 at the bottom', () => {
    expect(DIVE_S).toBe(0.18);
    expect(DIVE_BACK_S).toBe(0.5);
    expect(roleMotion('BOMBER', 0, 4, still, 0).dh).toBe(0);
    const low = roleMotion('BOMBER', 0, 4, DIVE_S, 0);
    expect(low.dh).toBeCloseTo(-0.9, 9);
    expect(low.pitch).toBeCloseTo(0.35, 9);
    expect(roleMotion('BOMBER', 0, 4, DIVE_S / 2, 0).dh).toBeCloseTo(-0.45, 9);
    expect(roleMotion('BOMBER', 0, 4, DIVE_S + DIVE_BACK_S / 2, 0).dh).toBeCloseTo(-0.45, 9);
    const after = roleMotion('BOMBER', 0, 4, DIVE_S + DIVE_BACK_S + 0.01, 0);
    expect(after.dh).toBe(0);
    expect(after.pitch).toBe(0);
  });

  it('strafes a Hunter and an Assassin side to side along their own right, 0.3 either way, a pass in 1.1 s', () => {
    for (const ship of ['HUNTER', 'ASSASSIN'] as const) {
      let most = 0;
      for (let t = 0; t < 2.2; t += 0.01) { const m = roleMotion(ship, 0, t, still, 0); most = Math.max(most, horizontal(m)); expect(m.dh).toBe(0); }
      expect(most).toBeCloseTo(0.3, 2);
    }
    // Heading 0 points +z, so its right is +x; heading π/2 points +x, so its right is -z.
    const a = roleMotion('HUNTER', 0, 0.2, still, 0), b = roleMotion('HUNTER', 0, 0.2, still, Math.PI / 2);
    expect(Math.abs(a.dz)).toBeLessThan(1e-9);
    expect(Math.abs(b.dx)).toBeLessThan(1e-9);
    expect(a.dx).toBeCloseTo(-b.dz, 9);
  });

  it('kicks a Sniper and a Lancer back on each blow: 0.25 back over 0.06 s, home over 0.4 s', () => {
    expect(RECOIL_S).toBe(0.06);
    expect(RECOIL_BACK_S).toBe(0.4);
    for (const ship of ['SNIPER', 'LANCER'] as const) {
      expect(horizontal(roleMotion(ship, 0, 1, still, 0.7))).toBe(0);
      const peak = roleMotion(ship, 0, 1, RECOIL_S, 0);
      // Heading 0 points +z: back is -z.
      expect(peak.dz).toBeCloseTo(-0.25, 9);
      expect(peak.dx).toBeCloseTo(0, 9);
      expect(roleMotion(ship, 0, 1, RECOIL_S + RECOIL_BACK_S + 0.01, 0)).toMatchObject({ dx: 0, dz: 0 });
    }
  });

  it('lets a Shield and a Guardian only bob, at 0.6 of the usual bob', () => {
    for (const ship of ['SHIELD', 'GUARDIAN'] as const) {
      const m = roleMotion(ship, 4, 7.3, still, 0);
      expect(horizontal(m)).toBe(0);
      // The usual bob is already in the drawn height: this takes 0.4 of it away.
      expect(m.dh).toBeCloseTo(-0.4 * bobOf(4, 7.3), 9);
    }
  });

  it('circles a Repair ship slowly: 0.2 across, a turn in 3 s', () => {
    for (const t of [0, 1, 2.2]) expect(horizontal(roleMotion('REPAIR', 1, t, still, 0))).toBeCloseTo(0.2, 9);
    const a = roleMotion('REPAIR', 1, 2, still, 0), b = roleMotion('REPAIR', 1, 5, still, 0);
    expect(a.dx).toBeCloseTo(b.dx, 9);
  });

  it('spins a Vortex and an EMP on the spot at 0.8 rad/s', () => {
    for (const ship of ['VORTEX', 'EMP'] as const) {
      const a = roleMotion(ship, 0, 1, still, 0), b = roleMotion(ship, 0, 2, still, 0);
      expect(horizontal(a)).toBe(0);
      expect(b.spin - a.spin).toBeCloseTo(0.8, 9);
    }
  });

  it('gives the others no spin, no pitch and no height change unless they act', () => {
    for (const ship of ['SWARM', 'HUNTER', 'SNIPER', 'REPAIR', 'SHIELD'] as const) {
      const m = roleMotion(ship, 1, 3, still, 0);
      expect(m.spin).toBe(0);
      expect(m.pitch).toBe(0);
    }
  });
});
