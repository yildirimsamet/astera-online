import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHIPS, SHIP_TYPES, levelsOf, limitAt } from '@astera/rules/base2d';
import { bodiesOf } from '@astera/rules/siege2d';
import { SWARM_OFFSETS } from '../src/v2base/formationDrag.js';
import { MOST, MOST_CHOSEN, MOST_TAUNTS } from '../src/v2base/Fleet.js';

/** Owner 2026-12-22: ships take one room less and the hangars hold more, so a fleet has more ships. Every one is still drawn. */
const FULL_ROOM = Math.max(...Array.from({ length: 10 }, (_, i) => i + 1)
  .map((km) => limitAt('FLEET_HANGAR', km) * levelsOf('FLEET_HANGAR').filter((l) => l.km <= km).at(-1)!.housing!));
const full = (ship: (typeof SHIP_TYPES)[number]): number => Math.floor(FULL_ROOM / SHIPS[ship].housing);

describe('room to draw two full fleets of the biggest base', () => {
  it('has a hull, a flame and a shadow for every body of both sides', () => {
    expect(MOST).toBeGreaterThanOrEqual(2 * Math.max(...SHIP_TYPES.map((t) => full(t) * bodiesOf(t))));
  });

  it.each(['GroundShadows', 'TeamBases'])('%s, drawn once under every body, has the same room as the hulls', (layer) => {
    const source = readFileSync(new URL(`../src/v2base/${layer}.tsx`, import.meta.url), 'utf8');
    expect(source).toContain("import { MOST } from './Fleet.js';");
    expect(source).not.toMatch(/const MOST = /);
  });

  it('drags as many drones as a Swarm lands with', () => {
    expect(SWARM_OFFSETS).toHaveLength(bodiesOf('SWARM'));
  });

  it('has a ring for every ship of a whole fleet chosen at once, and a field for every Shield of both sides', () => {
    expect(MOST_CHOSEN).toBeGreaterThanOrEqual(Math.max(...SHIP_TYPES.map(full)));
    expect(MOST_TAUNTS).toBeGreaterThanOrEqual(2 * full('SHIELD'));
  });
});
