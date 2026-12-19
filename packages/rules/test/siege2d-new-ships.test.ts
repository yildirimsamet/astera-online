import { describe, expect, it } from 'vitest';
import { createSiege, deployShip, stepSiege } from '../src/siege2d/index.js';

/**
 * Faz 5 (G2, owner 2026-12-16 "bir gemi neyse o olsun"): the G9 class multipliers (DAMAGE_VS) and the Guardian's
 * invisible aura are gone from the siege, as from the field; armour and barriers do that work (siege2d-one-ship).
 */
describe('siege2d G9 GUARDIAN', () => {
  // Owner 2026-12-17 (B, docs/savas-zekasi-plani-2026-12-16.md §9): it sits by the most valuable group of its side, not
  // by the nearest ship (the G9 escort); the rule's own tests are in siege2d-siege-mind.
  it('a GUARDIAN takes its post by a ship of its side and flies to it', () => {
    const s = createSiege({ layout: [], seed: 4 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 5, y: 20 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 6, y: 20 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 6.5, y: 20 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 12, y: 20 });
    const w = s.units[0]!;
    const [startX, startY] = [w.x, w.y];
    for (let t = 0; t < 15; t++) stepSiege(s);
    expect([1, 3]).toContain(w.ward);
    const post = { x: s.units[w.ward]!.x + w.postX, y: s.units[w.ward]!.y + w.postY };
    expect(Math.hypot(w.x - post.x, w.y - post.y)).toBeLessThan(Math.hypot(startX - post.x, startY - post.y));
  });

});
