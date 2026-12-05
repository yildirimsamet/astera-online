import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CapsuleType, ShipType, StoredResource } from '@astera/rules/base2d';
import { splitCommands } from '@astera/rules/siege2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { RaidView } from '../api/v2Schemas.js';
import { ContextCard, GameButton } from '../game-ui/index.js';
import { ArrivalCurtain } from './sceneReady.js';
import { serverNow } from '../lib/clock.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud } from './BattleHud.js';
import type { SceneItem } from './baseView.js';
import { roomOf } from './hudModel.js';
import {
  beginBattle, capsuleTrayOf, commitRefused, endBattle, scoutSession, selectCapsule, selectShip, takeOutbox, trayOf, type LiveRaid,
} from './liveRaid.js';
import { fleetReport, outcomeOf } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { raidShowsTrophies } from './raidModel.js';
import { RedZone } from './FlatMarks.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { useDrops } from './useDrops.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, forceLeft, holdReached, liveLoot, liveScore, type SiegeMoment } from './siegeView.js';
import type { Refusal } from './useBaseCommand.js';

/**
 * THE LIVE RAID (notebook §10.7, step 4.7b; plan §4.3). Scout the base (30 s, 15 s grace), choose
 * a ship from the tray and tap the field outside the red: the first drop commits and the battle's
 * three minutes start. Drops go to the server every 2 s (a word every 10 s keeps the battle open);
 * the end is the server's result: stars, destruction, loot and trophies.
 */
type Phase = 'LOADING' | 'SCOUT' | 'COMMITTING' | 'LIVE' | 'SETTLING' | 'RESULT' | 'GONE';
const SCOUT_S = 30;
const SCOUT_GRACE_S = 45;
const CHECKPOINT_MS = 2000;
const HEARTBEAT_MS = 10_000;

const codeOf = (error: unknown): string => (error instanceof ApiError ? error.code : 'NETWORK');

export function LiveRaidScreen({ raid, onRefused, onDone }: { raid: RaidView; onRefused: (r: Refusal) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const live = useRef<LiveRaid | null>(null);
  const started = useRef(false);
  const lastSent = useRef(0);
  const scoutAt = useRef(0);
  /** When the curtain parted: the shown scout time starts here (the server's window, from `scoutAt`, is longer). */
  const seenAt = useRef(0);
  const [phase, setPhase] = useState<Phase>('LOADING');
  // The battle's picture stays while the cargo rocket lifts off; the end screen comes after.
  const lifted = useLiftoffHold(phase === 'SETTLING' || phase === 'RESULT');
  const [, setFrame] = useState(0);
  const [result, setResult] = useState<RaidView | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const seen = useCallback(() => { seenAt.current = Date.now(); setClock(seenAt.current); }, []);
  const redraw = useCallback(() => { setFrame((n) => n + 1); }, []);
  const lastDraw = useRef(0);

  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: keys.v2Raids });
    void client.invalidateQueries({ queryKey: keys.v2Base });
  }, [client]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.v2ScoutRaid(raid.id).then((view) => {
      if (!view.base) {
        setGone(t(view.aborted === 'SHIELDED' ? 'base2.live.shielded' : view.aborted === 'RESTING' ? 'base2.live.resting' : 'base2.live.expired'));
        setPhase('GONE');
        refresh();
        return;
      }
      live.current = scoutSession({ raidId: raid.id, layout: view.base.layout, fleet: raid.fleet ?? [], ...(raid.capsules ? { capsules: raid.capsules } : {}), offer: view.base.loot, ...(view.base.hold ? { hold: view.base.hold } : {}), silenced: view.base.silenced });
      const first = trayOf(live.current)[0];
      if (first) selectShip(live.current, first.ship);
      scoutAt.current = Date.now();
      setPhase('SCOUT');
    }).catch((error: unknown) => {
      onRefused({ code: codeOf(error) });
      refresh();
      onDone();
    });
  }, [api, raid.id, raid.fleet, raid.capsules, t, refresh, onRefused, onDone]);

  useEffect(() => {
    const timer = window.setInterval(() => { setClock(Date.now()); }, 500);
    return () => { window.clearInterval(timer); };
  }, []);

  const finish = useCallback(async () => {
    const s = live.current;
    if (!s || phase === 'SETTLING' || phase === 'RESULT') return;
    setPhase('SETTLING');
    const end = endBattle(s);
    try {
      setResult(await api.v2FinishRaid(raid.id, end));
    } catch {
      setResult((await api.v2Raids().catch(() => [])).find((r) => r.id === raid.id) ?? null);
    }
    setPhase('RESULT');
    playSound('rankup');
    refresh();
  }, [api, raid.id, phase, refresh]);

  useEffect(() => {
    if (phase !== 'LIVE') return;
    lastSent.current = Date.now();
    const timer = window.setInterval(() => {
      const s = live.current;
      if (!s) return;
      const drops = takeOutbox(s);
      if (drops.length === 0 && Date.now() - lastSent.current < HEARTBEAT_MS) return;
      lastSent.current = Date.now();
      api.v2CheckpointRaid(raid.id, drops).catch((error: unknown) => {
        onRefused({ code: codeOf(error) });
        void finish();
      });
    }, CHECKPOINT_MS);
    return () => { window.clearInterval(timer); };
  }, [phase, api, raid.id, onRefused, finish]);

  const scoutLeft = seenAt.current === 0 ? SCOUT_S : Math.max(0, SCOUT_S - Math.floor((clock - seenAt.current) / 1000));
  useEffect(() => {
    if (phase !== 'SCOUT' || clock - scoutAt.current < SCOUT_GRACE_S * 1000) return;
    setGone(t('base2.live.expired'));
    setPhase('GONE');
    refresh();
  }, [phase, clock, t, refresh]);

  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    const s = live.current;
    if (s?.siege?.finished) { void finish(); return; }
    const now = performance.now();
    if (moments.some((m) => m.kind === 'FALL') || now - lastDraw.current > 250) {
      lastDraw.current = now;
      redraw();
    }
  }, [finish, redraw]);

  const open = phase === 'SCOUT' || phase === 'COMMITTING' || phase === 'LIVE';
  const { drop, word, say, red } = useDrops(() => (open ? live.current : null), (answer) => {
    redraw();
    const s = live.current;
    if (!answer.commit || !s) return;
    setPhase('COMMITTING');
    api.v2CommitRaid(raid.id, [answer.commit]).then((battle) => {
      beginBattle(s, { seed: battle.seed, layout: battle.base.layout, garrisons: battle.base.garrisons, loot: battle.base.loot, ...(battle.base.hold ? { hold: battle.base.hold } : {}), silenced: battle.base.silenced, ...(battle.base.boosts ? { boosts: battle.base.boosts } : {}) });
      setPhase('LIVE');
    }).catch((error: unknown) => {
      commitRefused(s);
      setPhase('SCOUT');
      say(codeOf(error));
    });
  });

  const base = useQuery({ queryKey: keys.v2Base, queryFn: () => api.v2Base() }).data;
  const room = base && roomOf(base, serverNow());
  const s = live.current;
  const layout = s?.layout;
  const siege = s?.siege ?? null;
  // The siege changes in place: `frame` (a few times a second, and at every fall) re-reads it.
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const meter = useMemo(() => new ForceMeter(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const silenced = s?.silenced ?? false;
  const items = useMemo(() => (layout ? fieldItems(layout, siege, silenced) : []), [layout, siege, fieldState, silenced]);
  // The cargo rocket is full: said once, the first time a resource reaches its hold (owner 2026-12-04, L10).
  const hold = s?.hold ?? null;
  const filled = siege !== null && s?.loot && hold ? holdReached(liveLoot(siege, s.loot), hold) : false;
  const [cargoWord, setCargoWord] = useState<{ id: number; text: string } | null>(null);
  const toldFull = useRef(false);
  useEffect(() => {
    if (!filled || toldFull.current) return;
    toldFull.current = true;
    setCargoWord({ id: 1_000_000, text: t('base2.live.cargoFull') });
    const quiet = window.setTimeout(() => { setCargoWord(null); }, 2500);
    return () => { window.clearTimeout(quiet); };
  }, [filled, t]);
  if (phase === 'LOADING') return <LoadingScreen caption={t('base2.live.scout')} />;
  const score = s?.siege ? liveScore(s.siege) : null;
  const force = s?.siege ? meter.observe(forceLeft(s.siege, trayOf(s))) : null;
  const carried = (amounts: Record<StoredResource, number>) => (hold ? { ALLOY: Math.min(amounts.ALLOY, hold.ALLOY), CRYSTAL: Math.min(amounts.CRYSTAL, hold.CRYSTAL), DEUTERIUM: Math.min(amounts.DEUTERIUM, hold.DEUTERIUM) } : amounts);
  const loot = !s || phase === 'RESULT' || phase === 'GONE' ? null : s.siege && s.loot ? liveLoot(s.siege, s.loot, hold ?? undefined) : s.offer && carried(s.offer);
  const choose = (ship: ShipType) => { if (s) { selectShip(s, ship); redraw(); } };
  const chooseCapsule = (capsule: CapsuleType) => { if (s) { selectCapsule(s, capsule); redraw(); } };
  const retreat = () => {
    api.v2AbortRaid(raid.id).catch((error: unknown) => { onRefused({ code: codeOf(error) }); }).finally(() => { refresh(); onDone(); });
  };

  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} hands={{ tap: drop, stream: drop }}>
        {s && ((phase === 'SCOUT' && s.selected !== null) || (open && red && s.selectedCapsule === null)) && <RedZone mask={s.mask} />}
        {s && (open || ((phase === 'SETTLING' || phase === 'RESULT') && !lifted)) && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={s} onFrame={onFrame} />
          </Suspense>
        )}
      </BaseScene>
      {s && open && (
        <BattleHud tray={trayOf(s)} selected={s.selected} onSelect={choose}
          capsules={capsuleTrayOf(s)} selectedCapsule={s.selectedCapsule} onSelectCapsule={chooseCapsule} word={cargoWord ?? word}
          clock={{ label: t(phase === 'SCOUT' ? 'base2.live.starts' : 'base2.live.ends'),
            value: phase === 'SCOUT' ? countdown(scoutLeft * 1000) : score ? countdown(score.secondsLeft * 1000) : '…' }}
          score={score} force={force} haul={loot ? { title: t(s.siege ? (hold ? 'base2.live.cargo' : 'base2.live.loot') : 'base2.live.offer'), amounts: loot } : null}
          hint={phase === 'SCOUT' && s.silenced ? t('base2.live.silenced') : null}
          out={phase === 'SCOUT' ? { label: t('base2.live.retreat'), ask: false, onOut: retreat }
            : phase === 'LIVE' ? { label: t('base2.live.end'), ask: true, onOut: () => { void finish(); } } : null} />
      )}
      <ArrivalCurtain onReady={seen} />
      {phase === 'RESULT' && lifted && result?.result && <RaidEnd outcome={outcomeOf(result.result)} trophies={raidShowsTrophies(raid)} fleet={s ? fleetReport(s.fleet, splitCommands(s.drops).ships, result.result.survivors ?? s.fleet) : []}
        room={room} full={filled} homeMs={result.result.homeAt === undefined ? undefined : Math.max(0, Date.parse(result.result.homeAt) - serverNow())} onDone={onDone} />}
      {(phase === 'SETTLING' || phase === 'GONE' || (phase === 'RESULT' && !result?.result)) && (
        <div className="v2-base__card">
          <Outcome phase={phase} target={raid.opponent} gone={gone} onDone={onDone} />
        </div>
      )}
    </div>
  );
}

function Outcome({ phase, target, gone, onDone }: { phase: Phase; target: string; gone: string | null; onDone: () => void }) {
  const { t } = useTranslation();
  return (
    <ContextCard tone="hostile" glyph="attack"
      eyebrow={phase === 'GONE' ? target : phase === 'SETTLING' ? t('base2.live.settling') : t('base2.live.defeat')}
      onDismiss={onDone} dismissLabel={t('base2.live.home')}
      actions={<GameButton tone="action" heavy glyph="home" disabledReason={phase === 'SETTLING' ? t('base2.live.settling') : null} onPress={onDone}>{t('base2.live.home')}</GameButton>}>
      {gone && <p>{gone}</p>}
    </ContextCard>
  );
}
