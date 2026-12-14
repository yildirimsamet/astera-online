import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { V2_STRATEGIC_WEAPONS_ENABLED } from '@astera/rules/base2d';
import { describe, expect, it, vi } from 'vitest';
import type { GalaxyPlanet, IntelView } from '../src/api/schemas.js';
import { dossier } from '../src/lib/dossier.js';
import { ViewSheet } from '../src/v2/hud/ViewSheet.js';
import { planetView } from './fixtures.js';

/**
 * v2 G6 (owner 2026-12-03): THE TELESCOPE IS CLOSED IN A BASE SEASON. Whether a world's fleet is home is public, so
 * the dossier reads it as the public surface and never asks for a telescope; the view has no telescope switch.
 */
const NOW = new Date('2026-12-03T12:00:00.000Z').getTime();
const target = (over: Partial<GalaxyPlanet> = {}): GalaxyPlanet => ({
  id: 'them', name: 'Orrery-8', owner: 'Sable', position: { x: 9_000, y: 0, z: 0 },
  coreTier: 2, coreLevel: 6, satellites: [], shielded: false, isSelf: false,
  intel: 'RESOLVED', state: { kind: 'NORMAL' }, ...over,
});
const intel: IntelView = { watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 25, crystal: 25, deuterium: 0 }, probeReports: [] };
const read = (world: GalaxyPlanet, publicSight: boolean) =>
  dossier({ target: world, planet: planetView(), intel, reports: [], now: NOW, publicSight });

describe('public sight in the dossier', () => {
  it('a fleet reading is public, not the telescope’s', () => {
    const fleet = read(target({ fleet: { status: 'AWAY', staleMinutes: 0, etaMinutes: 12, clarity: 'FULL' } }), true).facts.find((f) => f.key === 'fleet');
    expect(fleet?.source).toBe('public');
  });

  it('no telescope gap is offered, wherever the world is', () => {
    expect(read(target(), true).gaps.some((g) => g.closes === 'telescope')).toBe(false);
    expect(read(target(), false).gaps.some((g) => g.closes === 'telescope')).toBe(true);
  });
});

describe('public sight in the view', () => {
  it('there is no telescope switch, and the radar’s stays', () => {
    render(<ViewSheet shard="EU-1" radar onToggleRadar={vi.fn()} onOpenEvents={vi.fn()} onClose={vi.fn()} />);
    expect(document.querySelector('[data-sensor-toggle="telescope"]')).toBeNull();
    expect(document.querySelector('[data-sensor-toggle="radar"]')).not.toBeNull();
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
  });
});

describe('public sight on the galaxy screen', () => {
  const src = (path: string) => readFileSync(path, 'utf8');
  it('draws no telescope reach and offers no switch in a base game; the dossiers read it public', () => {
    const view = src('src/screens/GalaxyView.tsx');
    expect(view).toMatch(/showTelescopeReach=\{!baseGame && \(/);
    expect(view).toMatch(/\.\.\.\(baseGame \? \{\} : \{ telescope: showTelescopeReach/);
    expect(src('src/galaxy/FocusPanel.tsx')).toMatch(/ownPeakCore, now, publicSight: baseGame \}\);/);
    expect(src('src/v2/hud/TargetDossier.tsx')).toMatch(/const publicSight = useBaseGame\(\) !== null;/);
  });
});

/**
 * v2 G6b: what the base season closed stays out of a world's card: the Aegis capital rule, the firepower gauge, the
 * development band against your own, the battle-composition gap, and the old strategic strikes (they come back as the
 * Weapons Workshop, G7).
 */
describe('closed rules in a base world’s card', () => {
  const src = (path: string) => readFileSync(path, 'utf8');
  it('the dossier asks for no battle and draws no band against yours', () => {
    const read = (publicSight: boolean) => dossier({ target: target(), planet: planetView(), intel, reports: [], now: NOW, publicSight, ownPeakCore: 4 });
    expect(read(true).gaps.some((g) => g.key === 'composition')).toBe(false);
    expect(read(false).gaps.some((g) => g.key === 'composition')).toBe(true);
    expect(read(true).facts.find((f) => f.key === 'development')?.note).toBeUndefined();
  });

  it('the card leaves out the Aegis rule, the firepower gauge and the old strikes in a base game', () => {
    const focus = src('src/galaxy/FocusPanel.tsx');
    expect(focus).toMatch(/\{!baseGame && !school && !gate\.aboard && !target\.clanmate/);
    // The strikes stay out of a base game while its strategic weapons are switched off (810c5d54, owner 2026-12-13).
    expect(V2_STRATEGIC_WEAPONS_ENABLED).toBe(false);
    expect(focus).toMatch(/\{\(!baseGame \|\| V2_STRATEGIC_WEAPONS_ENABLED\) && onDeathStar && !target\.clanmate/);
    expect(focus).toMatch(/\{\(!baseGame \|\| V2_STRATEGIC_WEAPONS_ENABLED\) && planet\.radiationBombsAvailable/);
    expect(src('src/v2/hud/TargetDossier.tsx')).toMatch(/\{!publicSight && \(\s*<div className="gk-dossier__part">\s*<ForceRuler/);
    // The intel screen's watch shelf has no telescope in a base game.
    expect(src('src/screens/IntelScreen.tsx')).toMatch(/\{!baseGame && \(\s*<TelescopeShelf/);
  });
});
