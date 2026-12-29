import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, storageCapacity } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { machinesOf } from '../src/v2base/machines.js';
import { ResourceSheet } from '../src/v2base/ResourceSheet.js';
import { TreeScreen } from '../src/v2base/TreeScreen.js';
import { withStarterCollectors } from './starterCollectors';

const T0 = Date.UTC(2026, 11, 3);

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en');
});

describe('v2 base localization and storage-full feedback (T-12, T-13)', () => {
  // T-12 (review 2026-12-11, UI-14): no hardcoded English "h"/"d" or "Lab" in Turkish ArmySheet and TreeScreen.
  it('formats ship research times in Turkish without hardcoded "h" suffix in ArmySheet', async () => {
    await i18n.changeLanguage('tr');
    const start = withStarterCollectors(starterBase(T0));
    const doc = settleDoc({
      ...start,
      econ: {
        ...start.econ,
        buildings: [
          ...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b)),
          { id: 'lab', type: 'RESEARCH_LAB', level: 2 },
          { id: 'sy', type: 'SHIPYARD', level: 2 },
          { id: 'fh', type: 'FLEET_HANGAR', level: 2 },
        ],
      },
    }, T0);
    const { container } = render(
      <ArmySheet
        view={armyView(doc, T0)}

        now={T0}
        tab="LAB"
        held={{ alloy: 50_000, crystal: 50_000, deuterium: 500, gem: 100 }}
        onTab={vi.fn()}
        onOpenTree={vi.fn()} onBuild={() => undefined}
        onCommand={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const text = container.textContent;
    expect(text).not.toMatch(/\d+:\d{2}h/);
    expect(text).not.toMatch(/\d+\s+sa\s+00\s+dk/);
    expect(text).toMatch(/\d+\s*(sa|dk)/);
  });

  it('localizes Lab level and research durations in Turkish TreeScreen node table', async () => {
    await i18n.changeLanguage('tr');
    const start = withStarterCollectors(starterBase(T0));
    const doc = settleDoc({
      ...start,
      econ: {
        ...start.econ,
        buildings: [
          ...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b)),
          { id: 'lab', type: 'RESEARCH_LAB', level: 2 },
        ],
      },
    }, T0);
    const { container } = render(
      <TreeScreen
        doc={doc}
        now={T0}
        held={{ alloy: 50_000, crystal: 50_000, deuterium: 500, gem: 100 }}
        onCommand={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const nodeBtn = container.querySelector<HTMLButtonElement>('[data-node="ORE_YIELD"]')!;
    fireEvent.click(nodeBtn);
    const labs = [...document.querySelectorAll('.v2-tree-card__lab')].map((el) => el.textContent);
    const times = [...document.querySelectorAll('.v2-tree-card__time')].map((el) => el.textContent);
    expect(labs.length).toBeGreaterThan(0);
    expect(labs.every((l) => l.includes('Laboratuvar') && !/^Lab\s/.test(l))).toBe(true);
    expect(times.length).toBeGreaterThan(0);
    expect(times.every((t) => !/\d+[hd]$/.test(t))).toBe(true);
  });

  // T-13 (review 2026-12-11, UI-12): when storage is full and collectors have waiting ore, say storage full — not "nothing to collect".
  it('explains that storage is full when collectors have waiting resources but stores are at capacity', () => {
    const start = withStarterCollectors(starterBase(T0));
    const cap = storageCapacity(start.econ).ALLOY;
    const fullDoc = settleDoc({
      ...start,
      econ: {
        ...start.econ,
        resources: { ...start.econ.resources, ALLOY: cap },
      },
    }, T0 + 3_600_000);
    const machines = machinesOf(fullDoc, T0 + 3_600_000);
    render(<ResourceSheet resource="ALLOY" doc={fullDoc} now={T0 + 3_600_000} machines={machines} onCollect={vi.fn()} onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /Storage full/i });
    expect(btn).toBeDisabled();
    expect(btn).not.toHaveTextContent(/Nothing to collect/i);
  });

  it('the hourly rate says it holds the raid boost, only while the boost lasts (owner 2026-12-29)', () => {
    const start = settleDoc(withStarterCollectors(starterBase(T0)), T0);
    const doc = { ...start, econ: { ...start.econ, boostUntil: T0 + 3_600_000 } };
    const note = i18n.t('base2.boost.included', { boost: '+10%' });
    const sheet = (now: number) => <ResourceSheet resource="ALLOY" doc={doc} now={now} machines={machinesOf(doc, T0)} onCollect={vi.fn()} onClose={vi.fn()} />;
    const { rerender } = render(sheet(T0));
    expect(screen.getByText(note)).toBeInTheDocument();
    rerender(sheet(T0 + 3_600_000));
    expect(screen.queryByText(note)).toBeNull();
    // Every refinery being upgraded: nothing is made, so there is no boost in it to speak of.
    const idle = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'ALLOY_REFINERY' ? { ...b, upgradeEndsAt: T0 + 3_600_000 } : b)) } };
    rerender(<ResourceSheet resource="ALLOY" doc={idle} now={T0} machines={machinesOf(idle, T0)} onCollect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByText(note)).toBeNull();
  });

  it('still says nothing to collect when storage has room and collectors are empty', () => {
    const start = withStarterCollectors(starterBase(T0));
    const emptyDoc = settleDoc({
      ...start,
      econ: {
        ...start.econ,
        resources: { ...start.econ.resources, ALLOY: 0 },
      },
    }, T0);
    const machines = machinesOf(emptyDoc, T0);
    render(<ResourceSheet resource="ALLOY" doc={emptyDoc} now={T0} machines={machines} onCollect={vi.fn()} onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /Nothing to collect/i });
    expect(btn).toBeDisabled();
  });
});
