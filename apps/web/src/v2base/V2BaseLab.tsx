import { useMemo, useState } from 'react';
import { layoutOf, starterBase } from '@astera/rules/base2d';
import { sampleKm5Base } from '@astera/rules/siege2d';
import { BaseScene } from './BaseScene.js';
import { itemAt, nearestTile, sceneItems } from './baseView.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import './v2base.css';

/**
 * `?v2base=1` (DEV): the 3D base scene on the starter base or a sample KM 5 base (step 4.2);
 * `&practice=1`: the practice raid on the pirate outpost, to see a siege without a raid's waits.
 */
export function V2BaseLab() {
  if (new URLSearchParams(window.location.search).get('practice') === '1') return <PracticeRaidScreen onRefused={() => undefined} onDone={() => undefined} />;
  return <SceneLab />;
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
