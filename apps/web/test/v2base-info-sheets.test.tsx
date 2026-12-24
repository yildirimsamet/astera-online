import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASTERA_BUILDINGS, COC_BUILDINGS, COC_TRAPS, settleDoc, starterBase, type BaseCommand } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';

// The stage's live 3D hull needs WebGL; the sheet's words are what these read.
vi.mock('../src/v2base/ShipFigure.js', () => ({ ShipFigure: () => null }));
vi.mock('../src/v2base/BuildingFigure.js', () => ({ BuildingFigure: ({ type }: { type: string }) => <i data-figure={type} /> }));
import { armyView } from '../src/v2base/armyModel.js';
import { cardOf } from '../src/v2base/cardModel.js';
import { InfoSheet } from '../src/v2base/InfoSheet.js';
import { UpgradeSheet } from '../src/v2base/UpgradeSheet.js';
import { FIGURE_BOX, figureFrame, modelOf } from '../src/v2base/buildingModels.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * THE INFO SHEETS IN THE PAINTED LOOK (owner 2026-12-04, D1 approved): the unit big on its stage, the growing figures as
 * coloured bars with the next level's gain, the fixed ones as fact cards; the Lab is a wall of pictures and a tile opens
 * the ship's sheet with its research on one press.
 */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const HELD = { alloy: 9e6, crystal: 9e6, deuterium: 9e4, gem: 0 };
const labDoc = () => {
  const d = withStarterCollectors(starterBase(T0));
  return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'rl', type: 'RESEARCH_LAB' as const, level: 1 }] } }, T0);
};

describe('the Lab as a wall of pictures', () => {
  it('a ship tile opens its sheet with the gain on the bar, and the research is one press', () => {
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    render(<ArmySheet view={armyView(labDoc(), T0)} onOpenTree={() => undefined} onBuild={() => undefined} now={T0} tab="LAB" held={HELD} onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />);
    expect(document.querySelectorAll('.gk-shipcard').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.ships.SWARM')}`) }));
    const gain = shipProfile('SWARM', 2).hp - shipProfile('SWARM', 1).hp;
    expect(document.querySelector('.gk-unitstage')).not.toBeNull();
    expect(screen.getByText(`+${String(Math.round(gain))}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade'), 'i') }));
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'RESEARCH', ship: 'SWARM' });
  });
});

describe('a building’s information and its upgrade', () => {
  it('information: the stage, a bar for each growing figure, a fact for its reach', () => {
    render(<InfoSheet type="BASTION" level={4} onClose={() => undefined} />);
    expect(document.querySelector('.gk-unitstage')).not.toBeNull();
    expect(document.querySelectorAll('.gk-statbar')).toHaveLength(2);
    expect(document.querySelector('.gk-factgrid')?.textContent).toContain(i18n.t('base2.info.stats.range'));
  });

  it('upgrade: the Shipyard shows the ships its next level brings, by picture and name, before the press (owner 2026-12-22)', () => {
    const start = withStarterCollectors(starterBase(T0));
    const doc = settleDoc({ ...start, econ: { ...start.econ, buildings: [...start.econ.buildings, { id: 'sy', type: 'SHIPYARD' as const, level: 1 }] } }, T0);
    render(<UpgradeSheet type="SHIPYARD" card={cardOf(doc, 'sy', T0)!} held={{ ALLOY: 9e6, CRYSTAL: 9e6, DEUTERIUM: 9e4 }} gems={0} onConfirm={() => undefined} onClose={() => undefined} />);
    expect(screen.getByText(i18n.t('base2.info.unlocks', { level: 2 }))).toBeInTheDocument();
    for (const ship of ['SNIPER', 'SHIELD', 'REPAIR'] as const) {
      const tile = screen.getByText(i18n.t(`base2.ships.${ship}`)).closest('.v2-info__new')!;
      expect(tile.querySelector('img')?.getAttribute('src')).toMatch(/\/ships\//);
    }
  });

  it('a Module Workshop\'s next level shows the parts it sells, each by its picture and name', () => {
    render(<InfoSheet type="MODULE_WORKSHOP" level={1} onClose={() => undefined} />);
    for (const part of ['RICOCHET', 'REACTIVE_PLATES', 'RUN_UP'] as const) {
      const tile = screen.getByText(i18n.t(`base2.modules.items.${part}.name`)).closest('.v2-info__new')!;
      expect(tile.querySelector('img')?.getAttribute('src')).toMatch(/\/parts\//);
    }
    expect(screen.getByText(i18n.t('base2.info.stats.partSlots'))).toBeInTheDocument();
  });

  it('upgrade: the next level on the stage and the gains on the bars', () => {
    const doc = settleDoc(withStarterCollectors(starterBase(T0)), T0);
    const id = doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY')!.id;
    const card = cardOf(doc, id, T0)!;
    render(<UpgradeSheet type="ALLOY_REFINERY" card={card} held={{ ALLOY: 9e6, CRYSTAL: 9e6, DEUTERIUM: 9e4 }} gems={0} onConfirm={() => undefined} onClose={() => undefined} />);
    expect(document.querySelector('.gk-unitstage')).not.toBeNull();
    const bars = document.querySelectorAll('.gk-statbar');
    expect(bars.length).toBeGreaterThan(0);
    expect([...bars].every((b) => b.querySelector('.gk-statbar__plus') !== null)).toBe(true);
  });

  /** Owner 2026-12-11: the buildings on their stage as their 3D models, as the ships show (T-01). */
  it('a building with a model stands on the stage as that model, its picture gone', () => {
    render(<InfoSheet type="BASTION" level={4} onClose={() => undefined} />);
    expect(document.querySelector('.gk-unitstage [data-figure="BASTION"]')).not.toBeNull();
    expect(document.querySelector('.gk-unitstage__art')).toBeNull();
    expect(screen.getByRole('img', { name: i18n.t('base2.items.BASTION') })).toBeInTheDocument();
  });

  it('the upgrade sheet shows the same model', () => {
    const doc = settleDoc(withStarterCollectors(starterBase(T0)), T0);
    const id = doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY')!.id;
    render(<UpgradeSheet type="ALLOY_REFINERY" card={cardOf(doc, id, T0)!} held={{ ALLOY: 9e6, CRYSTAL: 9e6, DEUTERIUM: 9e4 }} gems={0} onConfirm={() => undefined} onClose={() => undefined} />);
    expect(document.querySelector('.gk-unitstage [data-figure="ALLOY_REFINERY"]')).not.toBeNull();
  });

  it('the Weapons Workshop says each of its notes once', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<InfoSheet type="WEAPONS_WORKSHOP" level={4} onClose={() => undefined} />);
    expect(spy.mock.calls.filter((c) => String(c[0]).includes('same key'))).toEqual([]);
    spy.mockRestore();
  });

  /** A wall stands as its post model since 9ec82faa, so its stage shows the model like every other building. */
  it('a wall stands on the stage as its model', () => {
    render(<InfoSheet type="ENERGY_WALL" level={1} onClose={() => undefined} />);
    expect(document.querySelector('.gk-unitstage [data-figure="ENERGY_WALL"]')).not.toBeNull();
  });

  it('every building and trap has a model to stand on its stage', () => {
    const all = [...Object.keys(COC_BUILDINGS), ...Object.keys(ASTERA_BUILDINGS), ...Object.keys(COC_TRAPS)];
    expect(all.filter((type) => modelOf(type) === null)).toEqual([]);
  });
});

describe('a building framed on its stage', () => {
  /** Measured on the stage (2026-12-11): fitted by its widest side, a turning Thorn swept past the stage's foot. */
  it('fits what it sweeps as it turns (its footprint’s diagonal) and its height inside the stage, filling one of them', () => {
    for (const type of ['COMMAND_CENTER', 'BUILDER_DOCK', 'ARC_PYLON', 'THORN', 'ENERGY_WALL', 'PLASMA_MINE', 'CRYSTAL_EXTRACTOR']) {
      const m = modelOf(type)!;
      const { scale } = figureFrame(m);
      const sweep = 2 * Math.hypot(m.half, m.deep) * scale;
      const height = m.top * scale;
      expect(sweep, type).toBeLessThanOrEqual(FIGURE_BOX.sweep + 1e-9);
      expect(height, type).toBeLessThanOrEqual(FIGURE_BOX.height + 1e-9);
      expect(Math.max(sweep / FIGURE_BOX.sweep, height / FIGURE_BOX.height), type).toBeCloseTo(1, 9);
    }
  });

  it('stands on the plinth: an unsunk model’s foot is at one height for every type', () => {
    const feet = ['COMMAND_CENTER', 'BUILDER_DOCK', 'THORN'].map((type) => figureFrame(modelOf(type)!).lift);
    expect(new Set(feet).size).toBe(1);
  });

  it('a sunk model (the asteroid) rises by how deep it sits', () => {
    const rock = modelOf('ASTEROID')!;
    expect(figureFrame(rock).lift).toBeGreaterThan(figureFrame({ ...rock, below: 0 }).lift);
  });
});
