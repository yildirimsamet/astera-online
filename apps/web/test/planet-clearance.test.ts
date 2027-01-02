import { describe, expect, it } from 'vitest';
import { GALAXY, LEGEND_RING_IDS, VIEW, orbitStandoff, surfaceStandoff, toGame, worldRadius } from '@astera/rules';
import type { Contact, PendingThread } from '../src/api/schemas.js';
import { clearanceOf, contactWorlds, craftBalls, pathWorlds, type CraftBall } from '../src/galaxy/planetClearance.js';
import { LEGEND_LOOKS, LEGEND_WORLD_IDS } from '../src/galaxy/legend/legendLooks.js';
import { legendRingOf } from '../src/galaxy/legendRings/legendRingLooks.js';
import { contactPosition, threadPosition, legStandoff, type PlanetNode, type Vec3Tuple } from '../src/galaxy/scene.js';
import { towingFormation } from '../src/galaxy/towing.js';

/**
 * SHIPS NEVER STAND INSIDE A WORLD (owner 2026-12-24: "Gemiler hedefe vardığında, gezegenin içine girmesin"). A leg's point
 * is the middle of the formation, so on a small world the lead ships were drawn inside it, and on the way home the cargo
 * rocket at the tail was. The whole craft is held clear, not only its middle.
 */
const BASE = 0.63;
const node = (id: string, position: Vec3Tuple, core = 1): PlanetNode => ({ id, position, radius: worldRadius(core) }) as PlanetNode;
const HOME = node('home', [0, 0, 0]);
/** As near as two worlds are ever placed: the tightest leg there is. */
const TARGET = node('target', [GALAXY.minSeparation / VIEW.scale, 0, 0]);
const nodes = [HOME, TARGET, node('aside', [4, 5, 0], 10)];

const thread = (over: Partial<PendingThread> = {}): PendingThread => ({
  kind: 'fleet', targetName: 'Vega', minutesRemaining: 1, arriveAt: new Date(100_000), leg: 'outbound', fleet: { DART: 10, CITADEL: 4 },
  path: { from: toGame(HOME.position), to: toGame(TARGET.position), departAt: new Date(0), arriveAt: new Date(100_000) }, ...over,
});
const balls = (fleet: Record<string, number>, rocket = true): CraftBall[] => {
  const formation = towingFormation(fleet, undefined, BASE);
  return craftBalls({ formation, base: BASE, escort: false, rocketAt: rocket ? [0, 0, -2.2] : null });
};
/** How far outside `world`'s surface the nearest part of the craft is, flying along `along`. */
const outside = (at: Vec3Tuple, along: Vec3Tuple, craft: readonly CraftBall[], world: PlanetNode): number =>
  Math.min(...craft.map(({ at: [x, y, z], radius }) => {
    // The formation's +Z is the way it flies; the test legs lie on world X, so its X and Y are the world's Z and Y.
    const part: Vec3Tuple = [at[0] + along[0] * z, at[1] + y, at[2] + x];
    return Math.hypot(part[0] - world.position[0], part[1] - world.position[1], part[2] - world.position[2]) - radius - world.radius;
  }));
const flown = (t: PendingThread, craft: readonly CraftBall[], now: number): Vec3Tuple =>
  clearanceOf(pathWorlds(t.path!, nodes), craft)(threadPosition(t.path!, now, legStandoff(t, nodes)));

describe('a craft beside a world', () => {
  it('the old point really put the ships inside a small world', () => {
    const craft = balls({ DART: 10, CITADEL: 4 });
    const at = threadPosition(thread().path!, 100_000, legStandoff(thread(), nodes));
    expect(outside(at, [1, 0, 0], craft, TARGET)).toBeLessThan(0.1);
  });

  it.each([[{ DART: 1 }], [{ DART: 10, CITADEL: 4 }], [{ DART: 40, CITADEL: 10, CATACLYSM: 4 }]])('holds every ship of %j outside the world it arrives at', (fleet) => {
    const craft = balls(fleet);
    const at = flown(thread(), craft, 100_000);
    expect(outside(at, [1, 0, 0], craft, TARGET)).toBeGreaterThan(TARGET.radius * 0.2);
  });

  // Owner 2026-12-25: a look that stands out past its world (a disc, a crown, a cage) takes up that room for the ships too.
  it.each(LEGEND_WORLD_IDS)('holds the ships outside everything the %s look draws', (world) => {
    const craft = balls({ DART: 10, CITADEL: 4 });
    const dressed: PlanetNode = { ...TARGET, skin: { id: `planet-${world}`, status: 'NORMAL' } };
    const at = clearanceOf(pathWorlds(thread().path!, [HOME, dressed]), craft)(threadPosition(thread().path!, 100_000, legStandoff(thread(), nodes)));
    expect(outside(at, [1, 0, 0], craft, dressed)).toBeGreaterThan(TARGET.radius * (LEGEND_LOOKS[world].reach - 1 + 0.2));
  });

  it.each([...LEGEND_RING_IDS, 'ring-admiral'] as const)('holds the ships outside the %s, and closer again to a ring that is only light', (ringId) => {
    const craft = balls({ DART: 10, CITADEL: 4 });
    const at = (dressed: PlanetNode) => clearanceOf(pathWorlds(thread().path!, [HOME, dressed]), craft)(threadPosition(thread().path!, 100_000, legStandoff(thread(), nodes)));
    const ringed: PlanetNode = { ...TARGET, ringId };
    expect(outside(at(ringed), [1, 0, 0], craft, ringed)).toBeGreaterThan(TARGET.radius * (legendRingOf(ringId)!.reach - 1 + 0.2));
    expect(at({ ...TARGET, ringId: 'ring-aurora' })).toEqual(at(TARGET));
    // The wider of the two counts, whichever it is.
    expect(at({ ...ringed, skin: { id: 'planet-lava', status: 'NORMAL' } })).toEqual(at(ringed));
  });

  it('sets off for home with the cargo rocket at its tail outside the world it leaves', () => {
    const craft = balls({ DART: 4 });
    const back = thread({ leg: 'return', path: { from: toGame(TARGET.position), to: toGame(HOME.position), departAt: new Date(0), arriveAt: new Date(100_000) } });
    const at = flown(back, craft, 0);
    expect(outside(at, [-1, 0, 0], craft, TARGET)).toBeGreaterThan(TARGET.radius * 0.2);
    expect(outside(flown(back, craft, 100_000), [-1, 0, 0], craft, HOME)).toBeGreaterThan(0);
  });

  it('never stands still, jumps or turns back on the way (D120)', () => {
    const craft = balls({ DART: 40, CITADEL: 10, CATACLYSM: 4 });
    let before = flown(thread(), craft, 0)[0];
    for (let now = 500; now <= 100_000; now += 500) {
      const x = flown(thread(), craft, now)[0];
      expect(x - before).toBeGreaterThan(0.005);
      expect(x - before).toBeLessThan(0.2);
      before = x;
    }
  });

  it('leaves a craft with room alone, and one with no world near its line', () => {
    const craft = balls({ DART: 1 }, false);
    const middle = threadPosition(thread().path!, 50_000, legStandoff(thread(), nodes));
    expect(clearanceOf(pathWorlds(thread().path!, nodes), craft)(middle)).toEqual(middle);
    expect(clearanceOf({ ahead: null, behind: null, along: [1, 0, 0], length: 9 }, craft)([1, 2, 3])).toEqual([1, 2, 3]);
    expect(clearanceOf(pathWorlds(thread().path!, nodes), [])(middle)).toEqual(middle);
  });
});

describe('a stranger sees it where its owner does (D106)', () => {
  const contact = (over: Partial<Contact>): Contact => ({
    id: 'm', kind: 'fleet', fleet: { DART: 10, CITADEL: 4 }, from: { x: 0, y: 0, z: 0 }, to: { x: 1, y: 0, z: 0 }, startAt: new Date(0), endAt: new Date(1), ...over,
  });
  const craft = balls({ DART: 10, CITADEL: 4 });
  const owner = (now: number) => flown(thread(), craft, now);
  const windowAt = (now: number, long: number): Contact => {
    const at = (t: number) => toGame(threadPosition(thread().path!, t, legStandoff(thread(), nodes)));
    return contact({ from: at(now), to: at(Math.min(100_000, now + long)), startAt: new Date(now), endAt: new Date(Math.min(100_000, now + long)), landing: now + long >= 100_000 });
  };

  it.each([1_000, 20_000, 55_000, 88_000, 97_000])('on the way, %i ms in', (now) => {
    const seen = windowAt(now, 4_000);
    const at = clearanceOf(contactWorlds(seen, nodes), craft)(contactPosition(seen, now + 1_000, nodes));
    owner(now + 1_000).forEach((value, axis) => { expect(at[axis]).toBeCloseTo(value, 6); });
  });

  it('holding in orbit, and while it fights there', () => {
    const held = windowAt(96_000, 60_000);
    const fight = { ...held, engagement: { arriveAt: new Date(110_000), endsAt: new Date(200_000), target: toGame(TARGET.position) } };
    for (const seen of [held, fight]) {
      const at = clearanceOf(contactWorlds(seen, nodes), craft)(contactPosition(seen, 120_000, nodes));
      owner(120_000).forEach((value, axis) => { expect(at[axis]).toBeCloseTo(value, 6); });
    }
  });

  it('finds no world for a window that does not move', () => {
    expect(contactWorlds(contact({ to: { x: 0, y: 0, z: 0 } }), nodes)).toMatchObject({ ahead: null, behind: null });
  });
});

it('the two holds it starts from are the shared ones', () => {
  expect(surfaceStandoff(1)).toBeLessThan(orbitStandoff(1));
});
