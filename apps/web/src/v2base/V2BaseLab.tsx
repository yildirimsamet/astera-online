import { useMemo, useState } from 'react';
import { SHIP_TYPES, cargoHold, layoutOf, starterBase, type LootTable } from '@astera/rules/base2d';
import { sampleKm5Base, sampleKm5Garrisons, sampleShips } from '@astera/rules/siege2d';
import { BaseScene } from './BaseScene.js';
import { itemAt, nearestTile, sceneItems } from './baseView.js';
import { beginBattle, scoutSession, type LiveRaid } from './liveRaid.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import './v2base.css';

/**
 * `?v2base=1` (DEV): the 3D base scene on the starter base or a sample KM 5 base (step 4.2);
 * `&practice=1`: the practice raid on the pirate outpost, `&practice=km5` a whole fleet on the sample base: a siege
 * without a raid's waits.
 */
export function V2BaseLab() {
  const practice = new URLSearchParams(window.location.search).get('practice');
  if (practice === '1') return <PracticeRaidScreen onDone={() => undefined} />;
  if (practice === 'km5') return <PracticeRaidScreen session={km5Raid} onDone={() => undefined} />;
  return <SceneLab />;
}

/** The sample KM 5 base with its held ships, against a fleet of every kind. */
function km5Raid(): LiveRaid {
  const fleet = SHIP_TYPES.flatMap((ship) => sampleShips(ship, 1, ship === 'SWARM' ? 12 : 4));
  const layout = sampleKm5Base();
  const s = scoutSession({ raidId: 'lab', layout, fleet });
  // A loot table by hand, so the icons into the rocket can be seen.
  const perBuilding: LootTable['perBuilding'] = {};
  for (const item of layout) {
    if (item.type.startsWith('ALLOY_')) perBuilding[item.id] = { ALLOY: 30000 };
    else if (item.type.startsWith('CRYSTAL_')) perBuilding[item.id] = { CRYSTAL: 30000 };
    else if (item.type.startsWith('DEUTERIUM_')) perBuilding[item.id] = { DEUTERIUM: 400 };
  }
  const sum = (r: 'ALLOY' | 'CRYSTAL' | 'DEUTERIUM'): number => Object.values(perBuilding).reduce((n, a) => n + (a[r] ?? 0), 0);
  const total = { ALLOY: sum('ALLOY'), CRYSTAL: sum('CRYSTAL'), DEUTERIUM: sum('DEUTERIUM') };
  beginBattle(s, { seed: 7, layout, garrisons: sampleKm5Garrisons(), loot: { perBuilding, total, cap: total }, hold: cargoHold(5) });
  return s;
}

function SceneLab() {
  const [sample, setSample] = useState<'starter' | 'km5'>(new URLSearchParams(window.location.search).get('base') === 'km5' ? 'km5' : 'starter');
  const items = useMemo(() => sceneItems(sample === 'km5' ? sampleKm5Base() : layoutOf(starterBase(0))), [sample]);
  const [picked, setPicked] = useState<string>('');
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <BaseScene items={items} hands={{ tap: (at) => {
        const { tx, ty } = nearestTile(at.wx, at.wz);
        const item = itemAt(items, tx, ty);
        setPicked(`${String(tx)},${String(ty)} ${item ? `${item.type} Lv${String(item.level)}` : '—'}`);
      } }} />
      <div data-testid="v2base-pick" style={{ position: 'fixed', left: 8, top: 8, color: '#cfe', font: '12px sans-serif' }}>
        <button type="button" onClick={() => { setSample(sample === 'km5' ? 'starter' : 'km5'); }}>{sample}</button> {picked}
      </div>
    </div>
  );
}
