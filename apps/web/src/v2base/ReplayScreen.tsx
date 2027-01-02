import { useQuery } from '@tanstack/react-query';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import { useSkins } from '../api/queries.js';
import type { RaidSkins, ReplayView } from '../api/v2Schemas.js';
import { BattleResult, GameButton } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud } from './BattleHud.js';
import type { SceneItem } from './baseView.js';
import { endBattle, type LiveRaid } from './liveRaid.js';
import { replayAgain, replayOf } from './replay.js';
import { leavingOf, useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { MEYDAN, battleResult, fieldToWorld } from '@astera/rules/siege2d';
import { BattleBanners } from './battleMoments.js';
import { useBattleShot, useLiftoffShot } from './battleShot.js';
import { battleForce, fieldFrame, raidPose } from './battleView.js';
import type { Focus } from './CameraRig.js';
import type { SideSkins } from './Hulls.js';
import { momentWords } from './momentWords.js';
import { landOf } from './motherShip.js';
import { attackWon, outcomeOf, starFillsOf } from './outcome.js';
import { findMoment, momentFrame, openMoment, slowAt, underMark, type Moment, type Team } from './replayMoment.js';
import { ScenePending } from './sceneReady.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';
import { usePowerCut } from './usePowerCut.js';

/**
 * WATCHING A RAID AGAIN (notebook §10.7, step 4.8; plan §4.3 rule 8; owner 2026-12-04, P3). The stored battle plays
 * on the base in the battle screen's own look: the way out and a speed key (1×, 2×, 4×) on its row; at its end the
 * kit's battle result. A raid from an older engine shows only the result (its inputs would not fight the same way).
 * It opens at its start or four seconds before its breaking moment (v2 growth phase 5, `replayMoment.ts`), which plays at
 * half speed with its ships marked; two keys go to either again.
 */
const SPEEDS = ['1', '2', '4'] as const;
type Speed = (typeof SPEEDS)[number];
/** The speed key's next step, round again after the last. */
export const nextSpeed = (speed: Speed): Speed => SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? '1';

export type ReplayFrom = 'START' | 'MOMENT';

/** What a replay is made from, wherever it was kept. */
export interface ReplayBattle {
  /** The battle at its start, a new one each time; null: an older engine fought it. */
  make: () => LiveRaid | null;
  /** The tick it was really over at (it may have been given up); null: not known, or still being fought. */
  end: number | null;
  result: { stars?: number | undefined; percent?: number | undefined; won?: boolean | undefined; commandCenterDestroyed?: boolean | undefined; ccDamagePct?: number | undefined } | null;
  target?: string | undefined;
  skins?: RaidSkins | SideSkins | undefined;
}

const stored = (raidId: string, replay: ReplayView): ReplayBattle => ({
  make: () => replayOf(raidId, replay), end: replay.result?.ticks ?? null, result: replay.result, target: replay.targetName, skins: replay.skins,
});

/** The battle just fought on this phone, as a replay: no call, so one with nothing at stake has its moment too. */
export const foughtAgain = (live: LiveRaid, told: Pick<ReplayBattle, 'result' | 'target' | 'skins'>): ReplayBattle => ({ ...told, make: () => replayAgain(live), end: live.battle?.tick ?? null });

export function ReplayScreen({ raidId, mock = false, from = 'START', viewer = null, onClose }: {
  raidId: string;
  /** A battle with nothing at stake (C3): stored apart, the same picture. */
  mock?: boolean;
  from?: ReplayFrom;
  /** Whose battle it was to the one watching; null, someone else's. */
  viewer?: Team | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const replay = useQuery({ queryKey: ['v2', mock ? 'mock-replay' : 'replay', raidId], queryFn: () => (mock ? api.v2MockReplay(raidId) : api.v2Replay(raidId)), staleTime: Infinity });
  // Beside the rocket flies the raider's own flag; whose another raider flew the replay does not say.
  const clanFlag = useSkins().data?.clanFlagId ?? null;
  const home = t(mock ? 'base2.mock.back' : 'base2.live.home');
  const battle = useMemo(() => replay.data && stored(raidId, replay.data), [raidId, replay.data]);
  if (!battle) {
    if (!replay.isError) return <LoadingScreen caption={t('base2.log.replay')} />;
    return (
      <div className="v2-base v2-base--message">
        <GameButton tone="action" glyph="back" onPress={onClose}>{home}</GameButton>
      </div>
    );
  }
  return <ReplayStage battle={battle} from={from} viewer={viewer} clanFlag={viewer === 'ATTACK' ? clanFlag : null} home={home} onClose={onClose} />;
}

/** One playing of the battle: what it opened on and what is drawn from it. */
interface Run { n: number; live: LiveRaid; from: ReplayFrom; moment: Moment | null; focus: Focus; motion: SiegeMotion; meter: ForceMeter }

/** What the replay's own rows cover before they are laid out: the clock and the moment's line above, the keys and the way out below. */
const CLEAR = { top: 90, bottom: 120 };

/** The camera starts over the field the attack came from, wide enough for both fleets; then it is the viewer's. */
function overField(live: LiveRaid): Focus {
  const frame = live.battle && fieldFrame(live.battle, { width: window.innerWidth, height: window.innerHeight });
  if (frame) return { x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom };
  const at = fieldToWorld(live.side, MEYDAN.width / 2, MEYDAN.depth / 2);
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: zoomRange(window.innerWidth, window.innerHeight).min };
}

export function ReplayStage({ battle: given, from, viewer, clanFlag = null, home, onClose }: { battle: ReplayBattle; from: ReplayFrom; viewer: Team | null; clanFlag?: string | null; home: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [speed, setSpeed] = useState<Speed>('1');
  const [, setFrame] = useState(0);
  const [done, setDone] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [old, setOld] = useState(false);
  const [busy, setBusy] = useState(true);
  const [warm, setWarm] = useState(false);
  const warmed = useCallback(() => { setWarm(true); }, []);
  const [liftoff, setLiftoff] = useState<Focus | null>(null);
  /** The battle's breaking moment; undefined until it has been looked for. */
  const found = useRef<Moment | null | undefined>(undefined);
  const work = useRef<AbortController | null>(null);
  const open = useCallback(async (at: ReplayFrom) => {
    work.current?.abort();
    const stop = (work.current = new AbortController()).signal;
    const make = (): LiveRaid => {
      const made = given.make();
      if (!made) throw new Error('an older engine fought this battle');
      return made;
    };
    if (!given.make()) { setOld(true); setBusy(false); return; }
    setBusy(true);
    if (found.current === undefined) {
      // A battle whose end is not known yet may still turn: it has no moment.
      const moment = given.result === null ? null : await findMoment(make, { team: viewer ?? 'ATTACK', won: attackWon(given.result), end: given.end }, stop);
      if (stop.aborted) return;
      found.current = moment;
    }
    const moment = at === 'MOMENT' ? found.current : null;
    const live = moment ? await openMoment(make, moment, stop) : make();
    if (!live || stop.aborted) return;
    const size = { width: window.innerWidth, height: window.innerHeight };
    setRun((was) => ({ n: (was?.n ?? 0) + 1, live, from: at, moment, focus: moment ? momentFrame(moment, live, size, CLEAR) : overField(live), motion: new SiegeMotion(), meter: new ForceMeter() }));
    setDone(false);
    setLiftoff(null);
    setBusy(false);
  }, [given, viewer]);
  useEffect(() => {
    void open(from);
    return () => { work.current?.abort(); };
  }, [open, from]);

  const live = run?.live ?? null;
  const siege = live?.siege ?? null;
  const battle = live?.battle ?? null;
  const leaving = leavingOf(live);
  const held = useLiftoffHold(done, leaving);
  // At the end the camera goes to the rocket lifting off, as it did in the battle.
  useLiftoffShot(done && leaving !== null, useBattleShot(useCallback(() => live, [live]), setLiftoff));
  const move = useMemo(() => {
    const of = run?.motion.of(siege);
    return of && ((item: SceneItem, seconds: number) => of(item, seconds, performance.now()));
  }, [run, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const lights = usePowerCut(siege);
  const items = useMemo(() => (live ? fieldItems(live.layout, siege, live.silenced) : []), [live, siege, fieldState]);
  const moment = run?.moment ?? null;
  const told = useRef('');
  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (!live || !battle) return;
    // Given up there: what the fleet would have met after it never was.
    if (!battle.finished && given.end !== null && battle.tick >= given.end) endBattle(live);
    if (battle.finished) setDone(true);
    const part = moment ? `${String(underMark(moment, battle.tick))}${String(slowAt(moment, battle.tick))}` : '';
    if (part !== told.current || moments.some((m) => m.kind === 'FALL') || battle.tick % 8 === 0) setFrame((n) => n + 1);
    told.current = part;
  }, [live, battle, moment, given.end]);
  // A battle with no base behind the field has no score: its row keeps only the way out and the speed.
  const fieldOnly = battle?.fieldOnly === true;
  const score = siege && !fieldOnly ? liveScore(siege) : null;
  const force = battle && run ? run.meter.observe(battleForce(battle)) : null;
  const r = given.result;
  const stars = r?.stars ?? score?.stars ?? 0;
  const pirates = r?.won !== undefined;
  const covered = busy || !warm;
  const pace = covered ? 0 : done ? 1 : Number(speed) * (moment && battle && slowAt(moment, battle.tick) ? 0.5 : 1);

  return (
    <div className="v2-base">
      {run && (
        <BaseScene items={items} live={lights} {...(move ? { motion: move } : {})} focus={liftoff ?? run.focus} pose={raidPose(live)} reach={FIELD_REACH} landAt={landOf(live)} awake={!busy} onWarm={warmed}>
          {!held && (
            <Suspense fallback={<ScenePending />}>
              <SiegeLayer key={run.n} motion={run.motion} live={run.live} wound={moment !== null} moment={moment} speed={pace} onFrame={onFrame} clanFlag={clanFlag} {...(given.skins ? { skins: given.skins } : {})} />
            </Suspense>
          )}
        </BaseScene>
      )}
      {!old && <LoadingScreen caption={t('base2.log.replay')} visible={run === null || covered} />}
      {(score ?? fieldOnly) && !done && (
        <BattleHud tray={[]} selected={null} onSelect={() => undefined} word={null} hint={null} haul={null} score={score} force={force}
          clock={{ label: t('base2.log.replay'), value: score ? countdown(score.secondsLeft * 1000) : '' }}
          out={{ label: t('base2.log.leave'), ask: false, onOut: onClose }}
          extra={(
            <GameButton size="sm" tone="steel" onPress={() => { setSpeed(nextSpeed); }} spoken={`${t('base2.log.speed')} ${speed}×`}>
              {`${speed}×`}
            </GameButton>
          )} />
      )}
      {run && !done && found.current && (
        <>
          <div role="status">
            {moment && battle && underMark(moment, battle.tick) && <p className="v2-replay__line">{momentWords(moment.moment, viewer, t)}</p>}
          </div>
          <div className="v2-replay__keys">
            <GameButton size="sm" tone="steel" glyph="target" onPress={() => { void open('MOMENT'); }}>{t('base2.log.moment.key')}</GameButton>
            <GameButton size="sm" tone="steel" glyph="refresh" onPress={() => { void open('START'); }}>{t('base2.log.moment.start')}</GameButton>
          </div>
        </>
      )}
      {run && !held && <BattleBanners key={run.n} opening={null} score={score} />}
      {(held || old) && (() => {
        const fought = battle ? battleResult(battle) : null;
        const pct = r?.percent ?? score?.percent ?? 0;
        const fills = starFillsOf(outcomeOf({
          stars,
          percent: pct,
          commandCenterDestroyed: r?.commandCenterDestroyed ?? fought?.commandCenterDestroyed,
          ccDamagePct: r?.ccDamagePct ?? fought?.ccDamagePct,
        }));
        return (
          <BattleResult tone={(r ? attackWon(r) : stars > 0) ? 'win' : 'loss'} title={t('base2.log.replay')}
            {...(pirates ? {} : { stars, starFills: fills, starsLabel: t('base2.live.starsOf', { stars }) })}
            detail={[given.target, pirates ? t(attackWon(r) ? 'base2.pirate.wonHow' : 'base2.pirate.lostHow') : t('base2.live.destroyed', { percent: pct })].filter(Boolean).join(' · ')} rows={[]}
            {...(old ? { note: t('base2.log.oldEngine') } : {})}
            action={{ label: home, onPress: onClose }} />
        );
      })()}
    </div>
  );
}
