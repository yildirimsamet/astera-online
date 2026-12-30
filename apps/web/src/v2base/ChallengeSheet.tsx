import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CAPSULE_TYPES, SHIPS, type ModuleId, type ShipType } from '@astera/rules/base2d';
import { CHALLENGE, challengeGems, challengeOf, type ChallengePick, type ChallengeShip, type LessonId } from '@astera/rules/siege2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { useChallenge, useClaimChallenge } from '../api/queries.js';
import type { ChallengeView, LessonsView } from '../api/v2Schemas.js';
import { Choices, EmptyState, GameButton, GameTabs, GemPrize, Glyph, InfoPeek, LevelStars, Podium, RoomGauge, RoundButton, SectionTag, ShipPick, SkillOrb, type PodiumSpot } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { percent as percentText } from '../lib/format.js';
import { chipTime } from '../lib/time.js';
import { V2_ART } from '../ui/assets.js';
import { PlanetSigil } from '../ui/PlanetSigil.js';
import { describe, useToast } from '../ui/Toast.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { CAPSULE_ART } from './art.js';
import type { ChallengePage, MockFight } from './baseGame.js';
import { attackLock, attacksLeft, moreFit, pickWith, practiceLock, rankingOf, readPick, rewardOf, roomTaken, scoreClock, writePick } from './challengeModel.js';
import { ChampionMark } from './ChampionMark.js';
import { lessonGifts } from './lessonModel.js';
import { useLessonsPage } from './LessonsPage.js';
import { PartDialog, usePartViews } from './PartDialog.js';
import { refusalKey } from './names.js';
import { useShipCards } from './shipCards.js';
import { ShipInfoSheet } from './ShipInfoSheet.js';
import { RewardGems } from './RewardGems.js';
import { refusalOf } from './useBaseCommand.js';

/** The challenge's button on the base: the attacks left, or a gift while a reward waits. */
export function ChallengeDoor({ view, lessons, onOpen }: { view: ChallengeView; lessons?: LessonsView | undefined; onOpen: () => void }) {
  const { t } = useTranslation();
  const gifts = view.rewards.length + lessonGifts(lessons), left = attacksLeft(view);
  const news = gifts > 0 ? t('base2.challenge.waits') : t('base2.challenge.attacks', { left, max: view.attacks.max });
  const all = lessons?.lessons ?? [], won = all.filter((l) => l.state === 'passed' || l.state === 'claimed').length;
  const chapters = won < all.length ? `${t('base2.lessons.title')} · ${t('base2.lessons.count', { won, total: all.length })} · ` : '';
  return <RoundButton art={V2_ART.challenge} label={`${chapters}${t('base2.challenge.title')} · ${news}`} count={gifts || left} gift={gifts > 0} onPress={onOpen} />;
}

type Score = NonNullable<ChallengeView['mine']>;
type Reward = NonNullable<ReturnType<typeof rewardOf>>;

/**
 * THE WEEKLY CHALLENGE (C3). One base for everyone, a fleet on loan, three attacks that count and practice without end.
 * Read in one look: how many attacks are left, what fleet they take and how well they did; the presses stand at the thumb.
 */
export function ChallengeSheet({ now, page, lesson, take, onPage, onFight, onWatch, onClose }: {
  now: number;
  page: ChallengePage;
  /** The chapter the page opens on; the next one to win unless said. */
  lesson?: LessonId | null | undefined;
  /** A chapter just won, whose reward is taken without another press. */
  take?: LessonId | null | undefined;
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
  const lessons = useLessonsPage(page === 'LESSONS', onFight, lesson, take);
  const head = { kit: { tone: 'self' as const, art: V2_ART.challenge }, title: t(page === 'LESSONS' ? 'base2.lessons.title' : 'base2.challenge.title'), detents: ['full'] as const, fill: true, onClose };
  const pages = <Choices size="sm" label={t('base2.lessons.pages')} value={page === 'LESSONS' ? 'LESSONS' : 'WEEK'} onChange={(next) => { onPage(next === 'LESSONS' ? 'LESSONS' : 'ATTACK'); }}
    options={[{ id: 'LESSONS', label: t('base2.lessons.title') }, { id: 'WEEK', label: t('base2.lessons.weekly') }]} />;
  if (page === 'LESSONS') return <><Sheet {...head} footer={lessons.footer}><div className="v2-challenge">{pages}{lessons.body}</div></Sheet>{lessons.gift}</>;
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
    : pinned ? <div data-challenge-mine="" className="gk-ledger"><RankRow rank={pinned.rank} name={t('leaderboard.you')} score={pinned} planet={pinned.planetId} self /></div> : null;
  return (
    <>
      <Sheet {...head} footer={footer}>
        <div className="v2-challenge">
          {pages}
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
  const speak = useSpokenPlace();
  const [gold, silver, bronze] = CHALLENGE.topGems;
  const watch = (id: string | undefined, name: string) => (id === undefined ? {} : { press: { label: `${t('base2.log.watch')} ${name}`, onPress: () => { onWatch(id); } } });
  /** The first three are the first three rows: a rank is never shared. */
  const podium = rows.slice(0, 3).map(({ playerId, rank, name, self, skinId, battleId, ...score }): PodiumSpot => ({
    id: playerId, name, self, score: <ScoreLine score={score} />, gems: challengeGems(rank, score.stars),
    spoken: speak(rank, name, score),
    art: (size) => <PlanetSigil seed={(self ? list?.mine?.planetId : undefined) ?? playerId} skinId={skinId ?? null} size={size} />,
    // On last week's podium the step itself is the mark.
    ...(page === 'THIS' ? { mark: <ChampionMark playerId={playerId} /> } : {}),
    ...watch(battleId, name),
  }));
  const rest = rows.slice(3);
  return (
    <>
      {hasLast && <Choices size="sm" label={t('base2.challenge.tabs.RANKING')} value={page} onChange={onPage} options={[{ id: 'THIS', label: t('base2.challenge.weeks.THIS') }, { id: 'LAST', label: t('base2.challenge.weeks.LAST') }]} />}
      {list === undefined
        ? <p className="gk-label" role="status">{error ? t(`base2.refuse.${refusalKey(refusalOf(error).code)}`) : t('base2.loading')}</p>
        : rows.length === 0 && page === 'LAST'
          ? <EmptyState art={V2_ART.challenge} title={t('base2.challenge.emptyLast')} body="" />
          : (
            <>
              <Podium key={page} label={t('base2.challenge.podium')} spots={podium} free={{ word: t('base2.challenge.free'), gems: [1, 2, 3].map((rank) => challengeGems(rank, 1)) }} />
              <InfoPeek about={t('base2.challenge.rules')} lead={<img className="v2-challenge__gem" src={V2_ART.gem} alt="" draggable={false} />} fact={t('base2.challenge.pays')}
                rule={<><p>{t('base2.challenge.prizes', { gems: CHALLENGE.gems, first: gold, second: silver, third: bronze })}</p><p>{t('base2.challenge.order')}</p></>} />
              {rows.length === 0 && <p className="v2-challenge__first"><b>{t('base2.challenge.empty')}</b><span>{t('base2.challenge.emptyHint')}</span></p>}
              {rest.length > 0 && (
                <ol start={4} className="gk-ledger gk-lb__list">
                  {rest.map(({ battleId, ...row }) => (
                    <li key={row.playerId} className="gk-lb__item" {...(row.self ? { 'aria-current': 'true' as const } : {})}>
                      <RankRow rank={row.rank} name={row.name} playerId={row.playerId} score={row} planet={row.self ? list.mine?.planetId : undefined} self={row.self} {...watch(battleId, row.name)} />
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
    </>
  );
}

type RowScore = Omit<Score, 'rank' | 'planetId'>;

/** A place read out in one line. */
function useSpokenPlace() {
  const { t } = useTranslation();
  return (rank: number, name: string, { stars, percent, ticks }: RowScore): string => t('base2.challenge.row', { rank, name, stars, percent, time: scoreClock(ticks) });
}

/** One place under the podium: whose planet, how far they got and how fast, and the gems the place pays. */
function RankRow({ rank, name, playerId, score, planet, self, press }: {
  rank: number; name: string; playerId?: string; score: RowScore; planet: string | undefined; self: boolean; press?: { label: string; onPress: () => void };
}) {
  const speak = useSpokenPlace();
  const world = planet ?? playerId;
  return (
    <div className="gk-lb__row v2-challenge__row" data-rank={rank} {...(self ? { 'data-self': '' } : {})}>
      <span className="sr-only">{speak(rank, name, score)}</span>
      <span aria-hidden="true" className="gk-lb__rank gk-num">{rank}</span>
      <span aria-hidden="true">{world !== undefined && <PlanetSigil seed={world} skinId={score.skinId ?? null} size={32} />}</span>
      <span className="v2-challenge__who">
        <span className="v2-challenge__name"><span aria-hidden="true" className="gk-lb__name">{name}</span>{playerId !== undefined && <ChampionMark playerId={playerId} />}</span>
        <span aria-hidden="true"><ScoreLine score={score} /></span>
      </span>
      <GemPrize gems={challengeGems(rank, score.stars)} />
      {press && <GameButton size="sm" tone="ghost" glyph="play" spoken={press.label} onPress={press.onPress}>{null}</GameButton>}
    </div>
  );
}

function ScoreLine({ score: { stars, percent, ticks } }: { score: RowScore }) {
  return <span className="v2-challenge__score gk-num"><LevelStars level={stars} max={3} /><b>{percentText(percent / 100)}</b><span>{scoreClock(ticks)}</span></span>;
}
