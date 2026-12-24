import { describe, expect, it } from 'vitest';
import type { Contact, PendingThread } from '../src/api/schemas.js';
import { badgeLift, contactStatus, flightStatus } from '../src/galaxy/flightStatus.js';

/**
 * WHAT A FLEET OVER A WORLD IS DOING, ABOVE ITS SHIPS (owner 2026-12-24): one sign while it waits in orbit, another while
 * it fights; nothing on the way there or home.
 */
const ARRIVE = 100_000;
const thread = (over: Partial<PendingThread> = {}): PendingThread => ({
  id: 'm1', kind: 'fleet', targetName: 'Vega', minutesRemaining: 1, arriveAt: new Date(ARRIVE), leg: 'outbound', overBase: true, fleet: { DART: 4 },
  path: { from: { x: 0, y: 0, z: 0 }, to: { x: 450, y: 0, z: 0 }, departAt: new Date(0), arriveAt: new Date(ARRIVE) }, ...over,
});

describe('your own fleet', () => {
  it('waits in orbit from the moment it arrives over a base', () => {
    expect(flightStatus(thread(), false, false, ARRIVE - 1)).toBeNull();
    expect(flightStatus(thread(), false, false, ARRIVE)).toBe('orbit');
  });
  it('fights while its battle is on', () => {
    expect(flightStatus(thread(), true, false, ARRIVE + 1)).toBe('attack');
  });
  it('shows nothing on the way, on the way home or on an ordinary flight', () => {
    expect(flightStatus(thread(), true, false, ARRIVE - 1)).toBeNull();
    expect(flightStatus(thread({ leg: 'return', overBase: undefined }), false, false, ARRIVE + 1)).toBeNull();
    expect(flightStatus(thread({ overBase: undefined }), false, false, ARRIVE + 1)).toBeNull();
  });
  it('fights through the ten seconds of an old-season arrival', () => {
    expect(flightStatus(thread({ overBase: undefined }), false, true, ARRIVE + 1)).toBe('attack');
  });
});

describe('another commander’s fleet', () => {
  const contact = (over: Partial<Contact>): Contact => ({
    id: 'm1', kind: 'fleet', fleet: { DART: 4 }, from: { x: 0, y: 0, z: 0 }, to: { x: 400, y: 0, z: 0 }, startAt: new Date(0), endAt: new Date(ARRIVE), ...over,
  });
  const fight = { arriveAt: new Date(ARRIVE), endsAt: new Date(ARRIVE + 1_000), target: { x: 450, y: 0, z: 0 } };
  it('says orbit only when the server says it waits there', () => {
    expect(contactStatus(contact({ landing: true }), ARRIVE + 1)).toBeNull();
    expect(contactStatus(contact({ landing: true, orbiting: true }), ARRIVE + 1)).toBe('orbit');
  });
  it('says attack while it fights', () => {
    expect(contactStatus(contact({ engagement: fight }), ARRIVE - 1)).toBeNull();
    expect(contactStatus(contact({ engagement: fight }), ARRIVE + 1)).toBe('attack');
    expect(contactStatus(contact({ engagement: fight }), ARRIVE + 1_000)).toBeNull();
  });
  it('says nothing over a craft that was not identified', () => {
    expect(contactStatus(contact({ kind: 'unknown', engagement: fight }), ARRIVE + 1)).toBeNull();
  });
});

describe('where the sign stands', () => {
  const ships = [{ at: [0, 0, 0] as const, size: 1 }, { at: [0, 0, -4] as const, size: 0.6 }];
  it('is above the highest ship as the camera sees it', () => {
    const side = badgeLift(ships, [0, 1, 0]);
    expect(side).toBeGreaterThan(0.5);
    // From straight above, the tail is what stands highest on the screen.
    expect(badgeLift(ships, [0, 0, -1])).toBeCloseTo(4 + 0.3, 6);
    expect(badgeLift(ships, [0, 0, 1])).toBeCloseTo(badgeLift([ships[0]!], [0, 0, 1]), 6);
  });
});
