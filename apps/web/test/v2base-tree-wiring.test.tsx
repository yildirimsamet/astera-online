import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fleetTravelExact, missionFuel } from '@astera/rules';
import {
  SHIPS, applyCommand, buildSeconds, collectorPerHour, settleDoc, starterBase,
  storageCapacity, trainSeconds, type BaseDoc,
} from '@astera/rules/base2d';
import type { GalaxyPlanet, IntelView, ProbeReport } from '../src/api/schemas.js';
import { intelSchema } from '../src/api/schemas.js';
import { commandRequest } from '../src/api/v2Commands.js';
import { baseDocSchema, battleViewSchema, replaySchema } from '../src/api/v2Schemas.js';
import { dossier } from '../src/lib/dossier.js';
import { armyView } from '../src/v2base/armyModel.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { baseLaunchPlan } from '../src/v2base/launchPlan.js';
import { beginBattle, scoutSession } from '../src/v2base/liveRaid.js';
import { replaySession } from '../src/v2base/replay.js';
import { resourceView } from '../src/v2base/resourceModel.js';
import { shopEntries } from '../src/v2base/shopModel.js';
import { planetView } from './fixtures.js';
import { withStarterCollectors } from './starterCollectors';

const T0 = Date.UTC(2026, 11, 3);
afterEach(cleanup);

function labBase(over: Partial<BaseDoc> = {}, labLevel = 2): BaseDoc {
  const start = withStarterCollectors(starterBase(T0));
  return settleDoc({
    ...start,
    ...over,
    econ: {
      ...start.econ,
      buildings: [
        ...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b)),
        { id: 'lab', type: 'RESEARCH_LAB', level: labLevel },
        { id: 'sy', type: 'SHIPYARD', level: 2 },
        { id: 'fh', type: 'FLEET_HANGAR', level: 2 },
        { id: 's1', type: 'ALLOY_STORAGE', level: 2 },
      ],
      resources: { ALLOY: 200_000, CRYSTAL: 200_000, DEUTERIUM: 500 },
      gems: 500,
      ...(over.econ ?? {}),
    },
  }, T0);
}

describe('tree-boosted numbers across sheets, launch plan, siege, schemas and probe dossier', () => {
  it('shows boosted rate, storage, build time and train time through the shared rules helpers', () => {
    const doc = labBase({ tree: { ORE_YIELD: 2, WIDE_STORES: 2, BUILD_DRONES: 2 } });
    expect(infoOf('ALLOY_REFINERY', 1, doc.tree).stats.find((s) => s.id === 'perHour')?.now).toBe(collectorPerHour('ALLOY_REFINERY', 1, doc.tree));
    expect(infoOf('ALLOY_STORAGE', 1, doc.tree).stats.find((s) => s.id === 'storage.ALLOY')?.now).toBe(storageCapacity({ ...doc.econ, buildings: [{ id: 'x', type: 'ALLOY_STORAGE', level: 1 }] }).ALLOY);
    expect(resourceView(doc, [], 'ALLOY').perHour).toBe(collectorPerHour('ALLOY_REFINERY', 1, doc.tree));
    expect(resourceView(doc, [], 'ALLOY').cap).toBe(storageCapacity(doc.econ).ALLOY);
    const refEntry = shopEntries(doc, 'RESOURCES').find((e) => e.type === 'ALLOY_REFINERY')!;
    expect(refEntry.seconds).toBe(buildSeconds('ALLOY_REFINERY', 1, doc.tree));
    expect(armyView(doc, T0).ships.find((s) => s.ship === 'SWARM')?.seconds).toBe(trainSeconds('SWARM'));
    expect(trainSeconds('SWARM')).toBe(SHIPS.SWARM.trainSeconds);
  });

  it('baseLaunchPlan applies THRUSTERS (-14 % flight time) and FUEL_CYCLE (-14 % fuel)', () => {
    const mods = { boost: 1, tech: {} };
    const plain = baseLaunchPlan({ position: { x: 0, y: 0, z: 0 }, ready: { SNIPER: 4 }, deuterium: 200, baysFree: 2, mods }, { x: 3000, y: 0, z: 0 }, { SNIPER: 4 }, 1);
    const boosted = baseLaunchPlan({ position: { x: 0, y: 0, z: 0 }, ready: { SNIPER: 4 }, deuterium: 200, baysFree: 2, mods, tree: { THRUSTERS: 2, FUEL_CYCLE: 2 } }, { x: 3000, y: 0, z: 0 }, { SNIPER: 4 }, 1);
    expect(boosted.minutes).toBeCloseTo(fleetTravelExact(3000, { SNIPER: 4 }, { boost: 100 / 86, tech: {}, pace: 1 }), 5);
    expect(boosted.fuel).toBe(Math.ceil((missionFuel({ SNIPER: 4 }, 3000, 2, 'HOSTILE', 1) * 86) / 100));
    expect(boosted.minutes).toBeLessThan(plain.minutes);
    expect(boosted.fuel).toBeLessThan(plain.fuel);
  });

  it('schemas and commandRequest handle the tree, node researching, FINISH_RESEARCH and battle boosts', () => {
    const started = applyCommand(labBase({ tree: { ORE_YIELD: 1 } }), { kind: 'RESEARCH_NODE', node: 'WIDE_STORES' }, T0);
    if (!started.ok) throw new Error(started.code);
    expect(baseDocSchema.parse(started.doc).tree).toEqual({ ORE_YIELD: 1 });
    expect(baseDocSchema.parse(started.doc).researching).toMatchObject({ node: 'WIDE_STORES', toLevel: 1 });
    expect(commandRequest({ kind: 'RESEARCH_NODE', node: 'WIDE_STORES' })).toEqual({ method: 'POST', path: '/api/v2/lab/node', body: { node: 'WIDE_STORES' } });
    expect(commandRequest({ kind: 'FINISH_RESEARCH' })).toEqual({ method: 'POST', path: '/api/v2/lab/finish', body: {} });

    const layout = [{ id: 'b1', kind: 'BUILDING' as const, type: 'BASTION' as const, x: 14, y: 18, level: 2 }];
    const s = scoutSession({ raidId: 'r1', layout, fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }] });
    beginBattle(s, { seed: 1, layout, garrisons: [], formation: 'STANDARD', boosts: { buildingHp: 10 } });
    const plain = scoutSession({ raidId: 'r2', layout, fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }] });
    beginBattle(plain, { seed: 1, layout, garrisons: [], formation: 'STANDARD' });
    expect(s.siege!.buildings[0]!.maxHp).toBeGreaterThan(plain.siege!.buildings[0]!.maxHp);

    const rep = replaySession({ raidId: 'r1', seed: 1, layout, garrisons: [], formation: 'STANDARD', fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }], commands: [], boosts: { buildingHp: 10 } });
    expect(rep.siege!.buildings[0]!.maxHp).toBe(s.siege!.buildings[0]!.maxHp);

    const boosts = { buildingHp: 10, wallHp: 14, shieldPct: 20 };
    expect(battleViewSchema.shape.base.shape.boosts.parse(boosts)).toEqual(boosts);
    expect(replaySchema.shape.boosts.parse({ buildingHp: 10 })).toEqual({ buildingHp: 10 });
  });

  it('dossier shows ~ on blurred probe reports and a traps/gates line', () => {
    const target: GalaxyPlanet = {
      id: 'them', name: 'Orrery-8', owner: 'Sable', position: { x: 900, y: 0, z: 0 },
      coreTier: 2, coreLevel: 6, satellites: [], shielded: false, isSelf: false, intel: 'RESOLVED', state: { kind: 'NORMAL' },
    };
    const make = (base: NonNullable<ProbeReport['base']>): IntelView => ({
      watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 25, crystal: 25, deuterium: 0 },
      probeReports: [{
        targetPlanetId: 'them', targetName: 'Orrery-8', targetUsername: 'Sable', at: new Date(T0 - 60_000), accuracy: 0.6, detected: false,
        stock: { low: 100, high: 200 }, deuteriumStock: null, defence: { low: 20, high: 50 }, fleetSize: { low: 2, high: 5 }, fleetHome: true,
        base, probeBattery: null,
      }],
    });
    const blurred = dossier({ target, planet: planetView(), intel: make({ km: 6, loot: { ALLOY: 10_000, CRYSTAL: 8_000, DEUTERIUM: 300 }, guns: [], fleet: { SWARM: 10 }, blurred: true }), reports: [], now: T0, publicSight: true });
    expect(blurred.facts.find((f) => f.key === 'loot')?.value).toContain('~');
    expect(blurred.facts.find((f) => f.key === 'homeFleet')?.value).toContain('~10');

    const keen = dossier({ target, planet: planetView(), intel: make({ km: 6, loot: { ALLOY: 12_345, CRYSTAL: 8_000, DEUTERIUM: 300 }, guns: [], fleet: { SWARM: 12 }, traps: 4, gates: 2 }), reports: [], now: T0, publicSight: true });
    expect(keen.facts.find((f) => f.key === 'loot')?.value).not.toContain('~');
    expect(keen.facts.find((f) => f.key === 'trapsGates')?.value).toBe('Traps 4 · Gates 2');

    // Schema parses blurred, traps, gates
    const parsed = intelSchema.parse({
      watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 1, crystal: 1, deuterium: 0 },
      probeReports: [{ ...make({ km: 6, loot: { ALLOY: 10_000, CRYSTAL: 0, DEUTERIUM: 0 }, guns: [], fleet: { SWARM: 10 }, blurred: true, traps: 4, gates: 2 }).probeReports[0]!, at: new Date(T0).toISOString() }],
    });
    expect(parsed.probeReports[0]?.base).toMatchObject({ blurred: true, traps: 4, gates: 2 });
  });
});
