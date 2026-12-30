import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CLAN_LEVEL_TOP, CLAN_WEEK, clanNextGift } from '@astera/rules/base2d';
import { challengeWeek } from '@astera/rules/siege2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { ClanWeekHere, ClanWeekView } from '../api/v2Schemas.js';
import { useHaulCount } from '../game-ui/haulCount.js';
import { ClanLevelBadge, GameButton, GemPrize, Glyph, SectionTag, type GlyphId } from '../game-ui/index.js';
import { POD_ART } from '../game-ui/RewardPod.js';
import type { CssVars } from '../game-ui/style.js';
import { describeError } from '../i18n/errors.js';
import { compact, full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { chipTime, useNow } from '../lib/time.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { useToast } from '../ui/Toast.js';
import { Unreachable, Waiting } from '../ui/kit/index.js';
import { RewardGems } from '../v2base/RewardGems.js';
import { ClanLevelUp, giftWords } from './ClanLevelUp.js';
import { clanWeekSeen, rememberClanWeek } from './clanWeekSeen.js';

/*
  VFX brief (a filled step, 2026-12-29):
  - What happens: the clan's bar runs into the end of a quarter, and a steel seal is struck onto that quarter's supply pod.
  - From the library: `pod-closed/open.webp`, and at the blow the sparks `impact-spark-3x3`.
  - Why it tells this event: the crew's work filled a pod, and the seal is what makes it theirs to open.
*/

/** The page is read before the bar moves. */
const RUN_AFTER_MS = 260;
const DEEDS: readonly { kind: keyof typeof CLAN_WEEK.points; glyph: GlyphId }[] = [{ kind: 'RAID', glyph: 'attack' }, { kind: 'MINE', glyph: 'asteroid' }, { kind: 'PROBE', glyph: 'eye' }];

export function useClanWeek(enabled: boolean) {
  const api = useApi();
  return useQuery({ queryKey: keys.v2ClanWeek, queryFn: api.v2ClanWeek, staleTime: 15_000, enabled });
}

interface Step { week: number; step: number }
interface Taking { take: (step: Step) => void; taking: Step | null; gift: ReactNode }
/** A reward taken: asked for once however often the key is pressed. One with gems pours them; the others say what came. */
function useTake(): Taking {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const say = useToast();
  const asked = useRef(false);
  const [gems, setGems] = useState<{ gems: number; line: string } | null>(null);
  const claim = useMutation({
    mutationFn: api.v2TakeClanStep,
    networkMode: 'always',
    onSuccess: ({ granted, week }) => {
      client.setQueryData<ClanWeekView>(keys.v2ClanWeek, week);
      const line = t('rewards.granted', { alloy: compact(granted.alloy), crystal: compact(granted.crystal) });
      if (granted.gems > 0) setGems({ gems: granted.gems, line });
      else { playSound('unseal'); say(line); }
    },
    onError: (error) => {
      // Taken on another phone, or the week is over: the page, read again, says so.
      if (!(error instanceof ApiError && (error.code === 'CLAN_STEP_TAKEN' || error.code === 'CLAN_WEEK_OVER'))) say(describeError(error), 'error');
    },
    onSettled: () => {
      asked.current = false;
      for (const queryKey of [keys.clanBadge, keys.v2ClanWeek, keys.v2Base]) void client.invalidateQueries({ queryKey });
    },
  });
  return {
    take: (step) => {
      if (asked.current) return;
      asked.current = true;
      haptic('commit');
      claim.mutate(step);
    },
    taking: claim.isPending ? claim.variables : null,
    gift: gems && <RewardGems gems={gems.gems} title={t('clan.week.title')} line={gems.line} onDone={() => { setGems(null); }} />,
  };
}

function Pays({ alloy, crystal, gems }: { alloy: number; crystal: number; gems: number }) {
  const { t } = useTranslation();
  return (
    <span className="gk-week__pays gk-num">
      <span><img src={RESOURCE_ART.alloy} alt={t('statusBar.alloyLabel')} draggable={false} />{compact(alloy)}</span>
      <span><img src={RESOURCE_ART.crystal} alt={t('statusBar.crystalLabel')} draggable={false} />{compact(crystal)}</span>
      <GemPrize gems={gems} />
    </span>
  );
}

/**
 * THE CLAN'S WEEK (owner 2026-12-26, v2 growth phase 13), first on the clan's page: how far the crew has come, the four
 * rewards on the way, what fills it, and who did what. The bar runs on from what this phone last showed (UI-07).
 */
export function ClanWeek({ clanId, tag }: { clanId: string; tag: string }) {
  const { t } = useTranslation();
  const now = useNow(30_000);
  const week = useClanWeek(true);
  const taking = useTake();
  if (week.isError && !week.data) return <Unreachable what={t('clan.week.title')} onRetry={() => { void week.refetch(); }} />;
  if (!week.data) return <Waiting>{t('clan.waiting')}</Waiting>;
  const { here, owed } = week.data;
  return (
    <>
      <ClanWeekOwed owed={owed} now={now} taking={taking} />
      {here && (
        <section className="gk-clan__part gk-week" aria-label={t('clan.week.title')}>
          <SectionTag as="h3" aside={t('clan.week.left', { time: chipTime(Math.max(0, here.endsAt - now)) })}>{t('clan.week.title')}</SectionTag>
          <Pool key={`${clanId}:${String(here.week)}`} clanId={clanId} tag={tag} here={here} taking={taking} />
          <Crew crew={here.crew} />
        </section>
      )}
      {taking.gift}
    </>
  );
}

function Pool({ clanId, tag, here, taking }: { clanId: string; tag: string; here: ClanWeekHere; taking: Taking }) {
  const { t } = useTranslation();
  const [seen] = useState(() => clanWeekSeen(clanId));
  const from = seen.week === here.week ? Math.min(seen.points, here.points) : 0;
  const [goal, setGoal] = useState(from);
  const shown = useHaulCount(goal);
  const { points, steps, week } = here;
  useEffect(() => {
    const run = window.setTimeout(() => { setGoal(points); }, RUN_AFTER_MS);
    return () => { window.clearTimeout(run); };
  }, [points]);
  const arrived = shown === points;
  useEffect(() => { if (arrived) rememberClanWeek(clanId, { week, points }); }, [arrived, clanId, week, points]);

  // A step stays full when a deed is taken back, so the bar may stand short of one.
  const struck = steps.filter((step) => step.state !== 'OPEN' && shown >= Math.min(step.need, points)).length;
  const heard = useRef(struck);
  useEffect(() => {
    if (struck > heard.current) {
      playSound('landLight', { rate: 1 + struck * 0.06 });
      haptic('thunk');
    }
    heard.current = struck;
  }, [struck]);

  const [picked, setPicked] = useState<number | null>(null);
  const waiting = steps.findIndex((step) => step.state === 'READY');
  const next = waiting >= 0 ? waiting : steps.findIndex((step) => step.state !== 'TAKEN');
  const at = picked ?? (next < 0 ? steps.length - 1 : next);
  const step = steps[at]!;
  const [raised, setRaised] = useState(false);
  const news = here.raisedAt !== null && here.raisedAt > seen.raisedAt && !raised;
  const gift = clanNextGift(here.level);

  return (
    <div className="gk-plate gk-week__pool">
      <div className="gk-week__level">
        <ClanLevelBadge level={here.level} label="" height={34} />
        <span className="gk-week__words">
          <b>{t('clanWar.level', { level: here.level })}</b>
          <span className="gk-sub">{gift === null ? t('clan.week.top') : t('clan.week.next', { level: gift.level, gift: giftWords(t, gift) })}</span>
        </span>
        <span className="gk-week__sum gk-num" role="img" aria-label={t('clan.week.points', { points: here.points, target: here.target })}>
          <b className="gk-display">{full(shown)}</b><span>/ {full(here.target)}</span>
        </span>
      </div>
      <ol className="gk-week__steps">
        {steps.map(({ need, state }, k) => {
          const start = k === 0 ? 0 : steps[k - 1]!.need, on = k < struck;
          const fill: CssVars = { '--fill': String(on ? 1 : Math.min(1, Math.max(0, (shown - start) / (need - start)))) };
          const said = on ? state : 'OPEN';
          return (
            <li key={k} style={fill} data-state={said} {...(on ? { 'data-full': '' } : {})} {...(need > from ? { 'data-fresh': '' } : {})}>
              <span className="gk-week__bar" aria-hidden="true"><i /></span>
              <button type="button" aria-pressed={k === at} aria-label={`${t('clan.week.step', { n: k + 1 })}, ${t('clan.week.need', { need })}, ${t(`clan.week.states.${said}`)}`}
                onClick={() => { playSound('tap'); haptic('tap'); setPicked(k); }}>
                <img src={said === 'TAKEN' ? POD_ART.open : POD_ART.closed} alt="" draggable={false} />
                {on && <span className="gk-week__seal" aria-hidden="true"><Glyph id={said === 'TAKEN' ? 'check' : 'star'} /></span>}
                <span className="gk-num">{need}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="gk-week__reward">
        <span className="gk-week__words">
          <span className="gk-label">{t('clan.week.step', { n: at + 1 })}</span>
          <Pays {...step} />
        </span>
        {step.state === 'READY' && at < struck
          ? <GameButton tone="action" heavy glyph="crate" pending={taking.taking?.step === at && taking.taking.week === week} onPress={() => { taking.take({ week, step: at }); setPicked(null); }}>{t('rewards.claim')}</GameButton>
          : <span className="gk-week__state">{step.state === 'TAKEN' ? <><Glyph id="check" />{t('rewards.claimed')}</> : t(step.state === 'IDLE' ? 'clan.week.idle' : 'clan.week.opens', { need: step.need })}</span>}
      </div>
      <p className="gk-sub gk-week__why">{here.level < CLAN_LEVEL_TOP ? t('clan.week.raises') : t('clan.week.fills')}</p>
      <ul className="gk-week__deeds">
        {DEEDS.map(({ kind, glyph }) => <li key={kind}><Glyph id={glyph} />{t(`clan.week.deeds.${kind}`)}<b className="gk-num">+{CLAN_WEEK.points[kind]}</b></li>)}
      </ul>
      <p className="gk-sub">{t('clan.week.today', { points: here.today, max: CLAN_WEEK.perDay })}</p>
      {arrived && news && <ClanLevelUp level={here.level} tag={tag} onDone={() => { rememberClanWeek(clanId, { raisedAt: here.raisedAt! }); setRaised(true); }} />}
    </div>
  );
}

/** Who did what, the busiest first. Figures alone: nobody is told they did too little. */
function Crew({ crew }: { crew: ClanWeekHere['crew'] }) {
  const { t } = useTranslation();
  const most = Math.max(1, ...crew.map((mate) => mate.points));
  return (
    <ol className="gk-well gk-week__crew" aria-label={t('clan.week.crew')}>
      {crew.map((mate) => {
        const share: CssVars = { '--share': String(mate.points / most) };
        return (
          <li key={mate.name} style={share}>
            <span className="gk-week__name"><strong>{mate.name}</strong>
              {mate.me && <span className="gk-chip gk-crewlist__chip" data-tone="self">{t('clan.you')}</span>}
              {mate.left && <span className="gk-sub">{t('clan.week.gone')}</span>}
            </span>
            <b className="gk-num" aria-label={t('clan.week.mate', { points: mate.points })}>{mate.points}</b>
            <span className="gk-week__share" aria-hidden="true"><i /></span>
          </li>
        );
      })}
    </ol>
  );
}

/** Full steps nobody else's page shows: last week's, and those of a clan one has left. */
function ClanWeekOwed({ owed, now, taking }: { owed: ClanWeekView['owed']; now: number; taking: Taking }) {
  const { t } = useTranslation();
  if (owed.length === 0) return null;
  const busy = taking.taking;
  return (
    <section className="gk-clan__part gk-week" aria-label={t('clan.week.owed')}>
      <SectionTag as="h3">{t('clan.week.owed')}</SectionTag>
      <ul className="gk-week__owed">
        {owed.map((due) => (
          <li key={`${String(due.week)}:${String(due.step)}`} className="gk-well">
            <img src={POD_ART.closed} alt="" draggable={false} />
            <span className="gk-week__words">
              <span className="gk-label">{t(due.week < challengeWeek(now) ? 'clan.week.lastWeek' : 'clan.week.oldClan', { clan: due.clan, n: due.step + 1 })}</span>
              <Pays {...due} />
            </span>
            <GameButton tone="self" size="sm" pending={busy?.week === due.week && busy.step === due.step} onPress={() => { taking.take({ week: due.week, step: due.step }); }}>{t('rewards.claim')}</GameButton>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** For a commander without a clan: only what they are still owed. */
export function ClanWeekLeft() {
  const now = useNow(30_000);
  const week = useClanWeek(true);
  const taking = useTake();
  return <><ClanWeekOwed owed={week.data?.owed ?? []} now={now} taking={taking} />{taking.gift}</>;
}
