import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { treeView } from '../src/v2base/treeModel.js';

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
  render(<ArmySheet view={armyView(doc, T0)} tree={treeView(doc, T0)} onOpenTree={() => undefined} now={T0} tab={tab} held={{ alloy: 0, crystal: 0, deuterium: 0, gem: 0 }} onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />);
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
    const tile = screen.getByRole('button', { name: /^Assassin/ });
    expect(within(tile).getAllByText(/Lab \d/)).toHaveLength(1);
    expect(tile.textContent).not.toContain('too low');
  });

  /**
   * Owner 2026-12-09 S2: "Gemi üretince layout shift oluyor. Buraya kuyruğun geldiği alana dashed borderlı bir kuyruk
   * alanı ekleyelim. Gemi yokken de boş olarak kalmaya devam etsin." The queue row stands there empty too, so the first
   * order fills it instead of pushing the ships down; the capsules' queue the same.
   */
  it('keeps the queue row standing with nothing in it, marked empty', () => {
    open('SHIPYARD');
    const row = screen.getByRole('list', { name: 'Training queue' });
    expect(row).toHaveAttribute('data-empty', 'true');
    expect(within(row).queryAllByRole('listitem')).toHaveLength(0);
    cleanup();
    const doc = base();
    open('CAPSULES', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'cl', type: 'CAPSULE_LAB', level: 1 }] } });
    expect(screen.getByRole('list', { name: 'Production queue' })).toHaveAttribute('data-empty', 'true');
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

  /** Owner 2026-12-05 (U5): CoC's row of cards; a cancel asks first and says that half of the price comes back. */
  describe('the training queue', () => {
    function queued() {
      const doc = base();
      const training = [
        { ship: 'SWARM' as const, paid: 200, seconds: 20, readyAt: T0 + 20_000 },
        { ship: 'SWARM' as const, paid: 200, seconds: 20, readyAt: T0 + 40_000 },
        { ship: 'SNIPER' as const, paid: 180, seconds: 15, readyAt: T0 + 55_000 },
      ];
      return open('SHIPYARD', { ...doc, training });
    }
    const row = () => screen.getByRole('list', { name: 'Training queue' });

    it('groups consecutive orders of the same ship into one card with its count', () => {
      queued();
      const cards = within(row()).getAllByRole('listitem');
      expect(cards).toHaveLength(2);
      expect(within(cards[0] ?? row()).getByText('×2')).toBeInTheDocument();
      expect(within(cards[1] ?? row()).queryByText(/×/)).toBeNull();
    });

    it('only the first card shows a countdown; the others wait under an hourglass with no time', () => {
      queued();
      const cards = within(row()).getAllByRole('listitem');
      expect(within(cards[0] ?? row()).getByText('20s')).toBeInTheDocument();
      expect(within(cards[1] ?? row()).getByText('Queued')).toBeInTheDocument();
      expect(cards[1]?.textContent).not.toMatch(/\d+s/);
    });

    it('the cancel key asks first, names the half refund, and sends CANCEL_TRAIN for the last order of the card only on confirm', () => {
      const onCommand = queued();
      fireEvent.click(screen.getByRole('button', { name: 'Take Swarm out of the queue' }));
      expect(onCommand).not.toHaveBeenCalled();
      const dialog = screen.getByRole('dialog', { name: 'Cancel training' });
      expect(dialog.textContent).toMatch(/200 crystal/i);
      expect(dialog.textContent).toMatch(/100 crystal/i);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel it' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'CANCEL_TRAIN', index: 1 });
      expect(screen.queryByRole('dialog', { name: 'Cancel training' })).toBeNull();
    });

    it('backing out of the question cancels nothing', () => {
      const onCommand = queued();
      fireEvent.click(screen.getByRole('button', { name: 'Take Sniper out of the queue' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Cancel training' })).getByRole('button', { name: 'Keep it' }));
      expect(onCommand).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog', { name: 'Cancel training' })).toBeNull();
    });

    it('a capsule in the making is cancelled the same way, with CANCEL_CAPSULE', () => {
      const doc = base();
      const onCommand = open('CAPSULES', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'cl', type: 'CAPSULE_LAB', level: 1 }] },
        capsuleQueue: [{ capsule: 'RAGE', paid: 1000, seconds: 60, readyAt: T0 + 60_000 }] });
      fireEvent.click(screen.getByRole('button', { name: /out of the queue/ }));
      const dialog = screen.getByRole('dialog', { name: 'Cancel production' });
      expect(dialog.textContent).toContain('500');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel it' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'CANCEL_CAPSULE', index: 0 });
    });
  });
});

