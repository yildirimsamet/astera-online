import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CAPSULE_TYPES, SHIPS, type ModuleId, type ShipType } from '@astera/rules/base2d';
import { CHALLENGE, challengeOf, type ChallengePick, type ChallengeShip } from '@astera/rules/siege2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { useChallenge, useClaimChallenge } from '../api/queries.js';
import type { ChallengeView } from '../api/v2Schemas.js';
import { Choices, EmptyState, GameButton, GameTabs, Glyph, LevelStars, RoomGauge, RoundButton, SectionTag, ShipPick, SkillOrb } from '../game-ui/index.js';
import { GemDelivery } from '../game-ui/GemDelivery.js';
import { haptic } from '../lib/haptics.js';
import { percent as percentText } from '../lib/format.js';
import { chipTime } from '../lib/time.js';
import { V2_ART } from '../ui/assets.js';
import { Medal, isPlace } from '../ui/Medal.js';
import { describe, useToast } from '../ui/Toast.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { CAPSULE_ART } from './art.js';
import type { ChallengePage, MockFight } from './baseGame.js';
import { attackLock, attacksLeft, moreFit, pickWith, practiceLock, rankingOf, readPick, rewardOf, roomTaken, scoreClock, writePick } from './challengeModel.js';
import { ChampionMark } from './ChampionMark.js';
import { pillIcon } from './flyResource.js';
import { holdGems, releaseGems } from './gemsLanding.js';
import { PartDialog, usePartViews } from './PartDialog.js';
import { refusalKey } from './names.js';
import { useShipCards } from './shipCards.js';
import { ShipInfoSheet } from './ShipInfoSheet.js';
import { refusalOf } from './useBaseCommand.js';

/** The challenge's button on the base: the attacks left, or a gift while a reward waits. */
export function ChallengeDoor({ view, onOpen }: { view: ChallengeView; onOpen: () => void }) {
  const { t } = useTranslation();
  const gifts = view.rewards.length, left = attacksLeft(view);
  const news = gifts > 0 ? t('base2.challenge.waits') : t('base2.challenge.attacks', { left, max: view.attacks.max });
  return <RoundButton art={V2_ART.challenge} label={`${t('base2.challenge.title')} · ${news}`} count={gifts || left} gift={gifts > 0} onPress={onOpen} />;
}

type Score = NonNullable<ChallengeView['mine']>;
type Reward = NonNullable<ReturnType<typeof rewardOf>>;

/**
 * THE WEEKLY CHALLENGE (C3). One base for everyone, a fleet on loan, three attacks that count and practice without end.
 * Read in one look: how many attacks are left, what fleet they take and how well they did; the presses stand at the thumb.
 */
export function ChallengeSheet({ now, page, onPage, onFight, onWatch, onClose }: {
  now: number;
  page: ChallengePage;
  onPage: (page: ChallengePage) => void;
  onFight: (fight: MockFight) => void;
  onWatch: (id: string, back: ChallengePage) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const challenge = useChallenge();
  const view = challenge.data;
  const before = (view?.week ?? 1) - 1;
  const last = useQuery({ queryKey: keys.v2ChallengeTop(before), queryFn: () => api.v2ChallengeTop(before), enabled: page === 'LAST' && before > 0 });
  /** The fleet as it stands under the finger; until the first press, the one this phone remembers. */
  const [picked, setPicked] = useState<{ week: number; pick: ChallengePick } | null>(null);
  const kept = useMemo(() => (view ? readPick(view.week, view.setup) : {}), [view]);
  const pick = picked && picked.week === view?.week ? picked.pick : kept;
  /** The gems on their way to the counter, and the week they came from: its reward is not offered again. */
  const [paid, setPaid] = useState<Reward | null>(null);
  const [taken, setTaken] = useState<number | null>(null);
  const head = { kit: { tone: 'self' as const, art: V2_ART.challenge }, title: t('base2.challenge.title'), detents: ['full'] as const, fill: true, onClose };
  if (!view) return (
    <Sheet {...head}>
      {challenge.isError
        ? <EmptyState art={V2_ART.challenge} title={t('base2.unreachable')} body="" action={<GameButton tone="action" onPress={() => { void challenge.refetch(); }}>{t('base2.retry')}</GameButton>} />
        : <p className="gk-label">{t('base2.loading')}</p>}
    </Sheet>
  );
  const choose = (next: ChallengePick): void => {
    setPicked({ week: view.week, pick: next });
    writePick(view.week, next);
  };
  const waiting = rewardOf(view);
  const reward = waiting && waiting.week !== taken ? waiting : null;
  const tab = page === 'ATTACK' ? 'ATTACK' : 'RANKING';
  const list = page === 'LAST' ? last.data : view;
  const pinned = list && rankingOf(list.top, list.mine).pinned;
  const baseId = page === 'LAST' ? challengeOf(before).id : view.setup.id;
  const footer: ReactNode = tab === 'ATTACK' ? <Presses view={view} pick={pick} now={now} onFight={onFight} />
    : pinned ? <div data-challenge-mine="" className="gk-ledger"><RankRow rank={pinned.rank} name={t('leaderboard.you')} score={pinned} self /></div> : null;
  return (
    <>
      <Sheet {...head} footer={footer}>
        <div className="v2-challenge">
          <div>
            <div className="v2-challenge__head">
              <h3 className="v2-challenge__base gk-display gk-outlined">{t(`base2.challenge.bases.${baseId}.name`)}</h3>
              {page !== 'LAST' && <span className="v2-challenge__ends gk-num"><Glyph id="clock" />{t('base2.challenge.endsIn', { time: chipTime(Date.parse(view.endsAt) - now) })}</span>}
            </div>
            <p className="gk-sub">{t(`base2.challenge.bases.${baseId}.line`)}</p>
          </div>
          {reward && <RewardRow key={reward.week} reward={reward} onTaken={(gems) => { setTaken(reward.week); if (gems > 0) setPaid({ ...reward, gems }); }} />}
          <GameTabs label={t('base2.challenge.title')} value={tab} onChange={(next) => { onPage(next === 'ATTACK' ? 'ATTACK' : 'THIS'); }}
            tabs={[{ id: 'ATTACK', label: t('base2.challenge.tabs.ATTACK'), glyph: { id: 'attack' } }, { id: 'RANKING', label: t('base2.challenge.tabs.RANKING'), glyph: { id: 'ranking' } }]} />
          {page === 'ATTACK' ? <AttackPage view={view} pick={pick} onPick={choose} />
            : <RankingPage list={list} error={page === 'LAST' && last.isError ? last.error : null} hasLast={before > 0} page={page} onPage={onPage} onWatch={(id) => { onWatch(id, page); }} />}
        </div>
      </Sheet>
      {paid && <RewardGems gems={paid.gems} title={rewardTitle(t, paid)} onDone={() => { setPaid(null); }} />}
    </>
  );
}

const rewardTitle = (t: TFunction, { rank, weeksAgo }: Reward): string =>
  (weeksAgo <= 1 ? t('base2.challenge.reward', { rank }) : t('base2.challenge.rewardOlder', { rank, weeks: weeksAgo }));

/** Always in view. A battle still running is the one thing to do; else practice, and the attack that counts. */
function Presses({ view, pick, now, onFight }: { view: ChallengeView; pick: ChallengePick; now: number; onFight: (fight: MockFight) => void }) {
  const { t } = useTranslation();
  const why = { EMPTY: t('base2.launch.EMPTY'), SPENT: t('base2.challenge.spent', { time: chipTime(Date.parse(view.endsAt) - now) }) };
  const practice = practiceLock(pick), attack = attackLock(view, pick);
  const { open } = view;
  return (
    <div className="gk v2-challenge__foot">
      {open !== null && <p className="gk-inote" data-tone="self"><Glyph id="attack" />{t('base2.challenge.running')}</p>}
      <div className="v2-challenge__presses">
        <GameButton size="lg" wide named disabledReason={practice && why[practice]} onPress={() => { onFight({ kind: 'PRACTICE', view, pick }); }}>{t('base2.challenge.practice')}</GameButton>
        {open !== null
          ? <GameButton tone="action" size="lg" wide glyph="next" onPress={() => { onFight({ kind: 'RESUME', id: open }); }}>{t('base2.challenge.resume')}</GameButton>
          : <GameButton tone="action" size="lg" wide named glyph={attack === 'SPENT' ? 'lock' : 'attack'} disabledReason={attack && why[attack]} onPress={() => { onFight({ kind: 'CHALLENGE', view, pick }); }}>{t('base2.live.attack')}</GameButton>}
      </div>
    </div>
  );
}

/** A finished week's gems, asked for once however often the key is pressed. */
function RewardRow({ reward, onTaken }: { reward: Reward; onTaken: (gems: number) => void }) {
  const { t } = useTranslation();
  const say = useToast();
  const claim = useClaimChallenge();
  const asked = useRef(false);
  const take = (): void => {
    if (asked.current) return;
    asked.current = true;
    haptic('commit');
    claim.mutate(reward.week, {
      onSuccess: (result) => { onTaken(result.applied ? result.gems : 0); },
      onError: (error) => { asked.current = false; say(describe(error), 'error'); },
    });
  };
  return (
    <div data-challenge-reward="" className="gk-plate v2-challenge__reward">
      <img src={V2_ART.gem} alt="" width={36} height={36} draggable={false} />
      <span className="v2-challenge__words"><b>{rewardTitle(t, reward)}</b><span className="gk-num">{`+${String(reward.gems)} ${t('skins.gemsTab')}`}</span></span>
      <GameButton tone="self" pending={claim.isPending} onPress={take}>{t('rewards.claim')}</GameButton>
    </div>
  );
}

const counter = () => pillIcon('gem');

/** The gems arrive as every gift of gems does: the counter waits for them, and rolls up as they land. */
function RewardGems({ gems, title, onDone }: { gems: number; title: string; onDone: () => void }) {
  const { t } = useTranslation();
  /** Once these have landed, what the counter holds is somebody else's. */
  const landed = useRef(false);
  useEffect(() => {
    holdGems(gems);
    return () => { if (!landed.current) releaseGems(); };
  }, [gems]);
  return createPortal(
    <GemDelivery gems={gems} title={title} line={t('invite.rewardLine')} unit={t('skins.gemsTab')} action={t('skins.boughtCollect')} counter={counter}
      onCollect={() => undefined} onLand={() => { landed.current = true; releaseGems(); }} onDone={onDone} />,
    document.body,
  );
}

function AttackPage({ view, pick, onPick }: { view: ChallengeView; pick: ChallengePick; onPick: (pick: ChallengePick) => void }) {
  const { t } = useTranslation();
  const { setup, mine, attacks: { max } } = view;
  const left = attacksLeft(view);
  const { cardOf } = useShipCards();
  const { views } = usePartViews();
  const [refused, setRefused] = useState(false);
  const [about, setAbout] = useState<ChallengeShip | null>(null);
  const [part, setPart] = useState<{ module: ModuleId; level: number } | null>(null);
  const choose = (ship: ShipType, count: number): void => { setRefused(false); onPick(pickWith(setup, pick, ship, count)); };
  const capsules = CAPSULE_TYPES.flatMap((c) => { const n = setup.capsules[c] ?? 0; return n > 0 ? [{ c, n }] : []; });
  return (
    <>
      <div className="gk-well v2-challenge__standing">
        <p>
          <b>{t('base2.challenge.attacks', { left, max })}</b>
          <span className="v2-challenge__marks" aria-hidden="true">{Array.from({ length: max }, (_, i) => <span key={i} data-left={i < left}><Glyph id="attack" /></span>)}</span>
        </p>
        {mine ? <p><span>{`${t('base2.challenge.best')} · ${t('base2.challenge.place', { rank: mine.rank })}`}</span><ScoreLine score={mine} /></p>
          : <p className="gk-sub">{t('base2.challenge.noBest', { max })}</p>}
      </div>
      <RoomGauge label={t('base2.army.room')} total={setup.room} home={roomTaken(pick)} away={0} queued={0} legend={false}>
        {refused ? <p role="status" className="gk-inote" data-tone="warn"><Glyph id="warn" />{t('base2.challenge.full')}</p> : <p className="gk-inote">{t('base2.challenge.loan')}</p>}
      </RoomGauge>
      <div role="group" aria-label={t('base2.challenge.fleet')} className="gk-army-grid gk-army-grid--cards">
        {setup.ships.map((loan) => {
          const { ship, level, modules = [] } = loan;
          const card = cardOf(ship, level, [], { label: t('base2.info.of', { name: t(`base2.ships.${ship}`) }), onPress: () => { setAbout(loan); } });
          return (
            <ShipPick key={ship} ship={ship} name={card.name} role={card.role} art={card.art} level={level} maxLevel={SHIPS[ship].maxLevel} levelLabel={t('base2.army.levelShort', { level })} info={card.info}
              room={{ value: SHIPS[ship].housing, label: `${t('base2.army.room')}: ${String(SHIPS[ship].housing)}` }}
              parts={views(modules.map((m) => ({ kind: 'PART', module: m.id, level: m.level })), (module, at) => { setPart({ module, level: at }); })}
              chosen={pick[ship] ?? 0} fits={moreFit(setup, pick, ship)} onChange={(count) => { choose(ship, count); }} onRefused={() => { setRefused(true); }} />
          );
        })}
      </div>
      {capsules.length > 0 && (
        <>
          <SectionTag>{t('base2.challenge.capsules')}</SectionTag>
          <ul className="v2-challenge__capsules">
            {capsules.map(({ c, n }) => <li key={c}><SkillOrb art={CAPSULE_ART[c].art} accent={CAPSULE_ART[c].color} /><span>{t(`base2.capsules.items.${c}.name`)}</span><b className="gk-num">{`×${String(n)}`}</b></li>)}
          </ul>
        </>
      )}
      {about && <ShipInfoSheet ship={about.ship} level={about.level} {...(about.modules ? { lift: { worn: about.modules } } : {})} onClose={() => { setAbout(null); }} />}
      {part && <PartDialog module={part.module} level={part.level} onClose={() => { setPart(null); }} />}
    </>
  );
}

function RankingPage({ list, error, hasLast, page, onPage, onWatch }: {
  list: Pick<ChallengeView, 'top' | 'mine'> | undefined; error: unknown; hasLast: boolean; page: 'THIS' | 'LAST'; onPage: (page: ChallengePage) => void; onWatch: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { rows } = rankingOf(list?.top ?? [], list?.mine ?? null);
  const [gold, silver, bronze] = CHALLENGE.topGems;
  return (
    <>
      {hasLast && <Choices size="sm" label={t('base2.challenge.tabs.RANKING')} value={page} onChange={onPage} options={[{ id: 'THIS', label: t('base2.challenge.weeks.THIS') }, { id: 'LAST', label: t('base2.challenge.weeks.LAST') }]} />}
      <p className="gk-sub">{t('base2.challenge.prizes', { gems: CHALLENGE.gems, first: gold, second: silver, third: bronze })}</p>
      <p className="gk-sub">{t('base2.challenge.order')}</p>
      {list === undefined
        ? <p className="gk-label" role="status">{error ? t(`base2.refuse.${refusalKey(refusalOf(error).code)}`) : t('base2.loading')}</p>
        : rows.length === 0
          ? <EmptyState art={V2_ART.challenge} title={t(page === 'THIS' ? 'base2.challenge.empty' : 'base2.challenge.emptyLast')} body={page === 'THIS' ? t('base2.challenge.emptyHint') : ''} />
          : (
            <ol className="gk-ledger gk-lb__list">
              {rows.map(({ battleId, ...row }) => (
                <li key={row.playerId} className="gk-lb__item" {...(row.self ? { 'aria-current': 'true' as const } : {})}>
                  <RankRow rank={row.rank} name={row.name} playerId={row.playerId} score={row} self={row.self}
                    {...(battleId === undefined ? {} : { watch: <GameButton size="sm" tone="ghost" spoken={`${t('base2.log.watch')} ${row.name}`} onPress={() => { onWatch(battleId); }}>{t('base2.log.watch')}</GameButton> })} />
                </li>
              ))}
            </ol>
          )}
    </>
  );
}

/** One place: who, how far they got and how fast. The first three stand on a medal, last week's wear the champion's mark. */
function RankRow({ rank, name, playerId, score, self, watch }: { rank: number; name: string; playerId?: string; score: Omit<Score, 'rank'>; self: boolean; watch?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="gk-lb__row v2-challenge__row" {...(self ? { 'data-self': '' } : {})}>
      <span className="sr-only">{t('base2.challenge.row', { rank, name, stars: score.stars, percent: score.percent, time: scoreClock(score.ticks) })}</span>
      <span aria-hidden="true" className="v2-challenge__rank">{isPlace(rank) ? <Medal place={rank} size={23} /> : <span className="gk-lb__rank gk-num">{rank}</span>}</span>
      <span className="v2-challenge__who"><span aria-hidden="true" className="gk-lb__name">{name}</span>{playerId !== undefined && <ChampionMark playerId={playerId} />}</span>
      <span aria-hidden="true"><ScoreLine score={score} /></span>
      {watch}
    </div>
  );
}

function ScoreLine({ score: { stars, percent, ticks } }: { score: Omit<Score, 'rank'> }) {
  return <span className="v2-challenge__score gk-num"><LevelStars level={stars} max={3} /><b>{percentText(percent / 100)}</b><span>{scoreClock(ticks)}</span></span>;
}
