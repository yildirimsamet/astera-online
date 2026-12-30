import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DAILY_JOBS, isDailyJob, settleDoc, type BaseDoc, type BaseItemType } from '@astera/rules/base2d';
import type { LessonId } from '@astera/rules/siege2d';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { useBaseSignals, useClaimDailyQuest, useClaimReward, useDailyQuests, useGalaxy, useMining, useNotifications, useRewards, useSeason, useTraffic } from '../api/queries.js';
import type { IntelView } from '../api/schemas.js';
import type { LessonsView, RaidLogEntry } from '../api/v2Schemas.js';
import { CostLine, GOAL_STAMP_HIT_MS, GOAL_STAMP_MS, GoalCard, POD_ART } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { RESOURCE_ART, V2_ART, planetArt } from '../ui/assets.js';
import { itemArt } from './art.js';
import type { ArmyTab } from './ArmySheet.js';
import { costOf } from './cost.js';
import { flyResource } from './flyResource.js';
import { timeLeft } from './hudModel.js';
import { cardPlace, dayJobs, goalKey, goalMet, nearestRock, reasonOf, type Goal, type GoalFacts } from './nextGoal.js';
import { RaidedCard } from './RaidedCard.js';
import { quitBans } from './raidModel.js';
import { hasSpot } from './shopModel.js';

const NAME = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;
const MINER_ART = '/assets/ui/icons/cos-miner.webp';
const PROBE_ART = '/assets/ui/icons/cos-probe.webp';
const JOB_ART = { RAID: V2_ART.army, MINE: MINER_ART, PROBE: PROBE_ART } as const;
/** A reward the server would not give is not offered again this long: what stopped it may pass. */
const REFUSED_MS = 60_000;
/** The rocks move: which is nearest is asked again this often. */
const ROCKS_MS = 30_000;
/** Each resource of a reward leaves the card this long after the one before. */
const FLY_GAP_MS = 160;

/** Whether one more of a building fits on the base as it stands: asked every second, worked out once a layout. */
function useRoom(doc: BaseDoc, moment: number): (type: BaseItemType) => boolean {
  return useMemo(() => {
    const settled = settleDoc(doc, Math.max(moment, doc.econ.settledAt));
    const known = new Map<BaseItemType, boolean>();
    return (type) => {
      const fits = known.get(type) ?? hasSpot(settled, type);
      known.set(type, fits);
      return fits;
    };
  }, [doc, moment]);
}

/**
 * THE NEXT GOAL ON THE BASE (owner 2026-12-26). Gathers what the commander's screens already know, asks `nextGoal`, and
 * draws its answer between Army and Build. It waits until everything is known, so it never shows a goal and takes it back.
 * An unread attack takes the same place first (`cardPlace`).
 */
export function NextGoal({ doc, raw, moment, now, planetId, visible: open, raided, fleetOut, rocketAlone, log, quickRaids, lessons, onLesson, onLog, onBuild, onShelf, onArmy, onDrones, onSelect, onWorld, onRock, onProbes, onGalaxy }: {
  /** Settled to `now`. */
  doc: BaseDoc;
  /** As the server sent it, with the moment its layout last changed. */
  raw: BaseDoc;
  moment: number;
  now: number;
  planetId: string;
  /** The base is calm and nothing else speaks in this place. */
  visible: boolean;
  /** The attack nobody has read yet, while its revenge is open. */
  raided: RaidLogEntry | null;
  fleetOut: boolean;
  rocketAlone: boolean;
  log: readonly RaidLogEntry[];
  quickRaids: number;
  /** The teaching battles the shell reads; `undefined` while they are on their way. */
  lessons: LessonsView | null | undefined;
  onLesson: (id: LessonId) => void;
  onLog: () => void;
  onBuild: (type: BaseItemType) => void;
  onShelf: (type: BaseItemType) => void;
  onArmy: (tab: ArmyTab) => void;
  onDrones: () => void;
  onSelect: (id: string) => void;
  onWorld: (planetId: string) => void;
  onRock: (asteroidId: string) => void;
  /** The reports the probes brought home. */
  onProbes: () => void;
  /** The galaxy with nothing chosen: the commander picks the target. */
  onGalaxy: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const rewards = useRewards().data;
  const daily = useDailyQuests();
  const planets = useGalaxy().data?.planets;
  const traffic = useTraffic();
  const season = useSeason().data;
  const mining = useMining();
  const signals = useBaseSignals();
  // Read, never asked for: the shell keeps the news fresh.
  const news = useNotifications(false).data?.notifications;
  const claim = useClaimReward();
  const claimJob = useClaimDailyQuest();
  const hasRoom = useRoom(raw, moment);
  const [refused, setRefused] = useState<{ id: string; until: number } | null>(null);

  const home = planets?.find((p) => p.id === planetId)?.position ?? null;
  const rocks = mining.data?.asteroids;
  const speed = mining.data?.craftSpeed ?? 0;
  const startsAt = season?.startsAt.getTime();
  const asked = Math.floor(now / ROCKS_MS) * ROCKS_MS;
  const rock = useMemo(
    () => (rocks && startsAt !== undefined ? nearestRock(rocks, home, speed, (asked - startsAt) / 60_000) : null),
    [rocks, home, speed, startsAt, asked],
  );
  const facts: GoalFacts | null = lessons !== undefined && rewards && planets && season && !traffic.isPending && !mining.isPending && !daily.isPending && !signals.isPending ? {
    doc, now, rewards, daily: daily.data ?? null, lessons, home, fleetOut, rocketAlone, quickRaids, rock, hasRoom,
    rulesetVersion: season.rulesetVersion ?? 0,
    upset: quitBans(log, now).upsetUntil !== null,
    worlds: planets,
    underAttack: traffic.data?.underAttack ?? [],
    // At a signal the one Prospector is as far from a rock as at another.
    mineOut: (signals.data?.signals.some((signal) => signal.status !== 'open') ?? false) || mining.data !== undefined && (mining.data.runs.some((run) => run.status !== 'done')
      || (mining.data.craftCooldowns ? mining.data.craftCooldowns.some((rest) => rest.readyAt.getTime() > now) : (mining.data.craftReadyAt?.getTime() ?? 0) > now)),
    // Read, never asked for: the shell keeps the reports fresh, and an observer here would fetch them on every opening.
    looked: new Set(client.getQueryData<IntelView>(keys.intel)?.probeReports.map((report) => report.targetPlanetId)),
    refused: new Set(refused && now < refused.until ? [refused.id] : []),
    report: news?.some((note) => note.kind === 'probe_report' && !note.seen) ?? false,
  } : null;

  // What finished by its own clock on this phone is counted by the server alone: ask it once.
  const km = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')?.level ?? 0;
  const counted = rewards?.chains.find((c) => c.id === 'CORE')?.progress;
  const behind = counted !== undefined && counted < km;
  useEffect(() => { if (behind) void client.invalidateQueries({ queryKey: keys.rewards }); }, [behind, km, client]);

  /** The goal the card showed last: when it is met, it is stamped before the next one comes. */
  const last = useRef<Goal | null>(null);
  const [, redraw] = useState(0);
  const place = cardPlace(raided !== null, facts);
  const goal = place === 'RAIDED' ? null : place;
  const visible = open && place !== 'RAIDED';
  const stamped = visible && facts !== null && last.current !== null && goalMet(last.current, facts);
  useEffect(() => { if (visible && facts && !stamped) last.current = goal; });
  useEffect(() => {
    if (!stamped) return undefined;
    const began = performance.now();
    const next = (): void => { last.current = null; redraw((n) => n + 1); };
    const timer = window.setTimeout(next, GOAL_STAMP_MS);
    return () => {
      window.clearTimeout(timer);
      // Covered after the seal struck: it was seen, and is not struck again.
      if (performance.now() - began > GOAL_STAMP_HIT_MS) last.current = null;
    };
  }, [stamped]);

  if (open && raided) return <RaidedCard raid={raided} now={now} onOpen={onLog} />;
  const drawn = stamped ? last.current : goal;
  if (!visible || !drawn) return null;

  const take = (id: string): void => {
    if (claim.isPending || claimJob.isPending) return;
    const from = document.querySelector('.gk-goal__art')?.getBoundingClientRect();
    const paid = (granted: { alloy: number; crystal: number; deuterium: number; gems?: number }): void => {
      playSound('cargo');
      haptic('commit');
      const won = ([['alloy', granted.alloy], ['crystal', granted.crystal], ['deuterium', granted.deuterium], ['gem', granted.gems ?? 0]] as const).filter(([, amount]) => amount > 0);
      won.forEach(([resource], i) => { if (from) window.setTimeout(() => { flyResource(resource, from); }, i * FLY_GAP_MS); });
    };
    // Offline is not a no: the reward stays to be taken.
    const refuse = (error: unknown): void => {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) setRefused({ id, until: now + REFUSED_MS });
    };
    if (isDailyJob(id)) {
      claimJob.mutate(id, { onSuccess: ({ granted }) => { paid(granted); }, onError: refuse });
      return;
    }
    claim.mutate(id, {
      onSuccess: ({ granted }) => { paid(granted); },
      onError: (error) => {
        refuse(error);
        void client.invalidateQueries({ queryKey: keys.rewards });
      },
    });
  };
  const press = (): void => {
    const { state } = drawn;
    if (state.kind === 'DRONES') { onDrones(); return; }
    switch (drawn.kind) {
      case 'REWARD': case 'PURSE': take(drawn.id); return;
      case 'JOB': if (drawn.asteroidId !== null) onRock(drawn.asteroidId); else onGalaxy(); return;
      case 'BUILD': if (state.kind === 'SHORT') onShelf(drawn.type); else onBuild(drawn.type); return;
      case 'FLEET': onArmy(drawn.tab); return;
      case 'RAID': case 'PROBE': onWorld(drawn.planetId); return;
      case 'MINE': onRock(drawn.asteroidId); return;
      case 'LOOK': onProbes(); return;
      case 'LESSON': onLesson(drawn.id); return;
      case 'CORE': case 'RUNNING': onSelect(drawn.id);
    }
  };

  const face = ((): { title: string; why: string; art: string } => {
    switch (drawn.kind) {
      case 'REWARD': case 'PURSE': return { title: t('base2.goal.reward'), why: '', art: POD_ART.closed };
      case 'JOB': return { title: t(`rewards.daily.quests.${drawn.id}`), why: '', art: JOB_ART[drawn.id] };
      case 'BUILD': return { title: t('base2.goal.build', { name: t(`base2.items.${drawn.type}`) }), why: t(`base2.goal.why.${reasonOf(drawn.type)}`), art: itemArt(drawn.type) };
      case 'FLEET': return drawn.tab === 'REPAIR'
        ? { title: t('base2.goal.mend.title'), why: t('base2.goal.mend.why'), art: V2_ART.repair }
        : { title: t('base2.goal.fleet.title'), why: drawn.ships === 0 ? t('base2.goal.fleet.none') : t('base2.goal.fleet.few', { count: drawn.ships }), art: V2_ART.army };
      case 'RAID': return drawn.won > 0
        ? { title: t('base2.goal.raid.again'), why: t('base2.goal.raid.left', { count: drawn.left }), art: planetArt(drawn.planetId) }
        : { title: t('base2.goal.raid.title'), why: t(drawn.quick ? 'base2.goal.raid.quick' : 'base2.goal.raid.why'), art: planetArt(drawn.planetId) };
      case 'MINE': return { title: t('base2.goal.mine.title'), why: t('base2.goal.mine.why'), art: MINER_ART };
      case 'PROBE': return { title: t('base2.goal.probe.title'), why: t('base2.goal.probe.why'), art: PROBE_ART };
      case 'LOOK': return { title: t('base2.goal.look.title'), why: t('base2.goal.look.why'), art: PROBE_ART };
      case 'CORE': return { title: t('base2.goal.core.title'), why: t('base2.goal.core.why'), art: itemArt('COMMAND_CENTER') };
      case 'LESSON': return { title: t('base2.goal.lesson.title', { nth: drawn.nth, name: t(`base2.lessons.items.${drawn.id}.name`) }), why: t('base2.goal.lesson.lent'), art: V2_ART.challenge };
      case 'RUNNING': return { title: t(`base2.items.${drawn.type}`), why: t(drawn.toLevel > 1 ? 'base2.site.building' : 'base2.builder.first'), art: itemArt(drawn.type) };
    }
  })();
  const { line, says, fill } = ((): { line: ReactNode; says: string; fill?: number } => {
    const { state } = drawn;
    if (drawn.kind === 'REWARD' || drawn.kind === 'PURSE' || drawn.kind === 'JOB') {
      const { alloy, crystal, deuterium } = drawn.reward;
      const gems = drawn.kind === 'REWARD' ? drawn.reward.gems : 0;
      const parts = [[alloy, t('vocabulary.resource.alloy')], [crystal, t('vocabulary.resource.crystal')], [deuterium, t('vocabulary.resource.deuterium')]] as const;
      const cost = <CostLine cost={{ alloy, crystal, deuterium, gem: gems }} />;
      const pays = [...parts.flatMap(([n, name]) => (n > 0 ? [`${full(n)} ${name}`] : [])), ...(gems > 0 ? [t('base2.gems', { value: full(gems) })] : [])].join(', ');
      if (drawn.kind !== 'JOB' || drawn.goal < 2) return { line: cost, says: pays };
      const count = t('rewards.progressCount', { have: drawn.progress, need: drawn.goal });
      return { line: <><span className="gk-goal__part">{count}</span>{cost}</>, says: `${count}. ${pays}`, fill: drawn.progress / drawn.goal };
    }
    if (drawn.kind === 'LESSON') {
      return { line: <><span className="gk-goal__part">{face.why}</span><CostLine cost={costOf('GEMS', drawn.gems)} /></>, says: `${face.why}. ${t('base2.gems', { value: full(drawn.gems) })}` };
    }
    switch (state.kind) {
      case 'READY': return { line: drawn.kind === 'RAID' && drawn.won > 0 ? <span className="gk-goal__two">{face.why}</span> : face.why, says: face.why };
      case 'SHORT': {
        const name = NAME[state.resource];
        return { fill: state.have / state.need, says: t('base2.goal.short', { need: full(state.need), have: full(state.have), resource: t(`vocabulary.resource.${name}`) }),
          line: <span className="gk-goal__part"><img src={RESOURCE_ART[name]} alt="" draggable={false} /><span><b>{full(state.have)}</b> / {full(state.need)}</span></span> };
      }
      case 'DRONES': {
        const busy = t('base2.goal.drones', { time: countdown(timeLeft(state.endsAt - now)) });
        return { line: busy, says: busy };
      }
      case 'RUNNING': {
        const left = `${face.why}: ${countdown(timeLeft(state.endsAt - now))}`;
        return { line: left, says: left, fill: state.totalMs > 0 ? 1 - (state.endsAt - now) / state.totalMs : 0 };
      }
    }
  })();
  const jobs = dayJobs(daily.data ?? null, now);
  const tag = drawn.kind === 'JOB' || drawn.kind === 'PURSE' ? t('base2.goal.today', { done: jobs.filter((job) => job.state !== 'locked').length, total: DAILY_JOBS.length }) : t('base2.goal.tag');
  return (
    <div key={goalKey(drawn)} className="v2-base__goal" data-goal={goalKey(drawn)}>
      <GoalCard tag={tag} title={face.title} line={line} art={face.art} tone={drawn.kind === 'REWARD' || drawn.kind === 'PURSE' ? 'action' : 'self'} fill={fill} stamped={stamped}
        spoken={`${tag}: ${face.title}. ${says}`} onPress={press} />
    </div>
  );
}
