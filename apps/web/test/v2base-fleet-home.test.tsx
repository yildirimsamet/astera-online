import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { armyView } from '../src/v2base/armyModel.js';
import { FleetHome, homeShips } from '../src/v2base/FleetHome.js';

afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 9);

/**
 * Owner 2026-12-09 S3: "Bottom menü fleet tab'ın tasarımı içler acısı. Komple yenilenmeli." (chose "İki sekme"): At home
 * shows the hangar's room, the ships at home as the Army's cards (picture, count, level in stars, name), and the hurt
 * ones one press from the Repair Yard.
 */
function doc(hurt = 0): BaseDoc {
  const d = starterBase(T0);
  const army = [
    ...Array.from({ length: 3 }, () => ({ ship: 'SWARM' as const, level: 2, hpLost: 0 })),
    { ship: 'SWARM' as const, level: 1, hpLost: 0 },
    { ship: 'SHIELD' as const, level: 1, hpLost: 0 },
    ...Array.from({ length: hurt }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 10 })),
  ];
  return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'fh', type: 'FLEET_HANGAR', level: 2 }] }, army }, T0);
}

describe('the fleet at home, on a base', () => {
  it('counts the ships by kind and level: the most first, then in the Army\'s order, the higher level first', () => {
    expect(homeShips(doc(1).army)).toEqual([
      { ship: 'SWARM', level: 2, count: 3 },
      { ship: 'SWARM', level: 1, count: 1 },
      { ship: 'SNIPER', level: 1, count: 1 },
      { ship: 'SHIELD', level: 1, count: 1 },
    ]);
  });

  it('shows the hangar room as the Army counts it, a card for each kind, and no hurt line when none is hurt', () => {
    const d = doc();
    render(<FleetHome doc={d} now={T0} onArmy={() => undefined} />);
    const room = armyView(d, T0).room;
    expect(screen.getByText(`${String(room.used)} / ${String(room.cap)}`)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: new RegExp(i18n.t('base2.ships.SWARM')) })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.army.tabs.REPAIR')) })).toBeNull();
  });

  it('takes a hurt fleet to the Repair Yard in one press, and a ship card to the Shipyard', () => {
    const onArmy = vi.fn();
    render(<FleetHome doc={doc(2)} now={T0} onArmy={onArmy} />);
    expect(screen.getByText(i18n.t('repairStation.damagedShips', { count: 2 }))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('base2.army.tabs.REPAIR')) }));
    expect(onArmy).toHaveBeenLastCalledWith('REPAIR');
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(i18n.t('base2.ships.SHIELD')) })[0]!);
    expect(onArmy).toHaveBeenLastCalledWith('SHIPYARD');
  });

  it('says so when no ship is home', () => {
    const d = { ...doc(), army: [] };
    render(<FleetHome doc={d} now={T0} onArmy={() => undefined} />);
    expect(screen.getByText(i18n.t('fleetPage.noShips'))).toBeInTheDocument();
  });
});
