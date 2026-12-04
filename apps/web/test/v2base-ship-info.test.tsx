import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SHIP_TYPES, starterBase, settleDoc } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { shipTraits } from '../src/v2base/shipInfo.js';
import { ShopSheet } from '../src/v2base/ShopSheet.js';

/** Owner 2026-12-04 (K4): the cards in the menus said nothing about what they sell. */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const HELD = { alloy: 9e6, crystal: 9e6, deuterium: 9e4, gem: 0 };
const doc = () => { const d = starterBase(T0); return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'rl', type: 'RESEARCH_LAB' as const, level: 1 }] } }, T0); };
const open = (tab: ArmyTab) => render(<ArmySheet view={armyView(doc(), T0)} now={T0} tab={tab} held={HELD} onTab={() => undefined} onCommand={() => undefined} onClose={() => undefined} />);
const tile = (id: string) => document.querySelector(`[data-tile="${id}"]`);

describe('what a card says', () => {
  it('a ship to train: its hull, its fire and the room it takes', () => {
    open('SHIPYARD');
    const one = shipProfile('SNIPER', 1);
    expect(tile('SNIPER')?.textContent).toContain(String(one.hp));
    expect(tile('SNIPER')?.textContent).toContain(String(Math.round(one.dps)));
    // A ship that mends says what it mends, not what it hits with.
    expect(tile('REPAIR')?.textContent).toContain(String(Math.round(shipProfile('REPAIR', 1).heal)));
  });

  it('a research: what the next level adds', () => {
    open('LAB');
    const gain = shipProfile('SWARM', 2).hp - shipProfile('SWARM', 1).hp;
    expect(tile('lab-SWARM')?.textContent).toContain(`+${String(gain)}`);
  });

  it('its information opens over the list and closes back to it', () => {
    open('SHIPYARD');
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.info.of', { name: i18n.t('base2.ships.BOMBER') }) }));
    expect(document.body.textContent).toContain(i18n.t('base2.shipInfo.role.BOMBER'));
    expect(document.body.textContent).toContain(i18n.t('base2.shipInfo.traits.walls', { n: 4 }));
  });

  it('a building to build: its first figures, and its information', () => {
    render(<ShopSheet doc={doc()} held={HELD} onChoose={() => undefined} onClose={() => undefined} />);
    expect(tile('ALLOY_REFINERY')?.querySelector('[data-facts]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.info.of', { name: i18n.t('base2.items.ALLOY_REFINERY') }) }));
    expect(document.body.textContent).toContain(i18n.t('base2.info.stats.perHour'));
  });
});

describe('a ship’s traits', () => {
  it('come from the rules the battle runs', () => {
    expect(shipTraits('SWARM', 1).map((x) => x.key)).toEqual(['bodies', 'jumps']);
    expect(shipTraits('SHIELD', 1).map((x) => x.key)).toContain('defenses');
    expect(shipTraits('ASSASSIN', 1).map((x) => x.key)).toContain('stealth');
    expect(shipTraits('EMP', 1).map((x) => x.key)).toContain('emp');
    expect(shipTraits('VORTEX', 1).map((x) => x.key)).toContain('vortex');
    expect(shipTraits('HUNTER', 1).map((x) => x.key)).toEqual(['vsLight', 'huntsShips', 'weakVsBuildings']);
    expect(shipTraits('GUARDIAN', 1).map((x) => x.key)).toEqual(['aura']);
    expect(shipTraits('LANCER', 1).map((x) => x.key)).toEqual(['vsHeavy']);
  });

  it('shows exact Turkish names and counter lines for HUNTER, GUARDIAN and LANCER', () => {
    const tr = i18n.getFixedT('tr');
    expect(tr('base2.ships.HUNTER')).toBe('Avcı');
    expect(tr('base2.ships.GUARDIAN')).toBe('Muhafız');
    expect(tr('base2.ships.LANCER')).toBe('Mızrakçı');
    expect(tr('base2.shipInfo.traits.vsLight')).toBe('Hafif gemilere karşı güçlü');
    expect(tr('base2.shipInfo.traits.vsHeavy')).toBe('Ağır gemilere karşı güçlü');
    expect(tr('base2.shipInfo.traits.aura')).toBe('Yakındaki gemileri korur');
  });

  it('every ship has a name and role line in every language', () => {
    for (const code of LANGUAGES) for (const ship of SHIP_TYPES) {
      expect(i18n.getFixedT(code)(`base2.ships.${ship}`)).not.toContain('base2.');
      expect(i18n.getFixedT(code)(`base2.shipInfo.role.${ship}`)).not.toContain('base2.');
    }
  });
});
