import { describe, expect, it } from 'vitest';
import { createSiege, deployShip, sampleKm5Base, type SiegeState } from '@astera/rules/siege2d';
import { siegeRings } from '../src/v2base/battleView.js';
import { SiegeWatcher, unitSprites } from '../src/v2base/siegeView.js';

/**
 * Faz 5 §3.6 (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md): a Shield's barrier works in the siege as on the field
 * (step 5.2), so the siege view shows it as the field does — its arc and what is left of it, the shot it stops, the
 * moment it breaks and the moment it comes back (K1/K1b effects, owner 2026-12-07).
 */
function withShield(): { s: SiegeState; shield: number; sniper: number } {
  const s = createSiege({ layout: sampleKm5Base(), seed: 3 });
  deployShip(s, { ship: 'SHIELD', level: 3, x: 21, y: 40 });
  deployShip(s, { ship: 'SNIPER', level: 3, x: 22, y: 40 });
  const shield = s.units.findIndex((u) => u.ship === 'SHIELD');
  const sniper = s.units.findIndex((u) => u.ship === 'SNIPER');
  return { s, shield, sniper };
}

describe('a Shield\'s barrier in the siege', () => {
  it('its sprite carries what is left of the barrier; nothing while it is down; other ships carry none', () => {
    const { s, shield, sniper } = withShield();
    const w = s.units[shield]!;
    expect(w.barrierMax).toBeGreaterThan(0);
    const of = (idx: number) => unitSprites(s).find((u) => u.idx === idx)!;
    expect(of(shield).guard).toBe(1);
    expect(of(sniper).guard).toBeUndefined();
    w.barrier = w.barrierMax / 4;
    expect(of(shield).guard).toBeCloseTo(0.25, 6);
    w.down = 30;
    expect(of(shield).guard).toBe(0);
  });

  it('its arc stands round it, facing its nose, as wide as what is left', () => {
    const { s, shield } = withShield();
    const w = s.units[shield]!;
    w.face = 0; // nose to +x
    const ring = siegeRings(s).find((r) => r.idx === shield)!;
    expect(ring).toMatchObject({ x: w.x, y: w.y, team: 'ATTACK', guard: 1, lure: false });
    expect(ring.face).toBeCloseTo(0, 6);
    w.face = Math.PI / 2; // nose to +y (down the base): the ground angle turns the other way
    expect(siegeRings(s).find((r) => r.idx === shield)!.face).toBeCloseTo(-Math.PI / 2, 6);
    expect(siegeRings(s).filter((r) => r.idx !== shield)).toEqual([]);
    w.alive = false;
    expect(siegeRings(s)).toEqual([]);
  });

  it('the watcher sees a stopped shot, the barrier breaking and coming back', () => {
    const { s, shield } = withShield();
    const w = s.units[shield]!;
    const watch = new SiegeWatcher();
    watch.observe(s);
    w.barrier -= 40;
    const stopped = watch.observe(s).filter((m) => m.kind === 'GUARD');
    expect(stopped).toHaveLength(1);
    expect(stopped[0]).toMatchObject({ by: 'SHIELD', to: shield, x1: w.x, y1: w.y });
    expect(watch.observe(s).some((m) => m.kind === 'GUARD')).toBe(false);
    w.barrier = 0; w.down = 60;
    const broke = watch.observe(s);
    expect(broke.filter((m) => m.kind === 'SHATTER')).toHaveLength(1);
    expect(broke.some((m) => m.kind === 'GUARD')).toBe(false);
    w.down = 0; w.barrier = w.barrierMax / 2;
    expect(watch.observe(s).filter((m) => m.kind === 'RAISE')).toHaveLength(1);
  });
});
