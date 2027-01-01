import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHIP_TYPES, TREE_NODES, V2_WALLS_ENABLED, starterBase, settleDoc } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { full } from '../src/lib/format.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { shipLineKey, shipStats, shipTraits } from '../src/v2base/shipInfo.js';
import { HangarFleet } from '../src/v2base/HangarFleet.js';
import { StatBar } from '../src/game-ui/index.js';
import { ShopSheet } from '../src/v2base/ShopSheet.js';

// The stage's live 3D hull needs WebGL; the sheet's words are what these read.
vi.mock('../src/v2base/ShipFigure.js', () => ({ ShipFigure: () => null }));
vi.mock('../src/v2base/BuildingFigure.js', () => ({ BuildingFigure: () => null }));

/** Owner 2026-12-04 (K4): the cards in the menus said nothing about what they sell. */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const HELD = { alloy: 9e6, crystal: 9e6, deuterium: 9e4, gem: 0 };
const doc = () => { const d = starterBase(T0); return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'rl', type: 'RESEARCH_LAB' as const, level: 1 }] } }, T0); };
const open = (tab: ArmyTab) => render(<ArmySheet view={armyView(doc(), T0)} onOpenTree={() => undefined} onBuild={() => undefined} now={T0} tab={tab} held={HELD} onTab={() => undefined} onCommand={() => undefined} onClose={() => undefined} />);
const tile = (id: string) => document.querySelector(`[data-ship="${id}"]`);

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
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.ships.SWARM')}`) }));
    expect(document.body.textContent).toContain(`+${String(Math.round(gain))}`);
  });

  it('its information opens over the list and closes back to it', () => {
    open('SHIPYARD');
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.info.of', { name: i18n.t('base2.ships.BOMBER') }) }));
    expect(document.body.textContent).toContain(i18n.t(shipLineKey('BOMBER')));
    expect(document.body.textContent.includes(i18n.t('base2.shipInfo.traits.walls', { n: 4 }))).toBe(V2_WALLS_ENABLED);
  });

  /** Owner 2026-12-27: "İnşa menüsündeki tab butonlarına butona göre iconlar ekle", as the Army's. */
  it('the build menu\'s shelves each wear their own mark over the name', () => {
    render(<ShopSheet idle={1} doc={doc()} held={HELD} onChoose={() => undefined} onClose={() => undefined} />);
    expect(screen.getByRole('tablist').className).toContain('gk-tabs--stacked');
    const marks = screen.getAllByRole('tab').map((tab) => tab.querySelector('.gk-tab__glyph path')?.getAttribute('d'));
    expect(marks).toHaveLength(4);
    expect(marks.every(Boolean)).toBe(true);
    expect(new Set(marks).size).toBe(4);
  });

  it('a building to build: its first figures, and its information', () => {
    render(<ShopSheet idle={1} doc={doc()} held={HELD} onChoose={() => undefined} onClose={() => undefined} />);
    expect(tile('ALLOY_REFINERY')?.querySelector('[data-facts]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.info.of', { name: i18n.t('base2.items.ALLOY_REFINERY') }) }));
    expect(document.body.textContent).toContain(i18n.t('base2.info.stats.perHour'));
  });
});

/** Owner 2027-01-01: with every builder drone at work the build menu looked open, and the press was refused on the field. */
describe('the build menu with no free builder drone', () => {
  const NO_DRONE = i18n.t('base2.refuse.NO_BUILDER');
  const shelf = (type: string) => document.querySelector(`[data-tile="${type}"]`)!;
  const key = (type: string) => shelf(type).querySelector<HTMLElement>('.gk-bshop__go')!;
  it('says so once, dims what a drone must build, and a press opens its information instead of placing it', () => {
    const onChoose = vi.fn();
    render(<ShopSheet idle={0} doc={doc()} held={HELD} onChoose={onChoose} onClose={() => undefined} />);
    expect(screen.getAllByText(NO_DRONE)).toHaveLength(1);
    expect(shelf('CRYSTAL_STORAGE')).toHaveAttribute('data-state', 'full');
    expect(key('CRYSTAL_STORAGE')).toHaveAccessibleName(new RegExp(NO_DRONE));
    fireEvent.click(key('CRYSTAL_STORAGE'));
    expect(onChoose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveTextContent(i18n.t('base2.items.CRYSTAL_STORAGE'));
  });
  it('a new drone dock needs no drone: it is still sold', () => {
    const onChoose = vi.fn();
    render(<ShopSheet idle={0} doc={doc()} held={HELD} onChoose={onChoose} onClose={() => undefined} />);
    expect(shelf('BUILDER_DOCK')).toHaveAttribute('data-state', 'ready');
    fireEvent.click(key('BUILDER_DOCK'));
    expect(onChoose).toHaveBeenCalledWith('BUILDER_DOCK');
  });
  it('a thing the Command Center has not opened keeps its lock', () => {
    const locks = (idle: number) => {
      render(<ShopSheet idle={idle} doc={doc()} held={HELD} tab="DEFENSE" onChoose={() => undefined} onClose={() => undefined} />);
      const found = [...document.querySelectorAll('.gk-bshop[data-locked]')].map((e) => e.getAttribute('data-tile'));
      cleanup();
      return found;
    };
    expect(locks(0)).toEqual(locks(1));
    expect(locks(0).length).toBeGreaterThan(0);
  });
});

/** The view's "Build a Radar Station" (owner 2026-12-07) opens the shop on the shelf that sells it. */
describe('the shop opened at a shelf', () => {
  it('starts on the tab it is asked for', () => {
    render(<ShopSheet idle={1} doc={doc()} held={HELD} tab="DEFENSE" onChoose={() => undefined} onClose={() => undefined} />);
    const shelf = (id: string) => document.querySelector(`[data-tile="${id}"]`);
    expect(shelf('RADAR_STATION')).not.toBeNull();
    expect(shelf('ALLOY_REFINERY')).toBeNull();
  });
});

/** D1: a bar is read against the figure the ship reaches at its last level, so growth shows. */
describe('a ship’s figures as bars', () => {
  it('each figure carries the value at the last level as its scale, and the next level’s', () => {
    const top = shipProfile('BOMBER', 5);
    const at3 = shipProfile('BOMBER', 3);
    const hp = shipStats('BOMBER', 2).find((s) => s.id === 'hp')!;
    expect(hp.max).toBe(top.hp);
    expect(hp.next).toBe(at3.hp);
    const dps = shipStats('BOMBER', 2).find((s) => s.id === 'dps')!;
    expect(dps.max).toBe(Math.round(top.dps));
    expect(shipStats('BOMBER', 5).every((s) => s.next === null && s.max === s.now)).toBe(true);
  });
});

describe('a ship’s traits', () => {
  it('come from the rules the battle runs', () => {
    expect(shipTraits('SWARM', 1).map((x) => x.key)).toEqual(V2_WALLS_ENABLED ? ['bodies', 'jumps'] : ['bodies']);
    expect(shipTraits('SHIELD', 1).map((x) => x.key)).toContain('defenses');
    expect(shipTraits('ASSASSIN', 1).map((x) => x.key)).toContain('stealth');
    expect(shipTraits('EMP', 1).map((x) => x.key)).toContain('emp');
    expect(shipTraits('VORTEX', 1).map((x) => x.key)).toContain('vortex');
    // Faz 5 (G2): no hidden class multiplier or aura; armour and the Shield's barrier are what the card says.
    expect(shipTraits('HUNTER', 1).map((x) => x.key)).toEqual(['huntsShips']);
    expect(shipTraits('BULWARK', 1)).toContainEqual({ key: 'armor', n: 9 });
    expect(shipTraits('GUARDIAN', 1)).toContainEqual({ key: 'armor', n: 7 });
    expect(shipTraits('SHIELD', 1)).toContainEqual({ key: 'shield', n: 430 });
    expect(shipTraits('EMP', 1)).toContainEqual({ key: 'emp', n: 3 });
    // The mid and end game ships (docs/orta-son-oyun-savas-plani-2026-12-24.md §4), and the two live ships it changed.
    expect(shipTraits('HOOK', 1)).toContainEqual({ key: 'hook', n: 4 });
    expect(shipTraits('MIRROR', 1).map((x) => x.key)).toEqual(['defenses', 'mirror', 'shield']);
    expect(shipTraits('COLOSSUS', 1)).toContainEqual({ key: 'sweep', n: 1.8 });
    expect(shipTraits('COLOSSUS', 1)).toContainEqual({ key: 'burns', n: 2.5 });
    expect(shipTraits('VORTEX', 1)).toContainEqual({ key: 'crush', n: 2 });
    expect(shipTraits('LANCER', 1)).toContainEqual({ key: 'lance' });
  });

  it('shows exact Turkish names and the armour and shield lines', () => {
    const tr = i18n.getFixedT('tr');
    expect(tr('base2.ships.HUNTER')).toBe('Avcı');
    expect(tr('base2.ships.GUARDIAN')).toBe('Muhafız');
    expect(tr('base2.ships.LANCER')).toBe('Mızrakçı');
    expect(tr('base2.shipInfo.traits.armor', { n: 9 })).toBe('9 zırh: ona gelen her vuruştan 9 hasar düşer');
    expect(tr('base2.shipInfo.traits.shield', { n: 430 })).toBe('Önden gelen atışları tutan 430 puanlık enerji kalkanı açar');
  });

  it('every ship has a name and role line in every language', () => {
    for (const code of LANGUAGES) for (const ship of SHIP_TYPES) {
      expect(i18n.getFixedT(code)(`base2.ships.${ship}`)).not.toContain('base2.');
      expect(i18n.getFixedT(code)(`base2.shipInfo.role.${ship}`)).not.toContain('base2.');
    }
  });
});

/** Owner 2026-12-24: "tabiki gösterilmeli, düzgün kaliteli akıllıca": what research and parts give a ship is in its figures. */
describe('a ship’s own research and parts in its figures', () => {
  const worn = [{ id: 'REINFORCED_HULL', level: 1 }, { id: 'DEATH_SHRAPNEL', level: 1 }] as const;
  const kitted = () => {
    const d = doc();
    return {
      ...d, tree: { ...d.tree, HULL_PLATE: 1, SHIP_GUNS: 1 }, army: [{ ship: 'HUNTER' as const, level: 1, hpLost: 0 }],
      econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'mw', type: 'MODULE_WORKSHOP' as const, level: 2 }] },
      modules: { ...d.modules, DEATH_SHRAPNEL: 1 }, loadouts: { HUNTER: worn.map((w) => w.id) },
    };
  };
  const plate = TREE_NODES.find((n) => n.id === 'HULL_PLATE')!.effect[0]!;
  const lift = () => armyView(kitted(), T0).lift('HUNTER');
  const about = (name: RegExp) => { fireEvent.click(screen.getByRole('button', { name })); return screen.getByRole('dialog'); };

  it('a figure is the whole of it, says what the ship has without them and where the rest comes from', () => {
    const hp = shipStats('HUNTER', 1, lift()).find((s) => s.id === 'hp')!;
    expect(hp.now).toBe(shipProfile('HUNTER', 1, lift()).hp);
    expect(hp.base).toBe(shipProfile('HUNTER', 1).hp);
    expect(hp.now).toBeGreaterThan(hp.base);
    expect(hp.from).toEqual([{ id: 'HULL_PLATE', pct: plate }, { id: 'REINFORCED_HULL', pct: 10 }]);
    expect(hp.next).toBe(shipProfile('HUNTER', 2, lift()).hp);
    expect(hp.max).toBe(shipProfile('HUNTER', 5, lift()).hp);
    expect(shipStats('HUNTER', 1).every((s) => s.from.length === 0 && s.base === s.now)).toBe(true);
  });

  it('a mender’s healing is raised by its part and not by Ship Guns, as in battle', () => {
    const heal = shipStats('REPAIR', 1, { boosts: { shipDmg: 20 }, worn: [{ id: 'POWER_CORE', level: 1 }] }).find((s) => s.id === 'heal')!;
    expect(heal.from).toEqual([{ id: 'POWER_CORE', pct: 8 }]);
  });

  it('the hangar’s card shows the whole figure lit, and its sheet names each source; a part that raises no figure is told as a fact', () => {
    const view = armyView(kitted(), T0);
    render(<HangarFleet army={kitted().army} view={view} />);
    const heart = tile('HUNTER')!.querySelector('[data-stat="heart"]')!;
    expect(heart).toHaveTextContent(full(shipProfile('HUNTER', 1, lift()).hp));
    expect(heart).toHaveAttribute('data-lit');
    const sheet = about(/^Information: Hunter/);
    expect(sheet).toHaveTextContent(`Hull Plate+${String(plate)}%`);
    expect(sheet).toHaveTextContent('Reinforced Hull+10%');
    expect(sheet).toHaveTextContent('Death Shrapnel');
  });

  it('a commander with neither sees plain figures and no source', () => {
    const d = { ...doc(), army: [{ ship: 'HUNTER' as const, level: 1, hpLost: 0 }] };
    render(<HangarFleet army={d.army} view={armyView(d, T0)} />);
    expect(tile('HUNTER')!.querySelector('[data-stat="heart"]')).not.toHaveAttribute('data-lit');
    expect(about(/^Information: Hunter/).querySelector('.gk-statbar__from')).toBeNull();
  });

  it('the bar tells the added share apart from the ship’s own', () => {
    const { container } = render(<StatBar hue="hp" label="Hull" value="120" now={120} base={100} next={null} max={200} maxed="MAX" />);
    const bar = container.querySelector<HTMLElement>('.gk-statbar')!;
    expect(bar.style.getPropertyValue('--fill')).toBe('60%');
    expect(bar.style.getPropertyValue('--added')).toBe('10%');
    expect(container.querySelector('.gk-statbar__added')).not.toBeNull();
  });
});
