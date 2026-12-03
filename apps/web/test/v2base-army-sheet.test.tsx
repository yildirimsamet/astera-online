import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';

/**
 * THE ARMY SHEET (buyer's pass, owner 2026-12-03). The garrison is picked like a fleet: the kit's unit cards, each
 * change one order; a ship the Laboratory cannot raise yet says once which Laboratory it needs.
 */
const T0 = Date.UTC(2026, 11, 3);
afterEach(cleanup);

function base(): BaseDoc {
  const doc = starterBase(T0);
  return settleDoc({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'gb', type: 'GARRISON_BAY', level: 4 }, { id: 'rl', type: 'RESEARCH_LAB', level: 1 }] },
    army: [0, 1, 2].map(() => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })) }, T0);
}
function open(tab: ArmyTab, doc = base()) {
  const onCommand = vi.fn<(cmd: BaseCommand) => void>();
  render(<ArmySheet view={armyView(doc, T0)} now={T0} tab={tab} held={{ alloy: 0, crystal: 0, deuterium: 0, gem: 0 }} onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />);
  return onCommand;
}

describe('v2 army sheet', () => {
  it('moves ships into the garrison with the fleet picker, each change its own order', () => {
    const onCommand = open('GARRISON');
    fireEvent.click(screen.getByRole('button', { name: /more Swarm/i }), { detail: 0 });
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'GARRISON', ship: 'SWARM', count: 1, to: 'GARRISON' });
    const field = document.querySelector('input.gk-unit__count');
    if (!(field instanceof HTMLInputElement)) throw new Error('no count field');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '3' } });
    fireEvent.blur(field);
    // One of the three is already on its way.
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'GARRISON', ship: 'SWARM', count: 2, to: 'GARRISON' });
  });

  it('a ship the Laboratory cannot raise yet names the Laboratory it needs, once', () => {
    open('LAB');
    const tile = screen.getByRole('button', { name: /^Repairer/ });
    expect(within(tile).getAllByText(/Lab \d/)).toHaveLength(1);
    expect(tile.textContent).not.toContain('too low');
  });

  /** Owner 2026-12-03: ships shot down defending come back from the dock at half price, twice as fast. */
  it('the repair dock lists the wrecks and rebuilds one at a press, beside the wounded', () => {
    const doc = { ...base(), wrecks: { SNIPER: 2 } };
    const onCommand = open('REPAIR', { ...doc, econ: { ...doc.econ, resources: { ALLOY: 9_000, CRYSTAL: 9_000, DEUTERIUM: 0 },
      buildings: [...doc.econ.buildings, { id: 'fh', type: 'FLEET_HANGAR', level: 3 }] } });
    expect(screen.getByText('No wounded ships')).toBeInTheDocument();
    expect(screen.getByText(/Shot down · 2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sniper/ }));
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'REBUILD', ship: 'SNIPER', count: 1 });
  });
});
