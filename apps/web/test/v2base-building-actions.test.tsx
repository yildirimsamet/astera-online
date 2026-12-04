import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { BuildingActions } from '../src/v2base/BuildingActions.js';
import { cardOf } from '../src/v2base/cardModel.js';
import { InfoSheet } from '../src/v2base/InfoSheet.js';

afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const HELD = { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 100 };

function walled(gates: readonly string[] = []): BaseDoc {
  const d = settleDoc(starterBase(T0), T0);
  return {
    ...d,
    econ: {
      ...d.econ,
      buildings: [
        ...d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 3 } : b)),
        { id: 'w1', type: 'ENERGY_WALL', level: 1 },
        { id: 'w2', type: 'ENERGY_WALL', level: 1 },
      ],
    },
    placed: { ...d.placed, w1: { x: 4, y: 4 }, w2: { x: 5, y: 4 } },
    gates,
  };
}

describe('BuildingActions gate tile (G1)', () => {
  it('shows gateOn unlit for a normal wall and gateOff lit for a gate, with used/limit count', () => {
    const onAction = vi.fn();
    const offCard = cardOf(walled(['w2']), 'w1', T0)!;
    const { rerender } = render(
      <BuildingActions card={offCard} now={T0} held={HELD} gems={0} row={false} onAction={onAction} />,
    );
    const btnOff = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.gateOn')) });
    expect(btnOff.getAttribute('aria-pressed')).toBe('false');
    expect(document.body.textContent).toContain('1/4');
    fireEvent.click(btnOff);
    expect(onAction).toHaveBeenCalledWith('gate');

    const onCard = cardOf(walled(['w1', 'w2']), 'w1', T0)!;
    rerender(<BuildingActions card={onCard} now={T0} held={HELD} gems={0} row={false} onAction={onAction} />);
    const btnOn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.gateOff')) });
    expect(btnOn.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain('2/4');
    // The n/limit badge uses the same cost-box styling class as the Upgrade price box (U2).
    const gateCost = btnOn.querySelector('.gk-act__cost > .gk-cost');
    const upgradeBtn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade')) });
    const upgradeCost = upgradeBtn.querySelector('.gk-act__cost > .gk-cost');
    expect(gateCost).not.toBeNull();
    expect(upgradeCost).not.toBeNull();
  });

  it('uses short one-line gateOff labels across all locales, "Sur yap" in tr (U2)', () => {
    expect(trBase2.card.gateOff).toBe('Sur yap');
    for (const locale of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      expect(locale.card.gateOff.length).toBeGreaterThan(0);
      expect(locale.card.gateOff.length).toBeLessThanOrEqual(11);
    }
  });

  it('shows the trapped-fleet warning in InfoSheet when passed', () => {
    const warn = i18n.t('base2.info.noWayOut');
    render(<InfoSheet type="FLEET_HANGAR" level={1} warning={warn} onClose={() => undefined} />);
    expect(document.body.textContent).toContain(warn);
  });
});
