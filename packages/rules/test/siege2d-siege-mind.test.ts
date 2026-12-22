import { beforeAll, describe, expect, it } from 'vitest';
import { createSiege, deployShip, stepSiege, type SiegeLayoutItem, type SiegeState, type SiegeUnit } from '../src/siege2d/index.js';
import { DOME } from '../src/siege2d/roles.js';
import { measureSiege, type SiegeMetrics } from './siegeMetrics.js';

/**
 * F6 (docs/savas-zekasi-plani-2026-12-16.md §6): the siege takes the field's board and commitment layer. Its menders
 * share the hurt as the field's do (owner 2026-12-17: not the school of fish), going first to the ship the guns are on;
 * its Guardians sit by the most valuable group, one group each (owner 2026-12-17: B), and keep their posts. The gates
 * are the field's F2 gates (siege2d-fleet-craft), over the sieges of `siegeMetrics.ts`.
 */
const B = (id: string, type: 'ALLOY_STORAGE' | 'BASTION', x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const run = (s: SiegeState, ticks: number): void => { for (let t = 0; t < ticks && !s.finished; t++) stepSiege(s); };
const patientOf = (u: SiegeUnit): number => (u.target?.kind === 'UNIT' ? u.target.idx : -1);
const gap = (u: SiegeUnit, p: { x: number; y: number }): number => Math.hypot(u.x - p.x, u.y - p.y);

describe('F6 siege menders: they share the hurt and go first where the guns fire', () => {
  it('two menders and two hurt ships far apart: one mender on each within a second', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 34, 34)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 5.5, y: 4.5, hpLost: 150 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 5.5, y: 22.5, hpLost: 150 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 5.5, y: 11.5 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 7.5, y: 11.5 });
    run(s, 30);
    expect(new Set([patientOf(s.units[2]!), patientOf(s.units[3]!)])).toEqual(new Set([0, 1]));
  });

  it('of two ships hurt alike, a mender goes to the one the guns are firing on', () => {
    // a Bastion on the left reaches the Bulwark by it, not the one on the right, which is a little nearer the mender
    const s = createSiege({ layout: [B('gun', 'BASTION', 2, 18), B('st', 'ALLOY_STORAGE', 34, 34)], seed: 1 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 31.5, y: 19.5, hpLost: 100 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 9.5, y: 19.5, hpLost: 100 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 21.5, y: 19.5 });
    run(s, 30);
    expect(s.buildings[0]!.targetIdx).toBe(1);
    expect(patientOf(s.units[2]!)).toBe(1);
  });
});

describe('F6 siege menders mend as on the field (owner 2026-12-17: no field/siege split)', () => {
  it('walking to its patient, a mender mends the hurt ship it has in reach (field `mendLanding`)', () => {
    // the badly hurt Bulwark far off is its patient; the scratched one beside it is in its reach all the way
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 34, 2, 6)], seed: 1 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 30.5, y: 6.5, hpLost: 300 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 14.5, y: 7.5, hpLost: 50 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 14.5, y: 5.5 });
    const [patient, near, mender] = [s.units[0]!, s.units[1]!, s.units[2]!];
    const was = near.hp;
    run(s, 30);
    expect(patientOf(mender)).toBe(patient.idx);
    expect(near.hp).toBeGreaterThan(was);
  });
});

describe('F6 siege Guardians: by the most valuable group, one group each (owner 2026-12-17: B)', () => {
  it('a Guardian sits by the back line, not by the tank beside it', () => {
    // the Snipers have the store in reach and stand; the Bulwark walks past them to it
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 22, 19, 6)], seed: 1 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 5.5, y: 20.5 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 7.5, y: 20.5 });
    for (const [x, y] of [[15.5, 19.5], [15.5, 21.5], [17, 20.5]] as const) deployShip(s, { ship: 'SNIPER', level: 1, x, y });
    const guardian = s.units[0]!, snipers = s.units.slice(2);
    run(s, 30);
    expect(snipers.map((u) => u.idx)).toContain(guardian.ward);
    run(s, 9 * 30);
    expect(s.finished).toBe(false);
    expect(snipers.map((u) => u.idx)).toContain(guardian.ward);
    expect(snipers.filter((u) => gap(u, guardian) <= DOME.radius).length).toBeGreaterThanOrEqual(2);
  });

  it('two Guardians cover two groups, not one', () => {
    // each group has a store in reach and stands
    const s = createSiege({ layout: [B('n', 'ALLOY_STORAGE', 15, 5, 6), B('s', 'ALLOY_STORAGE', 15, 32, 6)], seed: 1 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 5.5, y: 19.5 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 5.5, y: 21.5 });
    const north = [[8.5, 6.5], [10, 6.5], [9.25, 8]] as const, south = [[8.5, 33.5], [10, 33.5], [9.25, 32]] as const;
    for (const [x, y] of [...north, ...south]) deployShip(s, { ship: 'SNIPER', level: 1, x, y });
    const [g1, g2] = [s.units[0]!, s.units[1]!];
    const groups = [s.units.slice(2, 5), s.units.slice(5, 8)];
    run(s, 10 * 30);
    expect(s.finished).toBe(false);
    const groupOf = (g: SiegeUnit): number => groups.findIndex((us) => us.some((u) => u.idx === g.ward));
    expect(new Set([groupOf(g1), groupOf(g2)])).toEqual(new Set([0, 1]));
    for (const us of groups) expect(Math.max(...[g1, g2].map((g) => us.filter((u) => gap(u, g) <= DOME.radius).length))).toBeGreaterThanOrEqual(2);
  });
});

const edge = (u: SiegeUnit, b: SiegeState['buildings'][number]): number =>
  Math.hypot(Math.max(b.x - u.x, 0, u.x - b.x - b.w), Math.max(b.y - u.y, 0, u.y - b.y - b.h));

describe('siege Guardians (owner 2026-12-22, docs/gemi-zekasi-incelemesi-2026-12-22.md)', () => {
  it('left with menders only, a Guardian goes for the base: the two do not wait on each other', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 20, 6)], seed: 1 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 8.5, y: 20.5 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 6.5, y: 20.5 });
    run(s, 20 * 30);
    expect(s.buildings[0]!.hp).toBeLessThan(s.buildings[0]!.maxHp);
  });

  it('its ship striking a building, it takes a post it can strike it from too, its ship still under the dome', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 20, 6)], seed: 1 });
    deployShip(s, { ship: 'BOMBER', level: 1, x: 14.5, y: 21.5 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 11.5, y: 21.5 });
    const [ward, g] = [s.units[0]!, s.units[1]!];
    run(s, 12 * 30);
    expect(s.finished).toBe(false);
    expect(g.target).toEqual({ kind: 'BUILDING', idx: 0 });
    expect(edge(g, s.buildings[0]!)).toBeLessThanOrEqual(g.range);
    expect(gap(ward, g)).toBeLessThanOrEqual(DOME.radius);
  });

  it('it does not step up to strike when that would leave a ship outside its dome', () => {
    // the Bomber strikes the store; the Snipers behind it strike from far: at the store the dome would lose them
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 20, 6)], seed: 1 });
    deployShip(s, { ship: 'BOMBER', level: 1, x: 16.5, y: 21.5 });
    for (const y of [20.5, 22.5]) deployShip(s, { ship: 'SNIPER', level: 1, x: 13.2, y });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 11.5, y: 21.5 });
    for (const u of s.units.slice(0, 3)) u.speed = 0;
    const g = s.units[3]!;
    run(s, 8 * 30);
    expect(s.finished).toBe(false);
    for (const u of s.units.slice(0, 3)) expect(gap(u, g), u.ship).toBeLessThanOrEqual(DOME.radius);
  });
});

describe('F6 gates over whole sieges (the field\'s F2 gates)', () => {
  let m: SiegeMetrics;
  beforeAll(() => { m = measureSiege(); }, 600_000);
  const pct = (s: { yes: number; all: number }): number => (100 * s.yes) / Math.max(1, s.all);

  it('with two or more menders and two or more ships hurt, the menders are not all on one: at most 5 % of the time', () => {
    expect(m.healHerd.all).toBeGreaterThan(0);
    expect(pct(m.healHerd)).toBeLessThanOrEqual(5);
  });

  // Owner 2026-12-17 (question 19, "ortalama bir çözüm"): at a base the hurt are spread over the base and a mender walks
  // to them at its own pace (no field/siege split); what it must never do is let a mend go while one is in its reach.
  it('a mender is never idle while a hurt ship of its side is in its reach (at most 3 % of the time)', () => {
    expect(pct(m.healIdle)).toBeLessThanOrEqual(3);
  });

  // Owner 2026-12-17 (question 10): 70 % and up, as on the field.
  it('a Guardian\'s dome holds at least 70 % of the worth the best post could hold', () => {
    expect(m.guardValueBest).toBeGreaterThan(0);
    expect(m.guardValue / m.guardValueBest).toBeGreaterThanOrEqual(0.7);
  });

  // Owner 2026-12-22 (screenshot): "Eskortlar, eskort ettikleri gemilere bakarak yan yan kayıyor".
  it('a Guardian on its way looks the way it flies, not at the ship it guards: sideways, and not turning, at most 1 % of the time', () => {
    expect(m.guardSideways.all).toBeGreaterThan(0);
    expect(pct(m.guardSideways)).toBeLessThanOrEqual(1);
  });

  it('a Guardian changes its post (the ship it was set by still alive) at most 4 times a minute', () => {
    expect(m.wardSwitches / m.guardMinutes).toBeLessThanOrEqual(4);
  });
});
