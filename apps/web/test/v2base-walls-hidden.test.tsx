import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPSULE_TYPES, SHIP_TYPES, V2_WALLS_ENABLED, settleDoc, starterBase } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';
import { armyView, capsuleEffectKey } from '../src/v2base/armyModel.js';
import { shipLineKey, shipTraits } from '../src/v2base/shipInfo.js';
import { roleOf } from '../src/v2base/shipRole.js';
import { shelfOf } from '../src/v2base/shopModel.js';
import { treeView } from '../src/v2base/treeModel.js';

// The stage's live 3D hull needs WebGL; the sheet's words are what these read.
vi.mock('../src/v2base/ShipFigure.js', () => ({ ShipFigure: () => null }));
vi.mock('../src/v2base/BuildingFigure.js', () => ({ BuildingFigure: () => null }));

/**
 * WALLS ARE HIDDEN ON EVERY SCREEN (owner 2026-12-17: "Sur frontendde gizlensin. Menüden gizlensin, gemilerdeki surdan
 * atlar iconu gizlensin. Başka yerler varsa gizlensin."). Nothing is deleted: `V2_WALLS_ENABLED` brings it all back.
 */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 17);
const HELD = { alloy: 9e6, crystal: 9e6, deuterium: 9e4, gem: 0 };
const doc = () => { const d = starterBase(T0); return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'rl', type: 'RESEARCH_LAB' as const, level: 1 }] } }, T0); };
/** What a reader would call a wall, in each language: the wall itself and the barrier it is named. */
const WALL_WORDS: Record<string, RegExp> = {
  tr: /(^|[\s,.;:])sur|bariyer/i, en: /wall|barrier/i, de: /mauer|barriere/i, es: /muro|barrera/i, fr: /(^|[\s'])murs?\b|barrière/i, ja: /壁|バリア/,
};

describe('walls hidden on every screen (owner 2026-12-17)', () => {
  it('the switch is off', () => { expect(V2_WALLS_ENABLED).toBe(false); });

  it('the shop sells no wall', () => { expect(shelfOf('ENERGY_WALL')).toBeNull(); });

  it('no ship card wears the flies-over-walls badge, the Swarm and the Assassin included', () => {
    render(<ArmySheet view={armyView(doc(), T0)} tree={treeView(doc(), T0)} onOpenTree={() => undefined} now={T0} tab="SHIPYARD" held={HELD} onTab={() => undefined} onCommand={() => undefined} onClose={() => undefined} />);
    expect(document.querySelector('[data-ship="SWARM"]')).not.toBeNull();
    expect(document.querySelector('.gk-shipcard__walls')).toBeNull();
  });

  it('no ship lists a wall among its traits, nor is called a wall breaker', () => {
    for (const ship of SHIP_TYPES) for (const level of [1, 5]) {
      expect(shipTraits(ship, level).map((x) => x.key), ship).not.toContain('jumps');
      expect(shipTraits(ship, level).map((x) => x.key), ship).not.toContain('walls');
      expect(roleOf(shipProfile(ship, level)), ship).not.toBe('wallBreaker');
    }
  });

  it('no line about a ship or a capsule speaks of walls, in any language', () => {
    for (const code of LANGUAGES) {
      const t = i18n.getFixedT(code);
      for (const ship of SHIP_TYPES) expect(t(shipLineKey(ship)), `${code} ${ship}`).not.toMatch(WALL_WORDS[code]!);
      for (const capsule of CAPSULE_TYPES) expect(t(capsuleEffectKey(capsule)), `${code} ${capsule}`).not.toMatch(WALL_WORDS[code]!);
      expect(t(shipLineKey('BOMBER'))).not.toContain('base2.');
      expect(t(capsuleEffectKey('BREAKER'))).not.toContain('base2.');
    }
  });

  it('the research tree shows no Barrier Power, and Hard Buildings leads straight to the Defence tip', () => {
    const view = treeView(doc(), T0);
    expect(view.nodes.map((n) => n.id)).not.toContain('BARRIER_POWER');
    expect(view.edges.some((e) => e.from === 'BARRIER_POWER' || e.to === 'BARRIER_POWER')).toBe(false);
    expect(view.edges.map((e) => e.id)).toContain('HARD_BUILDINGS>FORTRESS_SHIELD');
    expect(view.branches.DEFENCE.max).toBe(18);
  });
});
