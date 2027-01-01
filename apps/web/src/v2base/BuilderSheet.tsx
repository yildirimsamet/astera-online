import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseCommand, BaseDoc } from '@astera/rules/base2d';
import { Banner, CostLine, GameButton, SectionTag, SiteRow } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { SpeedupAd } from '../ui/AdButton.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { jobsOf, suggestionsOf } from './buildersModel.js';
import { costOf } from './cost.js';
import { timeLeft } from './hudModel.js';
import { itemKey } from './names.js';
import { useRunDown } from './useRunDown.js';

/**
 * THE BUILDERS (docs/v2-ux-karsilastirma-2026-12-03.md, rows 6 and 8): what each drone is working on and
 * when it is done, then what could be raised next. A press on a line goes to that building.
 */
const MOST = 12;

export function BuilderSheet({ doc, now, idle, held, gems, onCommand, onGo, onClose }: {
  doc: BaseDoc;
  now: number;
  idle: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  gems: number;
  onCommand: (cmd: BaseCommand) => void;
  onGo: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const jobs = jobsOf(doc, now);
  const next = suggestionsOf(doc, now).slice(0, MOST);
  const name = (type: string) => t(`base2.items.${itemKey(type)}`);
  return (
    <Sheet kit={{ tone: 'self', meta: t('base2.builders', { idle, total: idle + jobs.length }) }} title={t('base2.builder.title')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <SectionTag>{t('base2.builder.working')}</SectionTag>
        <div className="grid gap-1.5">
          {jobs.length === 0 && <Banner tone="info" glyph="repair" title={t('base2.builder.allIdle')} />}
          {jobs.map((j) => (
            <JobRow key={j.id} id={j.id} endsAt={j.endsAt} totalMs={j.totalMs} now={now} art={itemArt(j.type)} title={name(j.type)}
              sub={j.toLevel > 1 ? t('base2.builder.to', { from: j.toLevel - 1, to: j.toLevel }) : t(j.toLevel === 1 ? 'base2.builder.first' : 'base2.card.clearing')}
              action={j.toLevel > 0 ? (
                <span className="gk-srow__acts">
                <SpeedupAd target={{ targetKind: 'building', buildingId: j.id }} endsAt={j.endsAt} now={now} />
                <GameButton tone="self" size="sm" heavy onPress={() => { onCommand({ kind: 'FINISH', id: j.id }); }} cost={<CostLine cost={costOf('GEMS', j.finishGems)} held={held} />}
                  disabledReason={gems < j.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null} spoken={`${t('base2.card.finish')}: ${name(j.type)}`}>{t('base2.builder.finish')}</GameButton>
                </span>
              ) : undefined}
              onPress={() => { onGo(j.id); }} />
          ))}
        </div>
        {next.length > 0 && (
          <>
            <SectionTag>{t('base2.builder.next')}</SectionTag>
            <div className="grid gap-1.5">
              {next.map((s) => (
                <SiteRow key={`${s.type}:${String(s.level)}`} art={itemArt(s.type)} title={name(s.type)} count={s.count} dim={!s.ready || idle === 0}
                  sub={t('base2.builder.to', { from: s.level, to: s.level + 1 })}
                  price={<CostLine cost={costOf(s.resource, s.cost)} held={held} time={<span className="gk-num">{countdown(s.seconds * 1000)}</span>} />}
                  onPress={() => { onGo(s.id); }} />
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** A drone's job, its clock running down when help or a film takes time off it. */
function JobRow({ id, endsAt, totalMs, now, ...row }: Omit<ComponentProps<typeof SiteRow>, 'progress' | 'time'> & { id: string; endsAt: number; totalMs: number; now: number }) {
  const left = (useRunDown(id, endsAt) ?? endsAt) - now;
  return <SiteRow {...row} progress={totalMs > 0 ? 1 - left / totalMs : 0} time={countdown(timeLeft(left))} />;
}
