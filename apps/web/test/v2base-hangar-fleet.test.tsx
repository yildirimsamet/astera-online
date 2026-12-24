import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { armyView } from '../src/v2base/armyModel.js';
import { HangarFleet } from '../src/v2base/HangarFleet.js';

/** Owner 2026-12-15: the hangar's ship cards show what each type wears; a worn part tells what it does. */
const T0 = Date.UTC(2026, 11, 15);
afterEach(cleanup);

function doc(): BaseDoc {
  const d = starterBase(T0);
  return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'mw', type: 'MODULE_WORKSHOP', level: 1 }] },
    army: [{ ship: 'SWARM' as const, level: 1, hpLost: 0 }], loadouts: { SWARM: ['REINFORCED_HULL'] } }, T0);
}

describe('v2 hangar fleet: the parts on the cards', () => {
  it('shows the worn part and the slots the next workshop levels open, none beyond them (owner 2026-12-22, D4-1); the part opens its information; an empty slot is not a button here', () => {
    const d = doc();
    render(<HangarFleet army={d.army} view={armyView(d, T0)} />);
    expect(new Set(screen.getAllByLabelText(/Opens at Module Workshop/).map((x) => x.getAttribute('aria-label')))).toEqual(new Set(['Opens at Module Workshop 2', 'Opens at Module Workshop 3']));
    fireEvent.click(screen.getByRole('button', { name: 'Reinforced Hull, level 1' }));
    expect(screen.getByRole('dialog', { name: /Reinforced Hull/ })).toBeInTheDocument();
  });

  it('without a workshop the cards carry no slots', () => {
    const d = doc();
    const { container } = render(<HangarFleet army={d.army} />);
    expect(container.querySelector('.gk-parts')).toBeNull();
  });
});
