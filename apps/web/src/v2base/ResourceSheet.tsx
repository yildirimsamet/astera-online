import { useTranslation } from 'react-i18next';
import { RAID_BOOST_PERCENT, collectorHour, type BaseDoc, type StoredResource } from '@astera/rules/base2d';
import { GameButton, ProgressBar, StatPlaque } from '../game-ui/index.js';
import { full, percent } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { AdButton } from '../ui/AdButton.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { machinesOf, type Machine } from './machines.js';
import { collectableIds, resourceView } from './resourceModel.js';

/** A RESOURCE'S WHOLE STORY (docs/v2-ux-karsilastirma-2026-12-03.md, row 22): what is held, made, waiting, and when the stores are full. */
const NAME = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;
const TONE = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deut' } as const;

export function ResourceSheet({ resource, doc, now, machines, onCollect, onClose }: {
  resource: StoredResource;
  doc: BaseDoc;
  now: number;
  machines: readonly Machine[];
  /** The collectors to empty: every one with a whole unit in it. */
  onCollect: (ids: readonly string[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // The collector boost ad (owner 2026-12-19): an hour of every collector's output, offered while the stores have room for some of it.
  const boost = collectorHour(doc, now).gained;
  const v = resourceView(doc, machines, resource);
  const art = RESOURCE_ART[NAME[resource]];
  // The bubble over a collector waits for a tenth of its room; asked for here, whatever waits comes in (G-07).
  const waiting = collectableIds(machinesOf(doc, now, 0), resource);
  const ready = waiting.length > 0;
  const storageFull = v.held >= v.cap;
  // T-13 (review 2026-12-11, UI-12): when collectors hold ore but stores are full, name the real blocker.
  const disabledReason = ready ? null : storageFull && v.waiting > 0 ? t('base2.site.storageFull') : t('base2.resource.nothing');
  return (
    <Sheet kit={{ tone: 'self', art }} title={t(`vocabulary.resource.${NAME[resource]}`)} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <ProgressBar value={v.held} max={Math.max(1, v.cap)} tone={TONE[resource]} text={`${full(v.held)} / ${full(v.cap)}`}
          label={t('meter.reading', { resource: t(`vocabulary.resource.${NAME[resource]}`), value: full(v.held), cap: full(v.cap) })} />
        <div className="grid grid-cols-2 gap-2">
          <StatPlaque art={art} label={t('base2.info.stats.perHour')} value={`+${full(v.perHour)}`}
            {...(doc.econ.boostUntil > now && v.perHour > 0 ? { tone: 'good' as const, sub: t('base2.boost.included', { boost: `+${percent(RAID_BOOST_PERCENT / 100)}` }) } : {})} />
          <StatPlaque glyph="clock" label={t('base2.resource.fullIn')} value={v.fullInMs === null ? '—' : countdown(v.fullInMs)}
            {...(v.held >= v.cap ? { tone: 'hostile' as const, sub: t('base2.site.storageFull') } : {})} />
          <StatPlaque glyph="crate" label={t('base2.resource.waiting')} value={full(v.waiting)} />
          <StatPlaque glyph="mine" label={t('base2.resource.collectors')} value={String(v.collectors)}
            {...(v.stopped > 0 ? { tone: 'hostile' as const, sub: t('base2.resource.stopped', { count: v.stopped }) } : {})} />
        </div>
        <GameButton tone="action" wide heavy glyph="crate" onPress={() => { onCollect(waiting); }} disabledReason={disabledReason}>{t('base2.resource.collectAll')}</GameButton>
        {(boost.ALLOY > 0 || boost.CRYSTAL > 0 || boost.DEUTERIUM > 0) && <AdButton placement="v2.collector_boost" reward={t('ads.collectorShort')} wide />}
      </div>
    </Sheet>
  );
}
