import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DAILY_QUESTS, type DailyQuestId } from '@astera/rules';
import { isDailyJob, type DailyJobId } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useClaimDailyQuest, useDailyQuests } from '../api/queries.js';
import { BayCard, CostLine, Glyph, InfoPeek, ProgressBar, artIconSrc } from '../game-ui/index.js';
import { dailyQuestGate } from '../lib/dailyQuests.js';
import { compact } from '../lib/format.js';
import { honorScore } from '../lib/honor.js';
import type { RewardGate } from '../lib/rewardGates.js';
import { playSound } from '../lib/sound.js';
import { roughDuration, useNow } from '../lib/time.js';
import { describe, useToast } from '../ui/Toast.js';
import { useBaseGame } from '../v2base/baseGame.js';

/*
  VFX brief (owner 2026-11-18: every effect is its own event).
  - In the world: each job's craft stands in its hangar bay with a row of gate lamps under it, one per act. An act lights
    its lamp; the act that completes the row sends one hard bright bar across the bay and its foot turns to a key. Taken,
    the crate unseals and the bay goes dark with a tick.
  - Assets: the house craft (`/assets/ui/icons/cos-probe.webp`, `cos-miner`, `cos-ship`) in the shop's hangar
    (`/assets/images/shop/showroom.webp`), the kit's segmented bar; the bar is one hard-edged streak (rewards.css), no halo.
  - Why: a day's list is a few acts you could do; a lamp that lights when you do one, and a bar that
    crosses when the row is whole, is what finishing looks like.
*/
type QuestId = DailyQuestId | DailyJobId;
/** What does each job, in the bay's own colour. */
const PROBE = { art: artIconSrc('cos-probe'), look: 'var(--gk-crystal)' };
const MINER = { art: artIconSrc('cos-miner'), look: 'var(--gk-alloy)' };
const HUNT = { art: artIconSrc('cos-ship'), look: 'var(--gk-tile-ships-hi)' };
const LOOK: Record<QuestId, { art: string; look: string }> = { PROBES: PROBE, PROBE, ASTEROID: MINER, MINE: MINER, RAID: HUNT, PIRATE: HUNT, RIFT: { ...HUNT, look: 'var(--gk-stat-housing)' } };
/** How long a row that just became ready keeps its crossing bar. */
const FRESH_MS = 1_400;

const known = (id: string): id is QuestId => isDailyJob(id) || DAILY_QUESTS.some((quest) => quest.id === id);

/**
 * GÜNLÜK GÖREVLER (owner, 2026-11-24). Four acts the loop already has, each paying a small purse once a UTC
 * day. The server counts them; this panel says what is done, what is left, where to do it, and takes the
 * purse. It stays out of the way while it loads and wherever the server has no panel for this commander.
 * v2 lists its own three small jobs here (owner 2026-12-26).
 */
export function DailyQuests({ onGo }: { onGo?: ((gate: RewardGate) => void) | undefined }) {
  const { t } = useTranslation();
  const { data } = useDailyQuests();
  const claim = useClaimDailyQuest();
  const baseGame = useBaseGame() !== null;
  const say = useToast();
  const now = useNow(30_000);
  const seen = useRef<Map<string, string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());

  // A job that turns ready while the page is open gets its crossing bar once; the first read gets none.
  useEffect(() => {
    if (!data) return;
    const before = seen.current;
    const after = new Map(data.quests.map((quest) => [quest.id, quest.state]));
    seen.current = after;
    if (before === null) return;
    const turned = data.quests.filter((quest) => quest.state === 'claimable' && before.get(quest.id) === 'locked').map((quest) => quest.id);
    if (turned.length === 0) return;
    setFresh(new Set(turned));
    const timer = window.setTimeout(() => { setFresh(new Set()); }, FRESH_MS);
    return () => { window.clearTimeout(timer); };
  }, [data]);

  if (!data) return null;
  const rows = data.quests.filter((quest) => known(quest.id));
  if (rows.length === 0) return null;
  const left = Math.max(0, (data.resetsAt.getTime() - now) / 60_000);
  const onClaim = (id: string) => {
    claim.mutate(id, {
      onSuccess: (result) => {
        playSound('unseal');
        const { alloy, crystal, deuterium, honor } = result.granted;
        if (deuterium > 0) { say(`+${compact(deuterium)} ${t('vocabulary.resource.deuterium')}`); return; }
        // A season with no ranked Honor pays none, and the toast does not name a zero.
        say(honor > 0
          ? t('rewards.daily.granted', { alloy: compact(alloy), crystal: compact(crystal), honor: honorScore(honor) })
          : t('rewards.granted', { alloy: compact(alloy), crystal: compact(crystal) }));
      },
      onError: (error) => {
        // v2: another screen was first, or the day turned. The list is read again and shows it.
        if (baseGame && error instanceof ApiError && (error.code === 'DAILY_QUEST_TAKEN' || error.code === 'DAILY_QUEST_LOCKED')) return;
        say(describe(error), 'error');
      },
    });
  };
  const claiming = claim.isPending ? claim.variables : null;

  return <section data-testid="daily-quests" className="rw-shelf dq" aria-label={t('rewards.daily.title')}>
    <header className="rw-shelf__head"><h3 className="gk-display">{t('rewards.daily.title')}</h3></header>
    <ul className="rw-shelf__cards">
      {rows.map((quest) => {
        const id = quest.id as QuestId;
        const gate = dailyQuestGate(id);
        const ready = quest.state === 'claimable';
        const taken = quest.state === 'claimed';
        const name = t(`rewards.daily.quests.${id}`);
        const act = ready ? t('rewards.claim') : t('rewards.go');
        return <li key={quest.id} data-quest={quest.id} data-state={quest.state} {...(fresh.has(quest.id) ? { 'data-fresh': '' } : {})}>
          <BayCard size={rows.length === 4 ? 'half' : 'third'} art={LOOK[id].art} look={LOOK[id].look} title={name} tone={ready ? 'take' : taken ? 'taken' : 'plain'}
            spoken={`${name}. ${act}`} pending={claiming === quest.id} resting={ready && claiming !== null && claiming !== quest.id}
            onPress={ready ? () => { onClaim(quest.id); } : taken || !gate || !onGo ? undefined : () => { onGo(gate); }}
            foot={taken ? <><Glyph id="check" /><b>{t('rewards.claimed')}</b></> : ready ? <><Glyph id="crate" /><b>{act}</b></>
              : <><b className="gk-num">{t('rewards.progressCount', { have: quest.progress, need: quest.goal })}</b>{gate && onGo && <Glyph id="next" />}</>}>
            <CostLine cost={{ alloy: quest.alloy, crystal: quest.crystal, deuterium: quest.deuterium }} />
            {quest.honor > 0 && <span className="dq__honor gk-num"><Glyph id="star" />{honorScore(quest.honor)} {t('leaderboard.honorTitle')}</span>}
            <ProgressBar value={quest.progress} max={quest.goal} segments={quest.goal} />
          </BayCard>
        </li>;
      })}
    </ul>
    <InfoPeek about={t('rewards.daily.about')} fact={<span className="dq__fact gk-num"><Glyph id="clock" />{t('rewards.daily.resets', { time: roughDuration(left) })}</span>} rule={<p className="gk-copy">{t(baseGame ? 'rewards.daily.jobsRule' : 'rewards.daily.rule')}</p>} />
  </section>;
}
