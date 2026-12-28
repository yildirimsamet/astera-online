import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CapsuleType, ShipType } from '@astera/rules/base2d';
import { MEYDAN, SCOUT_WINDOW_S, fieldToWorld, type BaseSide } from '@astera/rules/siege2d';
import { useApi } from '../api/context.js';
import { useSkins } from '../api/queries.js';
import type { RaidSkins, RaidView } from '../api/v2Schemas.js';
import { ContextCard, GameButton, nextWordId } from '../game-ui/index.js';
import { ArrivalCurtain, ScenePending } from './sceneReady.js';
import { serverNow } from '../lib/clock.js';
import { useV2Base } from './baseQuery.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud, fieldPick, scoutHud } from './BattleHud.js';
import { battleForce, raidPose, askFocus, scoreShown } from './battleView.js';
import { BattleBanners, useSiegeOpening } from './battleMoments.js';
import { useBattleShot, useLiftoffShot } from './battleShot.js';
import { raidDoor, type BattleDoor } from './battleDoor.js';
import type { SceneItem } from './baseView.js';
import type { Focus } from './CameraRig.js';
import { roomOf, treeNow } from './hudModel.js';
import {
  cancelSide, capsuleTrayOf, cardsLocked, checkpointFailed, chooseType, commitPlan, commitRefused, confirmSide, endBattle, fleetTray, heroAbilityStatus, openBattle, quitsEarly, scoutLeft,
  selectCapsule, takeOutbox, triggerHeroAbility, type LiveRaid,
} from './liveRaid.js';
import { shieldCost } from './ownShield.js';
import { fleetReport, outcomeOf } from './outcome.js';
import { ComebackOffer } from './ComebackOffer.js';
import { useBaseGame } from './baseGame.js';
import { wonField } from './clip.js';
import { ShareOffer } from './share/ShareOffer.js';
import { RaidEnd } from './RaidEnd.js';
import { deedsOf, storyOf } from './fieldStory.js';
import { raidShowsTrophies } from './raidModel.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { OwnSkins } from './shipSkin.js';
import { BattleDropProjector, FormationDragGhost, useFormationCardDrag, type ScreenToTile } from './formationDrag.js';
import { useBattleTouch } from './useBattleTouch.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, cargoFill, fieldItems, fieldKey, hauled, holdReached, liveLoot, liveScore, type SiegeMoment } from './siegeView.js';
import { refusalOf, type Refusal } from './useBaseCommand.js';
import { ChallengeStanding } from './ChallengeStanding.js';
import { raidMusic, useBattleMusic } from '../lib/battleMusic.js';

/**
 * THE LIVE RAID (meydan plan 2026-12-06). Scouting the base the attacker picks the side to come in from (a tap on its
 * field), a formation, and drags any ship to another place; "attack" sends the plan and the battle's three minutes
 * start: the fleets meet on the field (the camera frames both, then is the player's), the winners fly into the base.
 * In the siege a tap chooses ships (or their card the whole type) and a tap on a building sends them there; capsules
 * go on the field or the base. Orders go to the server every 2 s; the end is the server's result.
 */
type Phase = 'LOADING' | 'SCOUT' | 'COMMITTING' | 'LIVE' | 'SETTLING' | 'RESULT' | 'GONE';
const CHECKPOINT_MS = 2000;
const HEARTBEAT_MS = 10_000;

/** Choosing the field: the camera over the base, pulled back till all four fields' marks show (owner 2026-12-07). */
const overBase = (): Focus => ({ x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min });

/** The camera over a side's field: `deep` field tiles out from the base, at the widest view. */
function overField(side: BaseSide, deep: number): Focus {
  const at = fieldToWorld(side, MEYDAN.width / 2, deep);
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: zoomRange(window.innerWidth, window.innerHeight).min };
}

export function LiveRaidScreen({ raid, ...rest }: { raid: RaidView; onRefused: (r: Refusal) => void; onDone: () => void; onRefit?: (() => void) | undefined }) {
  const api = useApi();
  const door = useMemo(() => raidDoor(api, raid), [api, raid]);
  return <BattleScreen door={door} {...rest} />;
}

/** The battle itself, whichever door it came in by (C3). */
export function BattleScreen({ door, onRefused, onDone, onRefit }: { door: BattleDoor; onRefused: (r: Refusal) => void; onDone: () => void; onRefit?: (() => void) | undefined }) {
  const { raid } = door;
  // The dust parts once the scene's shaders are compiled behind it (optimisation 2026-12-18, `SceneShaders`).
  const [warm, setWarm] = useState(false);
  const warmed = useCallback(() => { setWarm(true); }, []);
  const { t } = useTranslation();
  const client = useQueryClient();
  const game = useBaseGame();
  /** The battle is being shared: its scene is given up for the film's own, a phone holds one. */
  const [filmed, setFilmed] = useState(false);
  const clanFlag = useSkins().data?.clanFlagId ?? null;
  const live = useRef<LiveRaid | null>(null);
  const started = useRef(false);
  const lastSent = useRef(0);
  /** One checkpoint on the wire at a time: a failed one puts its commands back in order. */
  const sending = useRef(false);
  const scoutAt = useRef(0);
  /** When the curtain parted: the shown scout time starts here (the server's window, from `scoutAt`, is longer). */
  const seenAt = useRef(0);
  const [phase, setPhase] = useState<Phase>('LOADING');
  // The battle's picture stays while the cargo rocket lifts off (it came down if the fleet won the field); the end screen comes after.
  const over = phase === 'SETTLING' || phase === 'RESULT';
  const rocket = (live.current?.battle?.siegeAt ?? -1) >= 0;
  const lifted = useLiftoffHold(over, rocket);
  // The line-up has its score, the fight its own (owner 2026-12-21).
  useBattleMusic(raidMusic(phase));
  const [, setFrame] = useState(0);
  const [result, setResult] = useState<RaidView['result']>(null);
  // Each side's ship skins, as the server sent them with the scout or the battle (owner 2026-12-16); mine until then.
  const [sentSkins, setSentSkins] = useState<RaidSkins | undefined>(door.skins);
  const ownSkins = useContext(OwnSkins);
  const skins = useMemo(() => sentSkins ?? { ATTACK: ownSkins }, [sentSkins, ownSkins]);
  const [gone, setGone] = useState<string | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [focus, setFocus] = useState<Focus | null>(null);
  const [stage, setStage] = useState<{ id: number; text: string } | null>(null);
  const shoot = useBattleShot(useCallback(() => live.current, []), setFocus);
  useLiftoffShot(over && rocket, shoot);
  const { observe: watchPhase, word: opening } = useSiegeOpening(shoot);
  /** How long a scout come back to (A) had already run: its clock goes on from there, it does not start again. */
  const scoutedFor = useRef(0);
  const seen = useCallback(() => { seenAt.current = Date.now() - scoutedFor.current; setClock(Date.now()); }, []);
  const redraw = useCallback(() => { setFrame((n) => n + 1); }, []);
  const dropProjectorRef = useRef<ScreenToTile | null>(null);
  const getDragLive = useCallback(() => live.current, []);
  const formationDrag = useFormationCardDrag({
    getLive: getDragLive,
    enabled: phase === 'SCOUT' && live.current?.step === 'FORM',
    projectorRef: dropProjectorRef,
    onRedraw: redraw,
  });
  const lastDraw = useRef(0);

  const refresh = useCallback(() => {
    for (const queryKey of door.reads) void client.invalidateQueries({ queryKey });
  }, [client, door]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    door.open().then((opened) => {
      if (opened.at === 'GONE') {
        setGone(t(`base2.live.${opened.why}`));
        setPhase('GONE');
        refresh();
        return;
      }
      if (opened.skins) setSentSkins(opened.skins);
      live.current = opened.live;
      if (opened.at === 'LIVE') {
        setFocus(overField(opened.live.side, MEYDAN.depth / 2));
        setPhase('LIVE');
        return;
      }
      scoutedFor.current = opened.ranMs;
      scoutAt.current = Date.now() - opened.ranMs;
      setFocus(overBase());
      setPhase('SCOUT');
    }).catch((error: unknown) => {
      onRefused(refusalOf(error));
      refresh();
      onDone();
    });
  }, [door, t, refresh, onRefused, onDone]);

  useEffect(() => {
    const timer = window.setInterval(() => { setClock(Date.now()); }, 500);
    return () => { window.clearInterval(timer); };
  }, []);

  /**
   * How the battle ends (owner 2026-12-08: only the attacker's own end can be an early quit). END gives up here (or
   * closes a battle that played itself out); PLAY_OUT lets the server fight it to the end; READ takes the end the
   * server already settled.
   */
  const finish = useCallback(async (how: 'END' | 'PLAY_OUT' | 'READ' = 'END') => {
    const s = live.current;
    if (!s || phase === 'SETTLING' || phase === 'RESULT') return;
    setPhase('SETTLING');
    const settled = () => door.settled().catch(() => null);
    if (how === 'READ') {
      s.phase = 'OVER';
      setResult(await settled());
    } else {
      const end = endBattle(s, how === 'END');
      try {
        setResult(await door.finish(end));
      } catch {
        setResult(await settled());
      }
    }
    setPhase('RESULT');
    refresh();
  }, [door, phase, refresh]);

  useEffect(() => {
    if (phase !== 'LIVE') return;
    lastSent.current = Date.now();
    const timer = window.setInterval(() => {
      const s = live.current;
      if (!s || sending.current) return;
      const commands = takeOutbox(s);
      if (commands.length === 0 && Date.now() - lastSent.current < HEARTBEAT_MS) return;
      lastSent.current = Date.now();
      sending.current = true;
      door.checkpoint(commands).catch((error: unknown) => {
        // Never a surrender (R2 S5): a lost line sends again, a settled battle is read, a refusal plays out.
        const refusal = refusalOf(error);
        const next = checkpointFailed(s, commands, refusal.code);
        if (next === 'SETTLED') void finish('READ');
        if (next === 'PLAY_OUT') { onRefused(refusal); void finish('PLAY_OUT'); }
      }).finally(() => { sending.current = false; });
    }, CHECKPOINT_MS);
    return () => { window.clearInterval(timer); };
  }, [phase, door, onRefused, finish]);

  // The scout's clock starts when the curtain parts; each step goes on by itself at zero (owner 2026-12-06).
  const scoutMs = seenAt.current === 0 ? 0 : clock - seenAt.current;
  const step = live.current && door.timed && phase === 'SCOUT' ? scoutLeft(live.current, scoutMs) : null;
  const toLineUp = useCallback(() => {
    const s = live.current;
    if (s?.step !== 'SIDE') return;
    confirmSide(s, seenAt.current === 0 ? 0 : Date.now() - seenAt.current);
    shoot('LINE_UP');
    redraw();
  }, [redraw, shoot]);
  useEffect(() => {
    if (!door.timed || phase !== 'SCOUT' || clock - scoutAt.current < SCOUT_WINDOW_S * 1000) return;
    setGone(t(raid ? 'base2.live.expired' : 'base2.mock.expired'));
    setPhase('GONE');
    refresh();
  }, [door, raid, phase, clock, t, refresh]);

  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    const s = live.current;
    if (s?.battle?.finished) { void finish(); return; }
    // The camera is the player's on the field (owner 2026-12-09 R5); the field won, `useSiegeOpening` takes it to the base once.
    if (s?.battle) watchPhase(s.battle);
    const now = performance.now();
    if (moments.some((m) => m.kind === 'FALL' || m.kind === 'LOSS') || now - lastDraw.current > 250) {
      lastDraw.current = now;
      redraw();
    }
  }, [finish, redraw, watchPhase]);

  const open = phase === 'SCOUT' || phase === 'COMMITTING' || phase === 'LIVE';
  const { hands, word, say } = useBattleTouch(() => (open ? live.current : null), () => {
    redraw();
  });

  const attack = () => {
    const s = live.current;
    if (!s?.places.some((p) => p !== null)) return;
    const plan = commitPlan(s);
    if (!plan) return;
    setPhase('COMMITTING');
    door.commit(s, plan).then((on) => {
      live.current = on;
      if (on === s) { openBattle(s); shoot('FIELD'); }
      // A battle found already running (its start's answer was lost): the camera goes straight over it.
      else setFocus(overField(on.side, MEYDAN.depth / 2));
      playSound('launch');
      setPhase('LIVE');
      setStage({ id: nextWordId(), text: t('base2.battle.field') });
    }).catch((error: unknown) => {
      commitRefused(s);
      setPhase('SCOUT');
      say(refusalOf(error).code);
    });
  };

  useEffect(() => {
    if (!step?.due) return;
    if (live.current?.step === 'SIDE') toLineUp();
    else attack();
  });

  const base = useV2Base().data;
  const room = base && roomOf(base, serverNow());
  const s = live.current;
  const layout = s?.layout;
  // A touched field: the camera over it, its home fleet in sight (owner 2026-12-08); let go, back over the base.
  const asked = s?.phase === 'SCOUT' && s.step === 'SIDE' ? (s.asking ? s.side : 'BASE') : null;
  useEffect(() => {
    if (asked === null) return;
    const near = asked === 'BASE' || !live.current ? null : askFocus(live.current, { width: window.innerWidth });
    setFocus(asked === 'BASE' ? overBase() : near ?? overField(asked, MEYDAN.depth / 2));
  }, [asked]);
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
    setCargoWord({ id: nextWordId(), text: t('base2.live.cargoFull') });
    const quiet = window.setTimeout(() => { setCargoWord(null); }, 2500);
    return () => { window.clearTimeout(quiet); };
  }, [filled, t]);
  if (phase === 'LOADING') return <LoadingScreen caption={t('base2.live.scout')} />;
  const battle = s?.battle ?? null;
  const score = siege && s && scoreShown(s) ? liveScore(siege) : null;
  const force = battle ? meter.observe(battleForce(battle)) : null;
  // In battle the count is what comes home, Wide Hold included; before it, what of the base's own fits in the rocket.
  const tree = base && treeNow(base, serverNow());
  const loot = !s || phase === 'RESULT' || phase === 'GONE' ? null : siege && battle && s.loot ? liveLoot(siege, s.loot, hold ?? undefined, tree) : s.offer && hauled(s.offer, hold);
  // The rocket beside the haul (owner 2026-12-17): empty while scouting, then what was taken of all it could carry off.
  const most = s?.loot ? hauled(s.loot.total, hold, tree) : s?.offer ? hauled(s.offer, hold) : null;
  // Before the battle: how full what the base has would make it (owner 2026-12-22: the rocket's room decides the haul).
  const onBase = !battle && hold && s?.offer ? s.offer : undefined;
  const fill = loot && most ? (siege && battle && s?.loot ? cargoFill(loot, most) : onBase && hold ? cargoFill(loot, hold) : 0) : undefined;
  const tray = s && battle ? fleetTray(s).map((f) => ({ ship: f.ship, left: f.alive, level: f.level, parts: f.parts })) : [];
  const chooseCard = (ship: ShipType) => { if (s) { chooseType(s, ship); redraw(); } };
  const chooseCapsule = (capsule: CapsuleType) => { if (s) { selectCapsule(s, capsule); redraw(); } };
  const fireHero = () => { if (s && triggerHeroAbility(s)) redraw(); };
  const retreat = () => {
    door.leave().catch((error: unknown) => { onRefused(refusalOf(error)); }).finally(() => { refresh(); onDone(); });
  };
  const chosenName = s && s.chosen.length > 0 ? t(`base2.ships.${s.fleet[s.chosen[0]!]!.ship}`) : null;
  const scout = s && (phase === 'SCOUT' || phase === 'COMMITTING') ? scoutHud(s, t, {
    yes: toLineUp, no: () => { cancelSide(s); redraw(); }, attack: phase === 'SCOUT' ? attack : null,
    spends: door.spends(),
    shield: raid === null || raid.neutral === true ? null : shieldCost(base?.shieldUntil, serverNow()),
  }) : null;
  const pickText = !s ? null
    : scout ? scout.pickText
      : fieldPick(s, t) ?? (chosenName ? t('base2.battle.chosen', { name: chosenName, count: s.chosen.length }) : null);

  return (
    <div className="v2-base">
      {!filmed && <BaseScene items={items} motion={move} hands={hands} focus={focus} pose={raidPose(live.current, opening?.key === 'fieldWon')} reach={FIELD_REACH} onWarm={warmed}>
        {s && (open || (over && !lifted)) && (
          <Suspense fallback={<ScenePending />}>
            <SiegeLayer motion={siegeMotion} live={s} onFrame={onFrame} clanFlag={clanFlag} skins={skins} />
          </Suspense>
        )}
        <BattleDropProjector projectorRef={dropProjectorRef} />
      </BaseScene>}
      {s && open && (
        <BattleHud tray={scout?.tray ?? tray} selected={s.chosenType} onSelect={chooseCard} pickText={pickText} locked={cardsLocked(s)}
          onCardDragStart={formationDrag.onCardPointerDown} wasDragClick={formationDrag.wasDragClick}
          capsules={battle ? capsuleTrayOf(s) : []} selectedCapsule={s.selectedCapsule} onSelectCapsule={chooseCapsule}
          hero={battle ? heroAbilityStatus(s) : null} onTriggerHero={fireHero}
          word={cargoWord ?? word ?? (opening?.key === 'siege' ? { id: opening.id, text: t('base2.battle.siege') } : stage)}
          clock={(phase === 'LIVE' ? !score : !door.timed) ? null : { label: t(phase === 'LIVE' ? 'base2.live.ends' : s.step === 'SIDE' ? 'base2.live.sideEnds' : 'base2.live.starts'),
            value: phase === 'LIVE' && score ? countdown(score.secondsLeft * 1000) : step ? countdown(step.seconds * 1000) : '…' }}
          score={score} force={force} haul={loot ? { title: t(siege && battle ? (hold ? 'base2.live.cargo' : 'base2.live.loot') : onBase ? 'base2.live.inRocket' : 'base2.live.offer'), amounts: loot, fill, base: onBase } : null}
          hint={phase === 'SCOUT' && s.silenced ? t('base2.live.silenced') : null}
          plan={scout?.plan ?? null} ask={scout?.ask ?? null}
          out={phase === 'SCOUT' ? { label: t(raid ? 'base2.live.retreat' : 'base2.mock.back'), ask: false, onOut: retreat }
            : phase === 'LIVE' ? { label: t('base2.live.end'), ask: true, onOut: () => { void finish(); },
              note: raid === null ? t('base2.mock.endNote') : quitsEarly(s) ? t(raidShowsTrophies(raid) ? 'base2.live.quitNote' : 'base2.live.quitNoteNeutral') : undefined } : null} />
      )}
      <FormationDragGhost drag={formationDrag.drag} />
      {s && !lifted && phase !== 'GONE' && <BattleBanners opening={opening} score={score} />}
      <ArrivalCurtain onReady={seen} warm={warm} />
      {phase === 'RESULT' && lifted && result && <RaidEnd story={s ? storyOf(s.tally, 'ATTACK') : undefined} deeds={s ? deedsOf(s.tally, 'ATTACK') : undefined} outcome={outcomeOf(result)} trophies={raid !== null && raidShowsTrophies(raid)} mock={raid === null} fleet={s ? fleetReport(s.fleet, s.fleet, result.survivors ?? s.fleet) : []}
        room={room} full={filled} offer={raid === null ? (door.ranked() ? <ChallengeStanding /> : undefined) : <>
          {(result.stars ?? 0) > 0 && <ComebackOffer raidId={raid.id} />}
          {game?.share && wonField(s) && <ShareOffer onShare={() => { setFilmed(true); game.share?.({ raidId: raid.id, stars: result.stars ?? 0, percent: result.percent ?? 0 }); }} />}
        </>} homeMs={result.homeAt === undefined ? undefined : Math.max(0, Date.parse(result.homeAt) - serverNow())} onRefit={onRefit} onDone={onDone} />}
      {(phase === 'SETTLING' || phase === 'GONE' || (phase === 'RESULT' && !result)) && (
        <div className="v2-base__card">
          <Outcome phase={phase} target={door.target} mock={raid === null} gone={gone} onDone={onDone} />
        </div>
      )}
    </div>
  );
}

function Outcome({ phase, target, mock, gone, onDone }: { phase: Phase; target: string; mock: boolean; gone: string | null; onDone: () => void }) {
  const { t } = useTranslation();
  const home = t(mock ? 'base2.mock.back' : 'base2.live.home');
  return (
    <ContextCard tone="hostile" glyph="attack"
      eyebrow={phase === 'GONE' ? target : phase === 'SETTLING' ? t('base2.live.settling') : t('base2.live.defeat')}
      onDismiss={onDone} dismissLabel={home}
      actions={<GameButton tone="action" heavy glyph="home" disabledReason={phase === 'SETTLING' ? t('base2.live.settling') : null} onPress={onDone}>{home}</GameButton>}>
      {gone && <p>{gone}</p>}
    </ContextCard>
  );
}
