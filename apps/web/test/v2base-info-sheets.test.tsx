import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseCommand } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';

// The stage's live 3D hull needs WebGL; the sheet's words are what these read.
vi.mock('../src/v2base/ShipFigure.js', () => ({ ShipFigure: () => null }));
import { armyView } from '../src/v2base/armyModel.js';
import { cardOf } from '../src/v2base/cardModel.js';
import { InfoSheet } from '../src/v2base/InfoSheet.js';
import { UpgradeSheet } from '../src/v2base/UpgradeSheet.js';
import { treeView } from '../src/v2base/treeModel.js';

/**
 * THE INFO SHEETS IN THE PAINTED LOOK (owner 2026-12-04, D1 approved): the unit big on its stage, the growing figures as
 * coloured bars with the next level's gain, the fixed ones as fact cards; the Lab is a wall of pictures and a tile opens
 * the ship's sheet with its research on one press.
 */
afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const HELD = { alloy: 9e6, crystal: 9e6, deuterium: 9e4, gem: 0 };
const labDoc = () => {
  const d = starterBase(T0);
  return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'rl', type: 'RESEARCH_LAB' as const, level: 1 }] } }, T0);
};

describe('the Lab as a wall of pictures', () => {
  it('a ship tile opens its sheet with the gain on the bar, and the research is one press', () => {
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    render(<ArmySheet view={armyView(labDoc(), T0)} tree={treeView(labDoc(), T0)} onOpenTree={() => undefined} now={T0} tab="LAB" held={HELD} onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />);
    expect(document.querySelectorAll('.gk-shipcard').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.ships.SWARM')}`) }));
    const gain = shipProfile('SWARM', 2).hp - shipProfile('SWARM', 1).hp;
    expect(document.querySelector('.gk-unitstage')).not.toBeNull();
    expect(screen.getByText(`+${String(gain)}`)).toBeInTheDocument();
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

  it('upgrade: the next level on the stage and the gains on the bars', () => {
    const doc = settleDoc(starterBase(T0), T0);
    const id = doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY')!.id;
    const card = cardOf(doc, id, T0)!;
    render(<UpgradeSheet type="ALLOY_REFINERY" card={card} held={{ ALLOY: 9e6, CRYSTAL: 9e6, DEUTERIUM: 9e4 }} gems={0} onConfirm={() => undefined} onClose={() => undefined} />);
    expect(document.querySelector('.gk-unitstage')).not.toBeNull();
    const bars = document.querySelectorAll('.gk-statbar');
    expect(bars.length).toBeGreaterThan(0);
    expect([...bars].every((b) => b.querySelector('.gk-statbar__plus') !== null)).toBe(true);
  });
});
