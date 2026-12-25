import { describe, expect, it } from 'vitest';
import { CARGO_ROCKET_LENGTH, contactRocketPlace, rocketPlace, rocketSlot } from '../src/galaxy/cargoRocket.js';
import { ESCORT_LENGTH, escortSlot, formationLayout } from '../src/galaxy/flightVisual.js';
import { markersFor } from '../src/galaxy/Squadrons.js';
import type { PendingThread } from '../src/api/schemas.js';

/**
 * THE CARGO ROCKET FLIES WITH ITS FLEET (owner 2026-12-05 night, #5): out with the ships, home alone when they died.
 * Server truth (unchanged): every v2 raid's outbound `attack` carries it, and the `return` leg carries it home whenever
 * anything comes back. The galaxy only has to draw it, behind the convoy.
 */
const thread = (over: Partial<PendingThread>): PendingThread => ({
  kind: 'fleet', targetName: 'Vega', minutesRemaining: 4, arriveAt: new Date(0), ...over,
});

describe('which craft carry the rocket, and where', () => {
  it('an outbound v2 raid carries it at the rear of the ships', () => {
    expect(rocketPlace(thread({ leg: 'outbound', overBase: true, fleet: { SWARM: 2 } }), true)).toBe('rear');
    expect(rocketPlace(thread({ leg: 'outbound', fleet: { SWARM: 2 } }), true)).toBe('rear');
    expect(rocketPlace(thread({ fleet: { SWARM: 2 } }), true)).toBe('rear');
  });
  it('a return with ships carries it at the rear', () => {
    expect(rocketPlace(thread({ leg: 'return', fleet: { SWARM: 1, HUNTER: 2 } }), true)).toBe('rear');
  });
  it('a return with no ships is the rocket alone, at the centre', () => {
    expect(rocketPlace(thread({ leg: 'return', fleet: {} }), true)).toBe('centre');
    expect(rocketPlace(thread({ leg: 'return' }), true)).toBe('centre');
    expect(rocketPlace(thread({ leg: 'return', fleet: { SWARM: 0 } }), true)).toBe('centre');
  });
  it('an outbound leg that somehow has no ships still flies behind nothing, at the centre', () => {
    expect(rocketPlace(thread({ leg: 'outbound', fleet: {} }), true)).toBe('centre');
  });
  it('no rocket in a season of the old game', () => {
    for (const leg of ['outbound', 'return'] as const) expect(rocketPlace(thread({ leg, fleet: { SWARM: 2 } }), false)).toBeNull();
  });
  it('no rocket on a probe, a transfer, a settlement, a Death Star, a pirate, a trade ship, a convoy, a bomb or a signal', () => {
    for (const kind of ['probe', 'incoming', 'transfer', 'settlement', 'death_star', 'pirate', 'trade', 'intergalactic_convoy', 'monument', 'radiation_bomb', 'unknown_signal'] as const) {
      expect(rocketPlace(thread({ kind, leg: 'outbound', fleet: { SWARM: 2 } }), true), kind).toBeNull();
    }
  });
  it('no rocket on a clan support wave, which is a friendly flight and never a raid', () => {
    expect(rocketPlace(thread({ clanSupport: true, fleet: { SWARM: 2 } }), true)).toBeNull();
  });
});

/** Owner 2026-12-24: the other commanders' rockets were never drawn, with their fleets or alone. */
describe('another commander’s rocket', () => {
  it('flies where the server says there is one: behind the ships, or alone', () => {
    expect(contactRocketPlace({ kind: 'fleet', capsule: true, fleet: { SWARM: 2 } })).toBe('rear');
    expect(contactRocketPlace({ kind: 'fleet', capsule: true, fleet: {} })).toBe('centre');
    expect(contactRocketPlace({ kind: 'fleet', capsule: true, fleet: { SWARM: 0 } })).toBe('centre');
  });
  it('is not drawn where the server says nothing, or for a craft that was not identified', () => {
    expect(contactRocketPlace({ kind: 'fleet', fleet: { SWARM: 2 } })).toBeNull();
    expect(contactRocketPlace({ kind: 'unknown', capsule: true })).toBeNull();
  });
});

describe('where behind the formation it sits', () => {
  const layout = formationLayout(markersFor({ DART: 2, CITADEL: 1 }), 0.3);

  it('rear: on the centre line, behind the rearmost ship, further than the ship ends', () => {
    const [x, y, z] = rocketSlot('rear', layout, 0.3, false);
    const rearmost = Math.min(...layout.slots.map((s) => s[2]));
    expect(x).toBe(0);
    expect(y).toBe(0);
    expect(z).toBeLessThan(rearmost);
    expect(rearmost - z).toBeGreaterThan(CARGO_ROCKET_LENGTH * 0.3 / 2);
  });
  it('centre: the middle of the formation', () => {
    expect(rocketSlot('centre', layout, 0.3, false)).toEqual([0, 0, 0]);
  });
  it('a commander ship already at the rear sends the rocket behind it, not into it', () => {
    const escort = escortSlot(layout, 0.3);
    const behind = rocketSlot('rear', layout, 0.3, true);
    expect(behind[2]).toBeLessThan(escort[2] - (ESCORT_LENGTH * 0.3) / 2);
  });
  it('is a little longer than a medium hull and shorter than the escort ship', () => {
    expect(CARGO_ROCKET_LENGTH).toBeGreaterThan(1.4);
    expect(CARGO_ROCKET_LENGTH).toBeLessThan(ESCORT_LENGTH);
  });
});
