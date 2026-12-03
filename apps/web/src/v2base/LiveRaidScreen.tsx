import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShipType } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { RaidView } from '../api/v2Schemas.js';
import { ContextCard, CostLine, GameButton, StatusChip, UnitBay } from '../game-ui/index.js';
import { ArrivalCurtain } from './sceneReady.js';
import { haptic } from '../lib/haptics.js';
import { full } from '../lib/format.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import type { SceneItem } from './baseView.js';
import {
  beginBattle, commitRefused, dropAt, endBattle, scoutSession, selectShip, takeOutbox, trayOf, type LiveRaid,
} from './liveRaid.js';
import { shipArt } from './kitModels.js';
import { outcomeOf } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { RedZone, SiegeLayer } from './SiegeLayer.js';
import { SiegeMotion, fieldItems, fieldKey, liveLoot, liveScore, type SiegeMoment } from './siegeView.js';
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
  const [, setFrame] = useState(0);
  const [result, setResult] = useState<RaidView | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const seen = useCallback(() => { seenAt.current = Date.now(); setClock(seenAt.current); }, []);
  /** CoC: the red zone shows while choosing the first drop, and flashes when a drop lands in it. */
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => { setFlash(false); }, 1500);
    return () => { clearTimeout(id); };
  }, [flash]);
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
        setGone(t(view.aborted === 'SHIELDED' ? 'base2.live.shielded' : 'base2.live.expired'));
        setPhase('GONE');
        refresh();
        return;
      }
      live.current = scoutSession({ raidId: raid.id, layout: view.base.layout, fleet: raid.fleet ?? [], offer: view.base.loot });
      scoutAt.current = Date.now();
      setPhase('SCOUT');
    }).catch((error: unknown) => {
      onRefused({ code: codeOf(error) });
      refresh();
      onDone();
    });
  }, [api, raid.id, raid.fleet, t, refresh, onRefused, onDone]);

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
      if (moments.some((m) => m.kind === 'FALL')) haptic('tap');
      redraw();
    }
  }, [finish, redraw]);

  const tap = ({ tx, ty }: { tx: number; ty: number }) => {
    const s = live.current;
    if (!s || (phase !== 'SCOUT' && phase !== 'LIVE')) return;
    const answer = dropAt(s, tx + 0.5, ty + 0.5);
    if (!answer.ok) { setFlash(true); onRefused({ code: answer.code }); return; }
    playSound('launch');
    haptic('tap');
    redraw();
    if (!answer.commit) return;
    setPhase('COMMITTING');
    api.v2CommitRaid(raid.id, [answer.commit]).then((battle) => {
      beginBattle(s, { seed: battle.seed, layout: battle.base.layout, garrisons: battle.base.garrisons, loot: battle.base.loot });
      setPhase('LIVE');
    }).catch((error: unknown) => {
      commitRefused(s);
      setPhase('SCOUT');
      onRefused({ code: codeOf(error) });
    });
  };

  const s = live.current;
  const layout = s?.layout;
  const siege = s?.siege ?? null;
  // The siege changes in place: `frame` (a few times a second, and at every fall) re-reads it.
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const items = useMemo(() => (layout ? fieldItems(layout, siege) : []), [layout, siege, fieldState]);
  if (phase === 'LOADING') return <LoadingScreen caption={t('base2.live.scout')} />;
  const score = s?.siege ? liveScore(s.siege) : null;
  const loot = !s || phase === 'RESULT' || phase === 'GONE' ? null : s.siege && s.loot ? liveLoot(s.siege, s.loot) : s.offer;
  const choose = (ship: ShipType) => { if (s) { selectShip(s, ship); redraw(); } };

  return (
    <div className="v2-shell">
      <BaseScene items={items} motion={move} onTapTile={tap} edgeTaps>
        {s && ((phase === 'SCOUT' && s.selected !== null) || (phase === 'LIVE' && flash)) && <RedZone mask={s.mask} />}
        {s?.siege && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={s} onFrame={onFrame} />
          </Suspense>
        )}
      </BaseScene>
      <div className="v2-shell__chips">
        <StatusChip glyph="attack" tone="hostile" label={t(phase === 'SCOUT' ? 'base2.live.scout' : 'base2.live.battle')}
          value={phase === 'SCOUT' ? countdown(scoutLeft * 1000) : score ? countdown(score.secondsLeft * 1000) : '…'} />
        {score && <StatusChip glyph="star" tone="info" label={t('base2.live.destroyed', { percent: score.percent })}
          value={`${'★'.repeat(score.stars)}${'☆'.repeat(3 - score.stars)} ${String(score.percent)}%`} />}
      </div>
      {loot && (
        <div className="v2-live__loot gk-well">
          <span className="gk-label">{t(s?.siege ? 'base2.live.loot' : 'base2.live.offer')}</span>
          <CostLine cost={{ alloy: loot.ALLOY, crystal: loot.CRYSTAL, deuterium: loot.DEUTERIUM }} />
        </div>
      )}
      {phase === 'SCOUT' && <p className="v2-live__hint gk-label">{t('base2.live.scoutHint')}</p>}
      {s && (phase === 'SCOUT' || phase === 'COMMITTING' || phase === 'LIVE') && (
        <div className="v2-live__tray">
          <div className="v2-live__bays">
            {trayOf(s).map((b) => (
              <UnitBay key={b.ship} name={t(`base2.ships.${b.ship}`)} art={shipArt(b.ship)} multiplier={null}
                home={s.fleet.filter((f) => f.ship === b.ship).length} chosen={b.left} selected={s.selected === b.ship}
                onSelect={() => { choose(b.ship); }} />
            ))}
          </div>
          {phase === 'SCOUT' ? (
            <GameButton tone="ghost" glyph="back" onPress={() => {
              api.v2AbortRaid(raid.id).catch((error: unknown) => { onRefused({ code: codeOf(error) }); }).finally(() => { refresh(); onDone(); });
            }}>{t('base2.live.retreat')}</GameButton>
          ) : (
            <GameButton tone="danger" glyph="close" disabledReason={phase === 'COMMITTING' ? t('base2.live.committing') : null}
              onPress={() => { void finish(); }}>{t('base2.live.end')}</GameButton>
          )}
        </div>
      )}
      <ArrivalCurtain onReady={seen} />
      {phase === 'RESULT' && result?.result && <RaidEnd outcome={outcomeOf(result.result)} onDone={onDone} />}
      {(phase === 'SETTLING' || phase === 'GONE' || (phase === 'RESULT' && !result?.result)) && (
        <div className="v2-shell__card">
          <Outcome phase={phase} result={result} gone={gone} onDone={onDone} />
        </div>
      )}
    </div>
  );
}

function Outcome({ phase, result, gone, onDone }: { phase: Phase; result: RaidView | null; gone: string | null; onDone: () => void }) {
  const { t } = useTranslation();
  const r = result?.result ?? null;
  const stars = r?.stars ?? 0;
  const loot = r?.loot;
  return (
    <ContextCard tone={stars > 0 ? 'self' : 'hostile'} glyph="attack"
      eyebrow={phase === 'GONE' ? t('base2.raid.title') : phase === 'SETTLING' ? t('base2.live.settling') : t(stars > 0 ? 'base2.live.victory' : 'base2.live.defeat')}
      {...(r ? { title: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} · ${t('base2.live.destroyed', { percent: r.percent ?? 0 })}` } : {})}
      onDismiss={onDone} dismissLabel={t('base2.live.home')}
      actions={<GameButton tone="action" heavy glyph="home" disabledReason={phase === 'SETTLING' ? t('base2.live.settling') : null} onPress={onDone}>{t('base2.live.home')}</GameButton>}>
      {gone && <p>{gone}</p>}
      {loot && (
        <div className="grid gap-1">
          <span className="gk-label">{t('base2.live.loot')}</span>
          <CostLine cost={{ alloy: loot.ALLOY, crystal: loot.CRYSTAL, deuterium: loot.DEUTERIUM }} />
        </div>
      )}
      {r?.trophies !== undefined && <p className="gk-num">{t('base2.live.trophies', { value: `${r.trophies >= 0 ? '+' : ''}${full(r.trophies)}` })}</p>}
    </ContextCard>
  );
}
