import { describe, expect, it } from 'vitest';
import type { GalaxyPlanet, IntelView, ProbeReport } from '../src/api/schemas.js';
import { intelSchema } from '../src/api/schemas.js';
import { dossier } from '../src/lib/dossier.js';
import { planetView } from './fixtures.js';

/**
 * v2 G6b (owner 2026-12-03): a probe over a base reads it as a base, what CoC's scouting shows: the loot this sender
 * would find, the guns, the fleet at home, and its probe battery. The old game's firepower and shape lines are not
 * a base's, so they are not written.
 */
const NOW = new Date('2026-12-03T12:00:00.000Z').getTime();
const target: GalaxyPlanet = {
  id: 'them', name: 'Orrery-8', owner: 'Sable', position: { x: 900, y: 0, z: 0 },
  coreTier: 2, coreLevel: 6, satellites: [], shielded: false, isSelf: false, intel: 'RESOLVED', state: { kind: 'NORMAL' },
};
const report = (over: Partial<ProbeReport> = {}): ProbeReport => ({
  targetPlanetId: 'them', targetName: 'Orrery-8', targetUsername: 'Sable', at: new Date(NOW - 5 * 60_000), accuracy: 0.6, detected: false,
  stock: { low: 100, high: 200 }, deuteriumStock: null, defence: { low: 20, high: 50 }, fleetSize: { low: 2, high: 5 }, fleetHome: true,
  base: { km: 6, loot: { ALLOY: 12_000, CRYSTAL: 8_000, DEUTERIUM: 300 }, guns: [{ type: 'BASTION', level: 5, count: 2 }], fleet: { SWARM: 12, SHIELD: 3 } },
  probeBattery: null,
  ...over,
});
const intel = (r: ProbeReport): IntelView => ({ watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 25, crystal: 25, deuterium: 0 }, probeReports: [r] });
const read = (r: ProbeReport) => dossier({ target, planet: planetView(), intel: intel(r), reports: [], now: NOW, publicSight: true });

describe('a probe over a base', () => {
  it('the wire carries the base reading', () => {
    const parsed = intelSchema.parse({ watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 1, crystal: 1, deuterium: 0 },
      probeReports: [{ ...report(), at: new Date(NOW).toISOString() }] });
    expect(parsed.probeReports[0]?.base?.guns).toEqual([{ type: 'BASTION', level: 5, count: 2 }]);
  });

  it('is read as the loot, the guns, the fleet at home and the battery; not the old firepower', () => {
    const keys = read(report()).facts.filter((f) => f.source === 'probe').map((f) => f.key);
    expect(keys).toEqual(['loot', 'guns', 'homeFleet', 'probeBattery']);
    const facts = read(report()).facts;
    expect(facts.find((f) => f.key === 'guns')?.value).toContain('×2');
    expect(facts.find((f) => f.key === 'homeFleet')?.value).toContain('12');
  });

  /** Owner 2026-12-16: the fleet is read as an estimate ("tahmini çalışmalı"), a band per ship type. */
  it('reads the fleet at home as a band per type; an older report’s exact count stays as it was', () => {
    const banded = report({ base: { km: 6, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, guns: [], fleet: { SWARM: { low: 9, high: 15 }, SHIELD: { low: 2, high: 4 } }, scouted: true } });
    const parsed = intelSchema.parse({ watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 1, crystal: 1, deuterium: 0 },
      probeReports: [{ ...banded, at: new Date(NOW).toISOString() }] });
    expect(parsed.probeReports[0]?.base?.scouted).toBe(true);
    const value = read(banded).facts.find((f) => f.key === 'homeFleet')?.value ?? '';
    expect(value).toContain('9–15');
    expect(value).toContain('2–4');
    expect(value).not.toContain('×');
    expect(read(report()).facts.find((f) => f.key === 'homeFleet')?.value).toContain('×12');
  });

  it('an empty base says so', () => {
    const facts = read(report({ base: { km: 1, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, guns: [], fleet: {} } })).facts;
    expect(facts.find((f) => f.key === 'guns')?.value).not.toBe('');
    expect(facts.find((f) => f.key === 'homeFleet')?.value).not.toBe('');
  });
});

describe('the dossier page over a base', () => {
  it('prints no old haul estimate: the base’s own loot line is the reading', async () => {
    const { render } = await import('@testing-library/react');
    const { TargetDossier } = await import('../src/v2/hud/TargetDossier.js');
    const { container } = render(<TargetDossier target={target} planet={planetView({ fleet: { DART: 40 } })} intel={intel(report())} reports={[]} rivalSlot={null} now={NOW} />);
    expect(container.querySelector('[data-dossier-loot]')).toBeNull();
  });
});
