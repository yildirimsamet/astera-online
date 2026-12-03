import { describe, expect, it } from 'vitest';
import type { GalaxyViewWire } from '../src/api/v2Schemas.js';
import { galaxyViewSchema } from '../src/api/v2Schemas.js';
import { GALAXY_DISC, contactsOf, nextTarget, planetsOf, probeAt, threadsOf, universeOf, worldAt } from '../src/v2base/galaxyModel.js';

/**
 * THE GALAXY ON THE PHONE (owner 2026-12-03, item 5: "evren ve galaksi görünümü kalmaya devam edecek… üs üçüncü
 * bir ekran"). The server says who lives in which sector; where that is in space is worked out here, the same on
 * every phone, and what flies is drawn by the galaxy the game already has.
 */
const NOW = Date.parse('2026-12-03T12:00:00.000Z');
const iso = (seconds: number) => new Date(NOW + seconds * 1000).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const world = (n: number, x = 0, y = 0, over: Partial<GalaxyViewWire['worlds'][number]> = {}): GalaxyViewWire['worlds'][number] =>
  ({ id: id(n), name: `C${String(n)}`, country: 'TR', km: 1, trophies: 0, sector: { x, y }, flightSec: 180, block: null, ...over });
const view = (over: Partial<GalaxyViewWire> = {}): GalaxyViewWire => ({
  serverNow: NOW, me: id(1), ordinal: 1, flights: [], probes: [], galaxies: [{ ordinal: 1, bases: 2 }],
  worlds: [world(1, 2, 2, { block: 'SELF' }), world(2, 5, 5, { km: 10, block: 'SHIELD' })], ...over,
});
const span = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('v2 galaxy: where a base is', () => {
  it('is the same place every time, its own in its sector, on the disc and clear of the core', () => {
    expect(worldAt({ x: 3, y: 4 }, id(7))).toEqual(worldAt({ x: 3, y: 4 }, id(7)));
    expect(span(worldAt({ x: 3, y: 4 }, id(7)), worldAt({ x: 3, y: 4 }, id(8)))).toBeGreaterThan(1);
    for (let i = 0; i < 400; i++) {
      const p = worldAt({ x: i % 8, y: Math.floor(i / 8) % 8 }, id(i));
      const r = Math.hypot(p.x, p.z);
      expect(r).toBeLessThanOrEqual(GALAXY_DISC.radius);
      expect(r).toBeGreaterThanOrEqual(GALAXY_DISC.core);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(GALAXY_DISC.thick);
    }
  });

  it('sectors that are far to fly are far to look at', () => {
    const middle = (x: number, y: number) => {
      const all = Array.from({ length: 40 }, (_, i) => worldAt({ x, y }, id(1000 + i)));
      return { x: all.reduce((n, p) => n + p.x, 0) / 40, y: 0, z: all.reduce((n, p) => n + p.z, 0) / 40 };
    };
    const home = middle(1, 1);
    expect(span(home, middle(1, 2))).toBeLessThan(span(home, middle(1, 4)));
    expect(span(home, middle(1, 4))).toBeLessThan(span(home, middle(1, 7)));
    expect(span(home, middle(2, 1))).toBeLessThan(span(home, middle(7, 7)));
  });
});

describe('v2 galaxy: what the canvas draws', () => {
  it('every base is a planet: mine owned, its commander named, a shield shown, a bigger Command Center a bigger world', () => {
    const [mine, other] = planetsOf(view(), (km) => `KM ${String(km)}`);
    expect(mine).toMatchObject({ id: id(1), isSelf: true, isOwned: true, owner: 'C1', name: 'KM 1', coreLevel: 1, coreTier: 1, intel: 'RESOLVED', shielded: false, position: worldAt({ x: 2, y: 2 }, id(1)) });
    expect(other).toMatchObject({ isSelf: false, isOwned: false, country: 'TR', shielded: true, coreLevel: 22 });
  });

  it('my fleet is mine to follow: the way out, and home from where it turned', () => {
    const home = worldAt({ x: 2, y: 2 }, id(1));
    const there = worldAt({ x: 5, y: 5 }, id(2));
    const out = threadsOf(view({ flights: [{ id: id(90), home: id(1), target: id(2), leg: 'OUT', share: 1, startAt: iso(-60), endAt: iso(120), fleet: { SWARM: 3, SNIPER: 1 } }] }), NOW)[0]!;
    expect(out).toMatchObject({ id: id(90), kind: 'fleet', leg: 'outbound', targetName: 'C2', targetPlanetId: id(2), fleet: { DART: 3, TALON: 1 }, minutesRemaining: 2 });
    expect(out.path).toMatchObject({ from: home, to: there });
    const back = threadsOf(view({ flights: [{ id: id(90), home: id(1), target: id(2), leg: 'HOME', share: 0.25, startAt: iso(-10), endAt: iso(35), fleet: { SWARM: 2 } }] }), NOW)[0]!;
    expect(back.leg).toBe('return');
    expect(back.path!.to).toEqual(home);
    expect(back.path!.from.x).toBeCloseTo(home.x + (there.x - home.x) * 0.25);
  });

  it('a probe in flight is a craft of mine; one that has arrived is not drawn', () => {
    const flying = { target: id(2), startAt: iso(-30), arrivesAt: iso(60), flying: true, report: null };
    expect(threadsOf(view({ probes: [flying] }), NOW)[0]).toMatchObject({ id: `probe:${id(2)}`, kind: 'probe', targetPlanetId: id(2) });
    expect(threadsOf(view({ probes: [{ ...flying, flying: false }] }), NOW)).toEqual([]);
    // Past its time and not yet read: the phone does not hold it over the planet.
    expect(threadsOf(view({ probes: [{ ...flying, arrivesAt: iso(-1) }] }), NOW)).toEqual([]);
  });

  it('other commanders’ fleets are contacts without a manifest; one over its target stays there; none flies to nowhere', () => {
    const flight = { id: id(91), home: id(2), target: id(1), leg: 'OUT' as const, share: 1, startAt: iso(-60), endAt: iso(60), fleet: null };
    const [c] = contactsOf(view({ flights: [flight] }), NOW);
    expect(c).toMatchObject({ id: id(91), kind: 'fleet', landing: true, inbound: true });
    expect(c!.fleet).toBeUndefined();
    const held = contactsOf(view({ flights: [{ ...flight, endAt: iso(-5) }] }), NOW)[0]!;
    expect(held.endAt.getTime()).toBeLessThan(NOW);
    expect(contactsOf(view({ flights: [{ ...flight, target: id(55) }] }), NOW)).toEqual([]);
    expect(contactsOf(view({ flights: [{ ...flight, home: id(2), target: id(2) }] }), NOW)[0]?.inbound).toBeUndefined();
    // A fleet home already, not yet settled by the server.
    expect(contactsOf(view({ flights: [{ ...flight, leg: 'HOME', endAt: iso(-1) }] }), NOW)).toEqual([]);
  });

  it('the universe shows the other galaxies by how many live there', () => {
    expect(universeOf(view({ ordinal: 2, galaxies: [{ ordinal: 1, bases: 1000 }, { ordinal: 2, bases: 4 }] })))
      .toEqual({ galaxies: [{ ordinal: 1, ships: 1000 }], mine: null });
  });
});

describe('v2 galaxy: the focus card', () => {
  it('finds the probe of a planet', () => {
    const p = { target: id(2), startAt: iso(-90), arrivesAt: iso(-30), flying: false, report: { km: 3, loot: { ALLOY: 1, CRYSTAL: 2, DEUTERIUM: 0 }, guns: [], at: iso(-30) } };
    expect(probeAt(view({ probes: [p] }), id(2))).toEqual(p);
    expect(probeAt(view(), id(2))).toBeNull();
  });

  it('the finder goes round the suggested targets, one after another', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(nextTarget(list, null)).toBe('a');
    expect(nextTarget(list, 'a')).toBe('b');
    expect(nextTarget(list, 'c')).toBe('a');
    expect(nextTarget(list, 'gone')).toBe('a');
    expect(nextTarget([], null)).toBeNull();
  });

  it('the wire is parsed whole', () => {
    expect(galaxyViewSchema.parse(JSON.parse(JSON.stringify(view())))).toEqual(view());
  });
});
