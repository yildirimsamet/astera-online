import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BASE_INTERCEPTOR, INTERCEPT_RAMP_LEVELS, rampCharges } from '@astera/rules/base2d';
import { keys } from '../api/keys.js';
import { useBuildInterceptor, usePlanet } from '../api/queries.js';
import type { PlanetView } from '../api/schemas.js';
import { CostLine, GameHold, Glyph } from '../game-ui/index.js';
import { describeError } from '../i18n/errors.js';
import { interceptorsOf } from '../lib/strategic.js';
import { countdown } from '../lib/time.js';
import { ArmCard, ArmStatus, ArmStock } from '../ui/ArmCard.js';
import { ATMOSPHERE } from '../ui/atmosphere.js';
import { useToast } from '../ui/Toast.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';

/** THE INTERCEPTION RAMP'S SHEET (owner 2026-12-03, G7c): how many charges stand, what one does, and a hold that loads one. */
export function RampSheet({ level, planet, held, now, pending, onBuild, onClose }: {
  level: number;
  planet: PlanetView;
  held: { alloy: number; crystal: number; deuterium: number };
  now: number;
  pending: boolean;
  onBuild: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const charges = interceptorsOf(planet);
  const total = rampCharges(level);
  const count = (status: string) => charges.filter((c) => c.status === status).length;
  const { cost, seconds } = BASE_INTERCEPTOR;
  const short = held.alloy < cost.alloy || held.crystal < cost.crystal || held.deuterium < cost.deuterium;
  const lead = charges.filter((c) => c.status === 'BUILDING' && c.readyAt)
    .sort((a, b) => (a.readyAt?.getTime() ?? 0) - (b.readyAt?.getTime() ?? 0))[0];
  const left = lead?.readyAt ? Math.max(0, lead.readyAt.getTime() - now) : 0;
  return (
    <Sheet kit={{ tone: 'self', art: itemArt('INTERCEPT_RAMP', level) }} title={t('base2.items.INTERCEPT_RAMP')} detents={['fit']} placement="page" onClose={onClose}>
      <ArmCard glyph="shield" locked={false} working={lead !== undefined} art={ATMOSPHERE.interceptor} name={t('base2.ramp.charge')}
        stock={<ArmStock ready={count('READY')} loading={count('BUILDING')} paused={count('PAUSED')} total={total} />}
        marks={{ 'data-ramp': level }}>
        {lead && <ArmStatus tone="self" text={t('planet.interceptor.building', { duration: countdown(left) })}
          progress={{ share: 100 * (1 - left / (seconds * 1000)), mark: 'data-charge-progress' }} />}
        <p className="gk-sub">{t('base2.ramp.effect')}</p>
        {charges.length < total
          ? <>
            <CostLine cost={cost} held={held} time={<span className="gk-cost__time"><Glyph id="clock" />{countdown(seconds * 1000)}</span>} />
            <div data-act=""><GameHold label={t('base2.ramp.load')} weight="spends" glyph="shield" commitSound="ignite"
              disabledReason={pending ? t('base2.ramp.loading') : short ? t('errors.INSUFFICIENT_RESOURCES') : null}
              onCommit={onBuild} /></div>
          </>
          : level < INTERCEPT_RAMP_LEVELS.length && <p className="gk-sub">{t('base2.ramp.more', { level: level + 1, count: rampCharges(level + 1) })}</p>}
      </ArmCard>
    </Sheet>
  );
}

/** The sheet over the world its base stands on: the charges are the world's, the price is the base's stores'. */
export function RampHost({ level, held, now, onClose }: {
  level: number; held: { alloy: number; crystal: number; deuterium: number }; now: number; onClose: () => void;
}) {
  const { t } = useTranslation();
  const say = useToast();
  const client = useQueryClient();
  const { data: planet, refetch } = usePlanet();
  const load = useBuildInterceptor();
  const next = planet ? Math.min(...interceptorsOf(planet).flatMap((c) => (c.status === 'BUILDING' && c.readyAt ? [c.readyAt.getTime()] : []))) : Infinity;
  const due = Number.isFinite(next) && next + 1500 <= now;
  // A charge done since the world was read: read it again.
  useEffect(() => { if (due) void refetch(); }, [due, refetch]);
  if (!planet) return null;
  return (
    <RampSheet level={level} planet={planet} held={held} now={now} pending={load.isPending} onClose={onClose}
      onBuild={() => {
        load.mutate(undefined, {
          onSuccess: () => { say(t('base2.ramp.loading')); void client.invalidateQueries({ queryKey: keys.v2Base }); },
          onError: (error) => { say(describeError(error), 'error'); },
        });
      }} />
  );
}
