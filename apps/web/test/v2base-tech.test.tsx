import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fleetTravelExact, missionFuel } from '@astera/rules';
import {
  SHIPS, applyCommand, buildSeconds, collectorPerHour, settleDoc, speedUpGems, starterBase,
  storageCapacity, trainSeconds, type BaseCommand, type BaseDoc,
} from '@astera/rules/base2d';
import type { GalaxyPlanet, IntelView, ProbeReport } from '../src/api/schemas.js';
import { intelSchema } from '../src/api/schemas.js';
import { commandRequest } from '../src/api/v2Commands.js';
import { baseDocSchema, battleViewSchema, replaySchema } from '../src/api/v2Schemas.js';
import { dossier } from '../src/lib/dossier.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { baseLaunchPlan } from '../src/v2base/launchPlan.js';
import { beginBattle, scoutSession } from '../src/v2base/liveRaid.js';
import { replaySession } from '../src/v2base/replay.js';
import { resourceView } from '../src/v2base/resourceModel.js';
import { shopEntries } from '../src/v2base/shopModel.js';
import { keepSignedPercent, techBranches } from '../src/v2base/techModel.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { planetView } from './fixtures.js';

const T0 = Date.UTC(2026, 11, 3);
afterEach(cleanup);

function labBase(over: Partial<BaseDoc> = {}, labLevel = 2): BaseDoc {
  const start = starterBase(T0);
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

describe('techModel', () => {
  it('groups 4 branches in order and classifies done, running, next, and locked (prereq / lab) states', () => {
    const doc = labBase({
      techs: ['RICH_HEARTHS', 'DEEP_VAULTS'],
      researching: { tech: 'TUNED_ENGINES', endsAt: T0 + 3_600_000 },
    }, 2);
    const branches = techBranches(doc, T0);
    expect(branches.map((b) => b.branch)).toEqual(['PRODUCER', 'RAIDER', 'DEFENDER', 'SCOUT']);
    const prod = branches[0]!.steps;
    expect(prod.map((r) => [r.id, r.state])).toEqual([
      ['RICH_HEARTHS', 'done'],
      ['DEEP_VAULTS', 'done'],
      ['MASTER_DRONES', 'locked'], // lab 2 < 4
      ['SERIAL_YARD', 'locked'],   // prereq MASTER_DRONES
    ]);
    expect(prod[2]!.lockReason).toEqual({ kind: 'lab', level: 4 });
    expect(prod[3]!.lockReason).toEqual({ kind: 'prereq', tech: 'MASTER_DRONES' });

    const raider = branches[1]!.steps;
    expect(raider[0]!.state).toBe('running');
    expect(raider[0]!.endsAt).toBe(T0 + 3_600_000);
    expect(raider[1]!.state).toBe('locked');
    expect(raider[1]!.lockReason).toEqual({ kind: 'prereq', tech: 'TUNED_ENGINES' });

    const defender = branches[2]!.steps;
    expect(defender[0]!.state).toBe('next');
    expect(defender[0]!.refusal).toBe('BUSY');
  });

  it('marks step 1 as next with null refusal when affordable and lab is idle', () => {
    const doc = labBase();
    const first = techBranches(doc, T0)[0]!.steps[0]!;
    expect(first).toMatchObject({ id: 'RICH_HEARTHS', state: 'next', refusal: null, lockReason: null });
  });

  it('joins signed and spaced percentages so they never break across lines in any locale (U2)', () => {
    expect(keepSignedPercent('İnşa süresi −%20')).toBe('İnşa süresi −\u2060%\u206020');
    expect(keepSignedPercent('Üretim +%10')).toBe('Üretim +\u2060%\u206010');
    expect(keepSignedPercent('Build time −20%')).toBe('Build time −\u206020\u2060%');
    expect(keepSignedPercent('Bauzeit −20 %')).toBe('Bauzeit −\u206020\u00A0%');
    for (const locale of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      for (const item of Object.values(locale.tech.items)) {
        const rendered = keepSignedPercent(item.effect.replace('{{pct}}', '20').replace('{{minutes}}', '5'));
        expect(rendered).not.toMatch(/[+\-−]%?\d/);
        expect(rendered).not.toMatch(/\d %/);
      }
    }
  });
});

describe('ArmySheet LAB segment and FINISH_RESEARCH', () => {
  it('switches to the Specialisation segment and starts a tech on tap', () => {
    const doc = labBase();
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    render(
      <ArmySheet view={armyView(doc, T0)} tech={techBranches(doc, T0)} now={T0} tab="LAB"
        held={{ alloy: 200_000, crystal: 200_000, deuterium: 500, gem: 500 }}
        onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />,
    );
    // Second tab row uses the kit's small segmented control (U2).
    expect(screen.getByRole('radiogroup', { name: 'Research' })).toHaveClass('gk-choices--sm');
    expect(screen.getByRole('tablist')).not.toHaveClass('gk-choices--sm');
    fireEvent.click(screen.getByRole('radio', { name: 'Specialisation' }));
    expect(screen.getByText('Producer')).toBeInTheDocument();
    expect(screen.getByText('Scout')).toBeInTheDocument();
    expect(document.querySelector('[data-tile="tech-MASTER_DRONES"]')?.textContent).toContain('−\u206010\u2060%');
    fireEvent.click(screen.getByRole('button', { name: /^Rich Hearths/i }));
    expect(onCommand).toHaveBeenCalledWith({ kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' });
  });

  it('shows the gem finish button on a running research and sends FINISH_RESEARCH', () => {
    const started = applyCommand(labBase(), { kind: 'RESEARCH_TECH', tech: 'RICH_HEARTHS' }, T0);
    if (!started.ok) throw new Error(started.code);
    const doc = started.doc;
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    render(
      <ArmySheet view={armyView(doc, T0)} tech={techBranches(doc, T0)} now={T0} tab="LAB"
        held={{ alloy: 200_000, crystal: 200_000, deuterium: 500, gem: 500 }}
        onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />,
    );
    const finishBtn = screen.getByRole('button', { name: /Finish now/i });
    expect(finishBtn.textContent).toContain(String(speedUpGems(2 * 3600)));
    fireEvent.click(finishBtn);
    expect(onCommand).toHaveBeenCalledWith({ kind: 'FINISH_RESEARCH' });
  });
});

describe('boosted numbers across sheets, launch plan, siege, schemas and probe dossier', () => {
  it('shows boosted rate, storage, build time and train time through the shared rules helpers', () => {
    const doc = labBase({ techs: ['RICH_HEARTHS', 'DEEP_VAULTS', 'MASTER_DRONES', 'SERIAL_YARD'] });
    expect(infoOf('ALLOY_REFINERY', 1, doc.techs).stats.find((s) => s.id === 'perHour')?.now).toBe(collectorPerHour('ALLOY_REFINERY', 1, doc.techs));
    expect(infoOf('ALLOY_STORAGE', 1, doc.techs).stats.find((s) => s.id === 'storage.ALLOY')?.now).toBe(1725);
    expect(resourceView(doc, [], 'ALLOY').perHour).toBe(collectorPerHour('ALLOY_REFINERY', 1, doc.techs));
    expect(resourceView(doc, [], 'ALLOY').cap).toBe(storageCapacity(doc.econ).ALLOY);
    const refEntry = shopEntries(doc, 'RESOURCES').find((e) => e.type === 'ALLOY_REFINERY')!;
    expect(refEntry.seconds).toBe(buildSeconds('ALLOY_REFINERY', 1, doc.techs));
    expect(armyView(doc, T0).ships.find((s) => s.ship === 'SWARM')?.seconds).toBe(trainSeconds('SWARM', doc.techs));
    expect(trainSeconds('SWARM', doc.techs)).toBeLessThan(SHIPS.SWARM.trainSeconds);
  });

  it('baseLaunchPlan applies TUNED_ENGINES (+10 % speed) and FUEL_RECOVERY (-20 % fuel)', () => {
    const mods = { boost: 1, tech: {} };
    const plain = baseLaunchPlan({ position: { x: 0, y: 0, z: 0 }, ready: { SNIPER: 4 }, deuterium: 200, baysFree: 2, mods }, { x: 3000, y: 0, z: 0 }, { SNIPER: 4 }, 1);
    const boosted = baseLaunchPlan({ position: { x: 0, y: 0, z: 0 }, ready: { SNIPER: 4 }, deuterium: 200, baysFree: 2, mods, techs: ['TUNED_ENGINES', 'FUEL_RECOVERY'] }, { x: 3000, y: 0, z: 0 }, { SNIPER: 4 }, 1);
    expect(boosted.minutes).toBeCloseTo(fleetTravelExact(3000, { SNIPER: 4 }, { boost: 1.1, tech: {}, pace: 1 }), 5);
    expect(boosted.fuel).toBe(Math.ceil((missionFuel({ SNIPER: 4 }, 3000, 2, 'HOSTILE', 1) * 80) / 100));
    expect(boosted.minutes).toBeLessThan(plain.minutes);
    expect(boosted.fuel).toBeLessThan(plain.fuel);
  });

  it('schemas and commandRequest handle techs, tech researching, FINISH_RESEARCH and battle boosts', () => {
    const started = applyCommand(labBase({ techs: ['RICH_HEARTHS'] }), { kind: 'RESEARCH_TECH', tech: 'DEEP_VAULTS' }, T0);
    if (!started.ok) throw new Error(started.code);
    expect(baseDocSchema.parse(started.doc).techs).toEqual(['RICH_HEARTHS']);
    expect(commandRequest({ kind: 'RESEARCH_TECH', tech: 'DEEP_VAULTS' })).toEqual({ method: 'POST', path: '/api/v2/lab/tech', body: { tech: 'DEEP_VAULTS' } });
    expect(commandRequest({ kind: 'FINISH_RESEARCH' })).toEqual({ method: 'POST', path: '/api/v2/lab/finish', body: {} });

    const layout = [{ id: 'b1', kind: 'BUILDING' as const, type: 'BASTION' as const, x: 14, y: 18, level: 2 }];
    const s = scoutSession({ raidId: 'r1', layout, fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }] });
    beginBattle(s, { seed: 1, layout, garrisons: [], formation: 'STANDARD', boosts: { gunHp: 1.1 } });
    const plain = scoutSession({ raidId: 'r2', layout, fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }] });
    beginBattle(plain, { seed: 1, layout, garrisons: [], formation: 'STANDARD' });
    expect(s.siege!.buildings[0]!.maxHp).toBeGreaterThan(plain.siege!.buildings[0]!.maxHp);

    const rep = replaySession({ raidId: 'r1', seed: 1, layout, garrisons: [], formation: 'STANDARD', fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }], commands: [], boosts: { gunHp: 1.1 } });
    expect(rep.siege!.buildings[0]!.maxHp).toBe(s.siege!.buildings[0]!.maxHp);

    expect(battleViewSchema.shape.base.shape.boosts.parse({ gunHp: 1.1, wallHp: 1.15, takeoffTicks: 21 })).toEqual({ gunHp: 1.1, wallHp: 1.15, takeoffTicks: 21 });
    expect(replaySchema.shape.boosts.parse({ gunHp: 1.1 })).toEqual({ gunHp: 1.1 });
  });

  it('dossier shows ~ on blurred probe reports and traps/gates line for KEEN_EYE', () => {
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
