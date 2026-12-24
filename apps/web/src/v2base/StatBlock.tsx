import { useTranslation } from 'react-i18next';
import { FactGrid, StatBar } from '../game-ui/index.js';
import type { BarView, StatView } from './statView.js';

/** An info sheet's figures (D1): the growing ones as coloured bars, the fixed ones as fact cards. */
export function StatBlock({ view, bars }: { view: StatView; bars?: readonly BarView[] }) {
  const { t } = useTranslation();
  const shown = bars ?? view.bars;
  return (
    <>
      {shown.length > 0 && (
        <div className="grid gap-1">
          {shown.map((b) => (
            <StatBar key={b.id} hue={b.hue} art={b.art} label={b.label} value={b.value} {...(b.gain === undefined ? {} : { gain: b.gain })}
              now={b.now} {...(b.base === undefined ? {} : { base: b.base })} {...(b.from === undefined ? {} : { from: b.from })} next={b.next} max={b.max} maxed={t('base2.army.maxed')} />
          ))}
        </div>
      )}
      {bars === undefined && view.facts.length > 0 && (
        <FactGrid facts={view.facts.map((f) => ({ label: f.label, value: f.value, ...(f.art === undefined ? {} : { art: f.art }), ...(f.wide === true ? { wide: true } : {}) }))} />
      )}
    </>
  );
}
