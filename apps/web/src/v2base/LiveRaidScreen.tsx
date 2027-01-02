import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CapsuleType } from '@astera/rules/base2d';
import { MEYDAN, SCOUT_WINDOW_S, fieldToWorld, type BaseSide } from '@astera/rules/siege2d';
import { useApi } from '../api/context.js';
import { useSkins, useVictoryChest } from '../api/queries.js';
import type { RaidSkins, RaidView } from '../api/v2Schemas.js';
import { ContextCard, GameButton, nextWordId } from '../game-ui/index.js';
import { ArrivalCurtain, ScenePending } from './sceneReady.js';
import { serverNow } from '../lib/clock.js';
import { useRoomBefore, useV2Base } from './baseQuery.js';
import { commanderEnd } from './commanderView.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud, battlePick, scoutHud } from './BattleHud.js';
import { battleForce, raidPose, askFocus, scoreShown } from './battleView.js';
import { BattleBanners, useSiegeOpening } from './battleMoments.js';
import { useBattleShot, useLiftoffShot } from './battleShot.js';
import { raidDoor, type BattleDoor, type Running } from './battleDoor.js';
import type { SceneItem } from './baseView.js';
import type { Focus } from './CameraRig.js';
import { treeNow } from './hudModel.js';
import {
  anyPlaced, cancelSide, capsuleTrayOf, cardsLocked, checkpointFailed, chooseType, commanderCard, commitPlan, commitRefused, confirmSide, endBattle, fleetTray, heroAbilityStatus, openBattle, quitsEarly, scoutLeft,
  selectCapsule, showReach, takeOutbox, triggerHeroAbility, type LiveRaid, type TrayCard,
} from './liveRaid.js';
import { ESCORT_LOOK_MS, landOf } from './motherShip.js';
import { shieldCost } from './ownShield.js';
import { attackWon, fleetReport, outcomeOf, rocketFull } from './outcome.js';
import { useBaseGame } from './baseGame.js';
import { wonField } from './clip.js';
import { ShareOffer } from './share/ShareOffer.js';
import { foughtAgain, ReplayStage, type ReplayBattle } from './ReplayScreen.js';
import { MoreLoot } from './MoreLoot.js';
import { RaidEnd } from './RaidEnd.js';
import { deedsOf, storyTold } from './fieldStory.js';
import { avengerOf, raidShowsTrophies } from './raidModel.js';
import { leavingOf, useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { OwnSkins } from './shipSkin.js';
import { BattleDropProjector, FormationDragGhost, useFormationCardDrag, type ScreenToTile } from './formationDrag.js';
import { useBattleTouch } from './useBattleTouch.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, cargoFill, fieldItems, fieldKey, hauled, holdReached, liveLoot, liveScore, type SiegeMoment } from './siegeView.js';
import { usePowerCut } from './usePowerCut.js';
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

export function LiveRaidScreen({ raid, ...rest }: { raid: RaidView; onRefused: (r: Refusal) => void; onDone: () => void; onHome: () => void }) {
  const api = useApi();
  const door = useMemo(() => raidDoor(api, raid), [api, raid]);
  return <BattleScreen door={door} {...rest} />;
}

/** The battle itself, whichever door it came in by (C3). */
export function BattleScreen({ door, onRefused, onDone, onHome = onDone }: {
  door: BattleDoor; onRefused: (r: Refusal) => void;
  /** Closes the battle where the player stood. */
  onDone: () => void;
  /** The end's "back to base": the own base, wherever the battle was opened (a raid's). */
  onHome?: () => void;
}) {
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
  /** The breaking moment is being watched; the result waits under it, kept. */
  const [replayed, setReplayed] = useState<ReplayBattle | null>(null);
  const live = useRef<LiveRaid | null>(null);
  const started = useRef(false);
  const lastSent = useRef(0);
  /** One checkpoint on the wire at a time: a failed one puts its commands back in order. */
  const sending = useRef(false);
  const scoutAt = useRef(0);
  /** When the curtain parted: the shown scout time starts here (the server's window, from `scoutAt`, is longer). */
  const seenAt = useRef(0);
  const [phase, setPhase] = useState<Phase>('LOADING');
  const victoryChest = useVictoryChest(phase === 'RESULT' && raid !== null && raidShowsTrophies(raid)).data ?? undefined;
  // The battle's picture stays while the cargo rocket lifts off (it came down if the fleet won the field); the end screen comes after.
  const over = phase === 'SETTLING' || phase === 'RESULT';
  // Over a pirate fleet it is their mother ship that leaves, its hold on the ground.
  const leaving = leavingOf(live.current);
  const lifted = useLiftoffHold(over, leaving);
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
  useLiftoffShot(over && leaving !== null, shoot);
  const { observe: watchPhase, word: opening } = useSiegeOpening(shoot);
  /** How long a scout come back to (A) had already run: its clock goes on from there, it does not start again. */
  const scoutedFor = useRef(0);
  const [arrived, setArrived] = useState(false);
  const seen = useCallback(() => { seenAt.current = Date.now() - scoutedFor.current; setClock(Date.now()); setArrived(true); }, []);
  const redraw = useCallback(() => { setFrame((n) => n + 1); }, []);
  const dropProjectorRef = useRef<ScreenToTile | null>(null);
  const getDragLive = useCallback(() => live.current, []);
  const formationDrag = useFormationCardDrag({
    getLive: getDragLive,
    enabled: phase === 'SCOUT' && live.current?.step === 'FORM',
    projectorRef: dropProjectorRef,
    onRedraw: redraw,
    onBarred: () => { barred(); },
  });
  const lastDraw = useRef(0);

  const refresh = useCallback(() => {
    for (const queryKey of door.reads) void client.invalidateQueries({ queryKey });
  }, [client, door]);

  /** The camera over a battle that is already on. */
  const enter = useCallback((on: Running) => {
    if (on.skins) setSentSkins(on.skins);
    live.current = on.live;
    setFocus(overField(on.live.side, MEYDAN.depth / 2));
    setPhase('LIVE');
    if (on.alone) setStage({ id: nextWordId(), text: t('base2.auto.began') });
  }, [t]);
  /** The raid ended while the phone was away: a battle the fleet fought alone has its result to show. */
  const ended = useCallback(async (): Promise<boolean> => raid !== null && await (game?.seeResult?.(raid.id) ?? false), [game, raid]);
  const lostRaid = useCallback(async (error: unknown) => {
    const refusal = refusalOf(error);
    if (refusal.code !== 'NOT_ACTIVE' || !await ended()) onRefused(refusal);
    refresh();
    onDone();
  }, [ended, onRefused, refresh, onDone]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    door.open().then((opened) => {
      if (opened.at === 'GONE') {
        setGone(t(raid?.pirate === true && opened.why === 'resting' ? 'base2.pirate.gone' : `base2.live.${opened.why}`));
        setPhase('GONE');
        refresh();
        return;
      }
      // Joined from its card the player knows whose battle it is; come back to a look that has run out, they do not.
      if (opened.at === 'LIVE') { enter({ ...opened, alone: opened.alone === true && raid?.status === 'SCOUTING' }); return; }
      if (opened.skins) setSentSkins(opened.skins);
      live.current = opened.live;
      scoutedFor.current = opened.ranMs;
      scoutAt.current = Date.now() - opened.ranMs;
      // No side to choose over a pirate fleet: who waits there is seen first, then the fleet lines up (`ESCORT_LOOK_MS`).
      if (opened.live.fieldOnly) shoot('ESCORT');
      else setFocus(overBase());
      setPhase('SCOUT');
    }).catch(lostRaid);
  }, [door, raid, t, refresh, enter, lostRaid, shoot]);
  useEffect(() => {
    if (phase !== 'SCOUT' || !arrived || !live.current?.fieldOnly) return;
    const timer = window.setTimeout(() => { shoot('LINE_UP'); }, ESCORT_LOOK_MS);
    return () => { window.clearTimeout(timer); };
  }, [phase, arrived, shoot]);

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
  /** No plan went out in time: the fleet attacks on its own if its commander lets it (owner 2026-12-26), and they stay in that battle. */
  const outOfTime = useCallback(() => {
    const tooLate = () => {
      setGone(t(raid ? 'base2.live.expired' : 'base2.mock.expired'));
      setPhase('GONE');
      refresh();
    };
    if (!door.rejoin) { tooLate(); return; }
    setPhase('COMMITTING');
    door.rejoin().then((on) => { enter(on); refresh(); }).catch(async (error: unknown) => {
      if (refusalOf(error).code !== 'NOT_ACTIVE') { void lostRaid(error); return; }
      if (await ended()) { refresh(); onDone(); } else tooLate();
    });
  }, [door, raid, t, refresh, enter, ended, lostRaid, onDone]);
  useEffect(() => {
    if (door.timed && phase === 'SCOUT' && clock - scoutAt.current >= SCOUT_WINDOW_S * 1000) outOfTime();
  }, [door, phase, clock, outOfTime]);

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
  const { hands, word, say, barred } = useBattleTouch(() => (open ? live.current : null), () => {
    redraw();
  });

  const attack = () => {
    const s = live.current;
    if (!s || !anyPlaced(s)) return;
    const plan = commitPlan(s);
    if (!plan) return;
    setPhase('COMMITTING');
    door.commit(s, plan).then((on) => {
      live.current = on;
      if (on === s) openBattle(s);
      // Nobody to meet it (owner 2026-12-31): the battle is at the siege already, and `useSiegeOpening` opens it there.
      const field = on.battle?.phase === 'FIELD';
      // A battle found already running (its start's answer was lost): the camera goes straight over it.
      if (on !== s) setFocus(overField(on.side, MEYDAN.depth / 2));
      else if (field) shoot('FIELD');
      playSound('launch');
      setPhase('LIVE');
      setStage(field ? { id: nextWordId(), text: t('base2.battle.field') } : null);
    }).catch((error: unknown) => {
      if (door.rejoin && refusalOf(error).code === 'NOT_SCOUTING') { outOfTime(); return; }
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
  const room = useRoomBefore(over);
  const heroEnd = result ? commanderEnd(base?.doc, result) : null;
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
  const lights = usePowerCut(siege);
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
  if (replayed) return <ReplayStage battle={replayed} from="MOMENT" viewer="ATTACK" clanFlag={clanFlag} home={t('base2.log.moment.back')} onClose={() => { setReplayed(null); }} />;
  if (phase === 'LOADING') return <LoadingScreen caption={t('base2.live.scout')} />;
  const battle = s?.battle ?? null;
  const score = siege && s && scoreShown(s) ? liveScore(siege) : null;
  const force = battle ? meter.observe(battleForce(battle)) : null;
  // In battle the count is what comes home, Wide Hold included; before it, what of the base's own fits in the rocket.
  const tree = base && treeNow(base, serverNow());
  // The rocket's whole room, as the haul is counted: what the end's bars stand against.
  const cargo = hold ? hauled(hold, hold, tree) : undefined;
  // Over a pirate fleet nothing is taken bit by bit: the row says what a win brings home.
  const prize = s?.fieldOnly ? s.loot?.total ?? s.offer : null;
  const loot = !s || phase === 'RESULT' || phase === 'GONE' ? null : s.fieldOnly ? prize && hauled(prize, hold, tree) : siege && battle && s.loot ? liveLoot(siege, s.loot, hold ?? undefined, tree) : s.offer && hauled(s.offer, hold);
  // The rocket beside the haul (owner 2026-12-17): empty while scouting, then what was taken of all it could carry off.
  const most = s?.loot ? hauled(s.loot.total, hold, tree) : s?.offer ? hauled(s.offer, hold) : null;
  // Before the battle: how full what the base has would make it (owner 2026-12-22: the rocket's room decides the haul).
  const onBase = !battle && !s?.fieldOnly && hold && s?.offer ? s.offer : undefined;
  const fill = loot && most && !s?.fieldOnly ? (siege && battle && s?.loot ? cargoFill(loot, most) : onBase && hold ? cargoFill(loot, hold) : 0) : undefined;
  const tray = s && battle ? fleetTray(s).map((f) => ({ ship: f.ship, left: f.alive, level: f.level, parts: f.parts })) : [];
  const chooseCard = (ship: TrayCard) => { if (s) { chooseType(s, ship); redraw(); } };
  const chooseCapsule = (capsule: CapsuleType) => { if (s) { selectCapsule(s, capsule); redraw(); } };
  /** On a shut key: why, and how far it reaches (design audit A7). */
  const fireHero = () => {
    const state = s && heroAbilityStatus(s);
    if (!s || !state) return;
    if (state.blocked === 'NO_TARGET') { showReach(s); setStage({ id: nextWordId(), text: t(state.far ? 'base2.commander.farWhy' : 'base2.commander.noTargetWhy') }); } else if (triggerHeroAbility(s)) redraw();
  };
  const retreat = () => {
    door.leave().catch((error: unknown) => { onRefused(refusalOf(error)); }).finally(() => { refresh(); onDone(); });
  };
  const scout = s && (phase === 'SCOUT' || phase === 'COMMITTING') ? scoutHud(s, t, {
    yes: toLineUp, no: () => { cancelSide(s); redraw(); }, attack: phase === 'SCOUT' ? attack : null,
    spends: door.spends(),
    shield: raid === null || raid.neutral === true ? null : shieldCost(base?.shieldUntil, serverNow()),
  }) : null;
  const pickText = !s ? null : scout ? scout.pickText : battlePick(s, t);

  return (
    <div className="v2-base">
      {!filmed && <BaseScene items={items} live={lights} motion={move} hands={hands} focus={focus} pose={raidPose(live.current)} reach={FIELD_REACH} landAt={landOf(live.current)} onWarm={warmed}>
        {s && (open || (over && !lifted)) && (
          <Suspense fallback={<ScenePending />}>
            <SiegeLayer motion={siegeMotion} live={s} onFrame={onFrame} clanFlag={clanFlag} skins={skins} />
          </Suspense>
        )}
        <BattleDropProjector projectorRef={dropProjectorRef} />
      </BaseScene>}
      {s && open && (
        <BattleHud tray={scout?.tray ?? tray} commander={scout ? scout.commander : battle ? commanderCard(s) : null} foe={scout?.foe ?? null} selected={s.chosenType} onSelect={chooseCard} pickText={pickText} locked={cardsLocked(s)}
          onCardDragStart={formationDrag.onCardPointerDown} wasDragClick={formationDrag.wasDragClick}
          capsules={battle ? capsuleTrayOf(s) : []} selectedCapsule={s.selectedCapsule} onSelectCapsule={chooseCapsule}
          hero={battle ? heroAbilityStatus(s) : null} onTriggerHero={fireHero}
          word={cargoWord ?? word ?? (opening?.key === 'siege' ? { id: opening.id, text: t('base2.battle.siege') } : stage)}
          clock={(phase === 'LIVE' ? !score : !door.timed) ? null : { label: t(phase === 'LIVE' ? 'base2.live.ends' : s.step === 'SIDE' ? 'base2.live.sideEnds' : 'base2.live.starts'),
            value: phase === 'LIVE' && score ? countdown(score.secondsLeft * 1000) : step ? countdown(step.seconds * 1000) : '…' }}
          score={score} force={force} haul={loot ? { title: t(s.fieldOnly ? 'base2.pirate.loot' : siege && battle ? (hold ? 'base2.live.cargo' : 'base2.live.loot') : onBase ? 'base2.live.inRocket' : 'base2.live.offer'), amounts: loot, fill, base: onBase } : null}
          hint={phase === 'SCOUT' && s.silenced ? t('base2.live.silenced') : null}
          plan={scout?.plan ?? null} ask={scout?.ask ?? null}
          out={phase === 'SCOUT' ? { label: t(raid ? 'base2.live.retreat' : 'base2.mock.back'), ask: false, onOut: retreat }
            : phase === 'LIVE' ? (() => {
              const calm = raid !== null && !quitsEarly(s) && ((score?.stars ?? 0) >= 1 || (fill !== undefined && fill >= 1));
              const alive = tray.reduce((n, c) => n + c.left, 0) + (commanderCard(s)?.left ?? 0);
              return calm
                ? { label: t('base2.live.evacuate'), ask: true, tone: 'steel' as const, ribbon: t('base2.live.evacuateAsk'),
                  note: t('base2.live.evacuateNote', { alive }), onOut: () => { void finish(); } }
                : { label: t('base2.live.end'), ask: true, onOut: () => { void finish(); },
                  note: raid === null ? t('base2.mock.endNote') : quitsEarly(s) ? t(raidShowsTrophies(raid) ? 'base2.live.quitNote' : 'base2.live.quitNoteNeutral') : undefined };
            })() : null} />
      )}
      <FormationDragGhost drag={formationDrag.drag} />
      {s && !lifted && phase !== 'GONE' && <BattleBanners opening={opening} score={score} />}
      <ArrivalCurtain onReady={seen} warm={warm} />
      {phase === 'RESULT' && lifted && result && <RaidEnd commander={heroEnd} victoryChest={victoryChest} story={s ? storyTold(s, 'ATTACK', attackWon(result)) : undefined} onWatchMoment={s ? () => { setReplayed(foughtAgain(s, { result, target: door.target, skins })); } : undefined} deeds={s ? deedsOf(s.tally, 'ATTACK') : undefined} outcome={outcomeOf(result)} trophies={raid !== null && raidShowsTrophies(raid)} mock={raid === null} avenger={raid === null ? undefined : avengerOf(raid, result)} fleet={s ? fleetReport(s.fleet, s.fleet, result.survivors ?? s.fleet) : []}
        hold={cargo} room={room} full={rocketFull(result.loot, cargo)} more={raid && <MoreLoot raidId={raid.id} />}
        offer={raid === null ? (door.ranked() ? <ChallengeStanding /> : undefined)
          : game?.share && wonField(s) && <ShareOffer onShare={() => { setFilmed(true); game.share?.({ raidId: raid.id, stars: result.stars ?? 0, percent: result.percent ?? 0 }); }} />} homeMs={result.homeAt === undefined ? undefined : Math.max(0, Date.parse(result.homeAt) - serverNow())} onDone={onHome} />}
      {(phase === 'SETTLING' || phase === 'GONE' || (phase === 'RESULT' && !result)) && (
        <div className="v2-base__card">
          <Outcome phase={phase} target={door.target} mock={raid === null} gone={gone} onDone={onHome} />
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
