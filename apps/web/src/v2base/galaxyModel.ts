import { coreTier, type Vec3 } from '@astera/rules';
import { SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import type { Contact, GalaxyPlanet, PendingThread } from '../api/schemas.js';
import type { UniverseView } from '../api/starterSchemas.js';
import type { GalaxyViewWire, GalaxyWorld, ProbeView } from '../api/v2Schemas.js';
import { KIT_SHIPS } from './kitModels.js';

/**
 * THE GALAXY ON THE PHONE (owner 2026-12-03, item 5). The server says which sector a base is in and what flies
 * between them; where that is in space is worked out here, and all of it is drawn by the galaxy the game already
 * has (`GalaxyCanvas`).
 */
export const GALAXY_DISC = { radius: 4200, core: 750, thick: 420 } as const;
const SECTORS = 8;

/** Three even numbers in 0…1 that belong to this id alone. */
function scatter(id: string): [number, number, number] {
  const draw = (salt: number) => {
    let h = 2166136261 ^ salt;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return [draw(1), draw(2), draw(3)];
}

/** A base's place in its galaxy: the square of sectors drawn out to a disc round the core, neighbours still neighbours. */
export function worldAt(sector: { x: number; y: number }, id: string): Vec3 {
  const [u, v, w] = scatter(id);
  const a = ((sector.x + 0.06 + u * 0.88) / SECTORS) * 2 - 1;
  const b = ((sector.y + 0.06 + v * 0.88) / SECTORS) * 2 - 1;
  const share = Math.max(Math.abs(a), Math.abs(b));
  const turn = Math.abs(a) >= Math.abs(b) ? (Math.PI / 4) * (b / (a || 1)) + (a < 0 ? Math.PI : 0) : Math.PI / 2 - (Math.PI / 4) * (a / b) + (b < 0 ? Math.PI : 0);
  const r = GALAXY_DISC.core + (GALAXY_DISC.radius - GALAXY_DISC.core) * share;
  // Thick near the core, thin at the rim, as a galaxy is.
  const y = (w - 0.5) * 2 * GALAXY_DISC.thick * (1 - 0.6 * share);
  return { x: r * Math.cos(turn), y, z: r * Math.sin(turn) };
}

const placeOf = (w: GalaxyWorld): Vec3 => worldAt(w.sector, w.id);
/** The Command Center's ten levels over the sizes and rings a world is drawn at (1…22). */
const coreLevelOf = (km: number): number => Math.round(1 + ((km - 1) * 21) / 9);

export function planetsOf(view: GalaxyViewWire, levelName: (km: number) => string): GalaxyPlanet[] {
  return view.worlds.map((w): GalaxyPlanet => {
    const own = w.id === view.me;
    const coreLevel = coreLevelOf(w.km);
    return {
      id: w.id, intel: 'RESOLVED', name: levelName(w.km), owner: w.name, ...(w.country ? { country: w.country } : {}), kind: 'CAPITAL', position: placeOf(w),
      coreLevel, coreTier: coreTier(coreLevel), satellites: [], shielded: w.block === 'SHIELD', isSelf: own, isOwned: own, state: { kind: 'NORMAL' },
    };
  });
}

const placesOf = (view: GalaxyViewWire): Map<string, Vec3> => new Map(view.worlds.map((w) => [w.id, placeOf(w)]));
const between = (a: Vec3, b: Vec3, share: number): Vec3 => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, z: a.z + (b.z - a.z) * share });

interface Leg { from: Vec3; to: Vec3; startAt: Date; endAt: Date }
function legOf(flight: GalaxyViewWire['flights'][number], places: ReadonlyMap<string, Vec3>, now: number): Leg | null {
  const home = places.get(flight.home);
  const target = places.get(flight.target);
  const startAt = new Date(flight.startAt);
  const endAt = new Date(flight.endAt);
  if (!home || !target || (flight.leg === 'HOME' && endAt.getTime() <= now)) return null;
  return flight.leg === 'OUT' ? { from: home, to: target, startAt, endAt } : { from: between(home, target, flight.share), to: home, startAt, endAt };
}

const hulls = (fleet: Partial<Record<ShipType, number>>): NonNullable<PendingThread['fleet']> =>
  Object.fromEntries(SHIP_TYPES.flatMap((s) => (fleet[s] ? [[KIT_SHIPS[s], fleet[s]]] : [])));

/** What is mine and flies: my fleet and my probes, each with its way to follow. */
export function threadsOf(view: GalaxyViewWire, now: number): PendingThread[] {
  const places = placesOf(view);
  const nameOf = new Map(view.worlds.map((w) => [w.id, w.name]));
  const minutes = (end: Date) => Math.max(0, (end.getTime() - now) / 60_000);
  const fleets = view.flights.flatMap((f): PendingThread[] => {
    const leg = f.fleet ? legOf(f, places, now) : null;
    if (!leg || !f.fleet) return [];
    return [{
      id: f.id, kind: 'fleet', targetName: nameOf.get(f.target) ?? '', targetPlanetId: f.target, leg: f.leg === 'OUT' ? 'outbound' : 'return',
      fleet: hulls(f.fleet), minutesRemaining: minutes(leg.endAt), arriveAt: leg.endAt,
      path: { from: leg.from, to: leg.to, departAt: leg.startAt, arriveAt: leg.endAt },
    }];
  });
  const home = places.get(view.me);
  const probes = view.probes.flatMap((p): PendingThread[] => {
    const to = places.get(p.target);
    const arriveAt = new Date(p.arrivesAt);
    if (!home || !to || !p.flying || arriveAt.getTime() <= now) return [];
    return [{
      id: `probe:${p.target}`, kind: 'probe', targetName: nameOf.get(p.target) ?? '', targetPlanetId: p.target, leg: 'outbound',
      minutesRemaining: minutes(arriveAt), arriveAt, path: { from: home, to, departAt: new Date(p.startAt), arriveAt },
    }];
  });
  return [...fleets, ...probes];
}

/** Everyone else's fleets: seen flying, never what is in them. */
export function contactsOf(view: GalaxyViewWire, now: number): Contact[] {
  const places = placesOf(view);
  return view.flights.flatMap((f): Contact[] => {
    const leg = f.fleet ? null : legOf(f, places, now);
    if (!leg) return [];
    return [{ id: f.id, kind: 'fleet', ...leg, landing: true, ...(f.leg === 'OUT' && f.target === view.me && f.home !== view.me ? { inbound: true as const } : {}) }];
  });
}

/** The other galaxies, for the view past the zoom limit; mine is the one in the middle. */
export function universeOf(view: GalaxyViewWire): UniverseView {
  return { galaxies: view.galaxies.filter((g) => g.ordinal !== view.ordinal).map((g) => ({ ordinal: g.ordinal, ships: g.bases })), mine: null };
}

export const probeAt = (view: GalaxyViewWire, target: string): ProbeView | null => view.probes.find((p) => p.target === target) ?? null;

/** The suggested target after this one; the first when none is in hand. */
export function nextTarget(list: readonly { id: string }[], current: string | null): string | null {
  const at = list.findIndex((t) => t.id === current);
  return list[(at + 1) % Math.max(1, list.length)]?.id ?? null;
}
