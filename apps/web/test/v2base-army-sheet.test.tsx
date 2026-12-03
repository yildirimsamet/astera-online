import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';

/**
 * THE ARMY SHEET (buyer's pass, owner 2026-12-03). A ship the Laboratory cannot raise yet says once which Laboratory it needs.
 */
const T0 = Date.UTC(2026, 11, 3);
afterEach(cleanup);

function base(): BaseDoc {
  const doc = starterBase(T0);
  return settleDoc({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'ry', type: 'REPAIR_YARD', level: 1 }, { id: 'rl', type: 'RESEARCH_LAB', level: 1 }] },
    army: [0, 1, 2].map(() => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })) }, T0);
}
function open(tab: ArmyTab, doc = base()) {
  const onCommand = vi.fn<(cmd: BaseCommand) => void>();
  render(<ArmySheet view={armyView(doc, T0)} now={T0} tab={tab} held={{ alloy: 0, crystal: 0, deuterium: 0, gem: 0 }} onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />);
  return onCommand;
}

describe('v2 army sheet', () => {
  it('without a Repair Yard the wounded and the wrecks wait, and the shelf says what to build (owner 2026-12-04)', () => {
    const doc = base();
    open('REPAIR', { ...doc, wrecks: { SNIPER: 2 }, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((x) => x.type !== 'REPAIR_YARD') } });
    expect(screen.getByText('Build a Repair Yard first')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sniper/ })).toBeNull();
  });

  it('a ship the Laboratory cannot raise yet names the Laboratory it needs, once', () => {
    open('LAB');
    const tile = screen.getByRole('button', { name: /^Repairer/ });
    expect(within(tile).getAllByText(/Lab \d/)).toHaveLength(1);
    expect(tile.textContent).not.toContain('too low');
  });

  /** Owner 2026-12-03: ships shot down defending come back from the Repair Yard at half price, twice as fast. */
  it('the Repair Yard lists the wrecks and rebuilds one at a press, beside the wounded', () => {
    const doc = { ...base(), wrecks: { SNIPER: 2 } };
    const onCommand = open('REPAIR', { ...doc, econ: { ...doc.econ, resources: { ALLOY: 9_000, CRYSTAL: 9_000, DEUTERIUM: 0 },
      buildings: [...doc.econ.buildings, { id: 'fh', type: 'FLEET_HANGAR', level: 3 }] } });
    expect(screen.getByText('No wounded ships')).toBeInTheDocument();
    expect(screen.getByText(/Shot down · 2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sniper/ }));
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'REBUILD', ship: 'SNIPER', count: 1 });
  });
});
