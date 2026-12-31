import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref, type RefObject } from 'react';
import * as THREE from 'three';
import { GRID, SHIP_TYPES, type CommanderHull } from '@astera/rules/base2d';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.js';
import { battleHaptic, landHaptic } from './battleHaptics.js';
import { BATTLE_LIGHT, flashesOf, litSlots, type Lit } from './battleLight.js';
import { BattleBed } from './battleBed.js';
import { battleCues } from './battleSound.js';
import { PHONE_VOICE, type BattleVoice } from './clipSound.js';
import { SlowMotion, lastKill } from './battleTime.js';
import { advanceLive, drawnAt, moveNumbers, numbersAtSiege, numbersAtStart, takeFieldEvents, takeSiegeEvents, type LiveRaid } from './liveRaid.js';
import { Exhaust, type ExhaustHandle } from './Exhaust.js';
import { GroundShadows, type ShadowHandle } from './GroundShadows.js';
import { TeamBases, type TeamBasesHandle } from './TeamBases.js';
import { BattleNumbers, type NumbersHandle } from './BattleNumbers.js';
import { Hulls, type SideSkins } from './Hulls.js';
import { AbilityReach } from './AbilityReach.js';
import { CommanderPlates } from './CommanderPlates.js';
import { CommanderHulls } from './CommanderHulls.js';
import { floorAt } from './moonLand.js';
import { CommanderFxWatcher, commanderFallMotes, edgeMotes, heroActiveMotes, heroShockMotes, headingOf, wallBreaks, wallHeld } from './commanderBattleFx.js';
import { breathesFire } from './shipSkin.js';
import type { FleetHandle } from './Fleet.js';
import { roleMotion } from './roleMotion.js';
import { Rocket } from './Rocket.js';
import { MotherShip } from './MotherShip.js';
import { KIT_OBSTACLES } from './kitModels.js';
import { SiegeFx, type FxHandle } from './SiegeFx.js';
import { CapsuleZones } from './CapsuleZones.js';
import { CORE_CHAIN, LANDING_S, cableMotes, chargeMotes, mendMotes, motesOf, ruinMotes, statusMotes, wellMotes, shakeOf, SHIP_H, type Place } from './siegeFx.js';
import { BAR_HOLD_S, COMMANDER_LOOK, SHIP_BAR, barGhost, barShown, refillDashes, bobOf, easeHeight, flightHeight, shipLook, unitLook } from './shipLook.js';
import { CapsuleWatcher, Landings, landingMoments, battleCables, battleCharges, battleSprites, battleWells, battleZones, chosenRings, fieldMarks, fieldMoments, fieldYaw, firstStrikes, frameStage, lineUpYaw, openMends, targetMarks, tauntRings } from './battleView.js';
import { BattleMarks, type BattleMarksHandle } from './BattleMarks.js';
import { drawnMarks, marksAt, type Moment } from './replayMoment.js';
import { FieldFrames } from './FieldFrames.js';
import { TauntRings, type TauntRingsHandle } from './TauntRings.js';
import { Headings, SiegeWatcher, buildingBars, siegeMoments, wallBars, type SiegeMoment, type SiegeMotion, type UnitSprite } from './siegeView.js';
import { FX_KIT, useKitMesh } from './useKitMesh.js';
import { WRECK_S, pieceAt, wreckPieces, type WreckPiece } from './wreckPieces.js';

/**
 * THE LIVE SIEGE IN THE 3D BASE (notebook §10.7, step 4.7b; 5.7; §10.10). Runs the battle each frame and draws
 * what is on the field: the ships where the `Crowd` has room for them, what they do to each other (`siegeFx`), and
 * on a hurt building (VFX brief):
 * 1. At half its health or less dark smoke rises from its roof, looping, until it falls: it is about to go.
 *    Library: Space Combat Kit smoke (`sck-smoke-8x8.webp`).
 * 2. At a quarter or less it burns under that smoke: one more hit. Library: `flame-3-6x6.webp`, the fire the
 *    fleet's burning ships use.
 * 3. As it falls pieces of it fly off in the moon's low pull (Synty `env-rubble-pile-01`).
 * The ships are Astera's own hulls in 3D (`Hulls`, their shadows `GroundShadows`), nose first, hovering over their shadows; one just dropped comes down on
 * its engines. Health bars are HUD: shown once something is hit.
 */
const SMOKE = '/assets/vfx/library/sck-smoke-8x8.webp';
const FIRE = '/assets/vfx/library/flame-3-6x6.webp';
const FIRE_FRAMES = 36;
const HALF = GRID.size / 2;
const CHUNKS = 60;
const CHUNK_S = 1.1;
/** The attacker's bar colour; buildings and defending ships wear the hostile one. */
const ALLY_BAR = new THREE.Color('#339e33');
const FOE_BAR = new THREE.Color('#ad3434');
// A barrier's own cold blue, apart from either team's bar (savaş okunabilirliği R3).
const GUARD_BAR = new THREE.Color('#6cc4ff');
/** What a hit took, held behind the bar a moment (R3, UI-02). */
const GHOST_BAR = new THREE.Color('#f2f6fa');
const BAR_BACK = new THREE.Color('#0b121c');
const SMOKE_TINT = new THREE.Color('#4a4f59');
/** A bar: the dark back, what the last hits took (white) and the fill, all anchored at their left end so they shrink to the left. */
interface Bar { back: THREE.Sprite; ghost: THREE.Sprite; fill: THREE.Sprite; width: number }
interface Plume { sprite: THREE.Sprite; texture: THREE.Texture; age: number }
const SMOKE_FRAMES = 64;

const world = (x: number, y: number, h: number): THREE.Vector3 => new THREE.Vector3(x - HALF, h, y - HALF);

export function SiegeLayer({ live, motion, speed = 1, onFrame, clanFlag = null, skins, voice = PHONE_VOICE, wound = false, moment = null }: {
  live: LiveRaid;
  /** Each side's ship skins (owner 2026-12-16); none, every hull its own. */
  skins?: SideSkins;
  /** The raider's clan's standard: it stands beside the cargo rocket (`Rocket.tsx`). Null, none (a replay's raider is not the viewer). */
  clanFlag?: string | null;
  /** Told of every hit, so what is struck dips. */
  motion: SiegeMotion;
  /** A replay plays at 1×, 2× or 4×. */
  speed?: number;
  /** It opens inside a battle already under way (`wind.ts`): what came before its first frame is not drawn, sounded or felt. */
  wound?: boolean;
  /** A replay's breaking moment: the ships that fall in it and what fells them wear marks. */
  moment?: Moment | null;
  /** Where its sounds and knocks go: the phone, or a clip being filmed. */
  voice?: BattleVoice;
  /** After each frame that moved the battle: the ticks stepped and what happened. */
  onFrame: (moments: readonly SiegeMoment[]) => void;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const smoke = useLoader(THREE.TextureLoader, SMOKE);
  const group = useRef<THREE.Group>(null);
  const headings = useMemo(() => new Headings(), []);
  const hulls = useRef<FleetHandle>(null);
  const commanderHulls = useRef<FleetHandle>(null);
  const exhaust = useRef<ExhaustHandle>(null);
  const rings = useRef<TauntRingsHandle>(null);
  const marks = useRef<BattleMarksHandle>(null);
  const bases = useRef<TeamBasesHandle>(null);
  const shadows = useRef<ShadowHandle>(null);
  const numbers = useRef<NumbersHandle>(null);
  /** The Assassins that have fired in this battle, and those whose first round still flies (R8, `firstStrikes`). */
  const strikes = useRef({ battle: null as object | null, field: { seen: new Set<number>(), armed: new Set<number>() }, siege: { seen: new Set<number>(), armed: new Set<number>() } });
  /** When each ship last struck or healed (the clock's seconds), for its drawn motion. */
  const lastAct = useMemo(() => new Map<number, number>(), []);
  const chunks = useRef<ChunksHandle>(null);
  const wrecks = useRef<WrecksHandle>(null);
  const fx = useRef<FxHandle>(null);
  const drawnPos = useMemo(() => new Map<number, { x: number; y: number }>(), []);
  const landings = useMemo(() => new Landings(), []);
  const shake = useRef(0);
  /** Knocks still to come (s, the clock's): the Command Center's later blasts. */
  const knocks = useRef<{ due: number; power: number }[]>([]);
  /** The last kill plays slowly (owner 2026-12-22): the picture's pace, and the phase the battle was in a frame ago. */
  const slow = useMemo(() => new SlowMotion(), []);
  const bed = useMemo(() => new BattleBed(), []);
  const pace = useRef(1);
  const phaseWas = useRef<'FIELD' | 'SIEGE'>('FIELD');
  const fresh = useRef(true);
  /** Each ship's cruise height, eased toward the one it should fly at (over walls, along them, at a wall). */
  const flight = useRef(new Map<number, { ship: UnitSprite['ship']; commander?: CommanderHull | undefined; team: UnitSprite['team']; h: number }>());
  const bars = useRef(new Map<string, Bar>());
  const plumes = useRef(new Map<string, Plume>());
  /** Each ship's hull + barrier last seen and when it last dropped (s, the clock's), for its bars (review B2). */
  const struck = useRef(new Map<number, { level: number; at: number; ghost: number }>());
  /** When one of my losses was last felt (review E3). */
  const lossFelt = useRef(Number.NEGATIVE_INFINITY);
  /** The fleet places already set down; when a heavy hull was last felt and when the next one touches down (owner 2026-12-22). */
  const setDown = useRef(new Set<number>());
  const landFelt = useRef(Number.NEGATIVE_INFINITY);
  const touchDown = useRef<number | null>(null);
  // The flashes lighting the deck now (review D2).
  const lights = useRef<Lit[]>([]);
  const fire = useLoader(THREE.TextureLoader, FIRE);
  const fires = useRef(new Map<string, Plume>());
  const watcher = useMemo(() => new SiegeWatcher(), []);
  const capsules = useMemo(() => new CapsuleWatcher(), []);
  const commanderFx = useMemo(() => new CommanderFxWatcher(), []);
  const activeCommanders = useMemo<readonly CommanderHull[]>(() => {
    const seen = new Set<CommanderHull>();
    const fr = live.battle?.field.commanderRuntime;
    if (fr?.ATTACK) seen.add(fr.ATTACK.hull);
    if (fr?.DEFENSE) seen.add(fr.DEFENSE.hull);
    const sr = live.battle?.siege.commanderRuntime;
    if (sr) seen.add(sr.hull);
    // Before the fight: mine in the line-up, theirs on its field.
    for (const c of [live.commander, live.defence?.commander]) if (c) seen.add(c.hull);
    return [...seen].sort();
  }, [live.battle, live.commander, live.defence]);

  useLayoutEffect(() => () => {
    for (const b of bars.current.values()) { b.back.material.dispose(); b.ghost.material.dispose(); b.fill.material.dispose(); }
    for (const p of [...plumes.current.values(), ...fires.current.values()]) { p.sprite.material.dispose(); p.texture.dispose(); }
  }, []);

  /** A bar's sprites, kept by key, centred at `at` and filled to `health`, white to `ghost`; drawn over everything near it. */
  const barAt = (key: string, at: THREE.Vector3, width: number, health: number, color: THREE.Color, ghost = health) => {
    const root = group.current;
    if (!root) return;
    let bar = bars.current.get(key);
    if (!bar) {
      const make = (c: THREE.Color, order: number) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true }));
        sp.center.set(0, 0.5);
        sp.renderOrder = order;
        root.add(sp);
        return sp;
      };
      bar = { back: make(BAR_BACK, 10), ghost: make(GHOST_BAR, 10.5), fill: make(color, 11), width };
      bar.back.material.opacity = 0.85;
      bars.current.set(key, bar);
    }
    // Thick enough to read on a phone at the base's zoom (about 4 px), a ship's as a building's (owner 2026-12-09 R4).
    const h = SHIP_BAR.high;
    bar.back.scale.set(width, h, 1);
    bar.fill.scale.set(Math.max(0.001, width * health), h * 0.7, 1);
    bar.ghost.visible = ghost > health + 1e-3;
    bar.ghost.scale.set(Math.max(0.001, width * ghost), h * 0.7, 1);
    // Half its width to the left as the camera sees it (it turns square on to a field).
    RIGHT.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(width / 2);
    bar.back.position.set(at.x - RIGHT.x, at.y - RIGHT.y, at.z - RIGHT.z);
    bar.fill.position.copy(bar.back.position);
    bar.ghost.position.copy(bar.back.position);
  };
  const dropBars = (keep: ReadonlySet<string>) => {
    for (const [key, bar] of bars.current) {
      if (keep.has(key)) continue;
      group.current?.remove(bar.back, bar.ghost, bar.fill);
      bar.back.material.dispose();
      bar.ghost.material.dispose();
      bar.fill.material.dispose();
      bars.current.delete(key);
    }
  };

  /** The view is knocked about and settles; put straight when the battle's screen goes. */
  const knock = (seconds: number, t: number) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const was = shake.current;
    shake.current = Math.max(0, was - seconds * 2.6);
    const force = shake.current * shake.current * 9;
    if (was === 0) return;
    if (force < 0.2) { camera.clearViewOffset(); shake.current = 0; return; }
    camera.setViewOffset(size.width, size.height, Math.sin(t * 61) * force, Math.cos(t * 47) * force, size.width, size.height);
  };
  useLayoutEffect(() => () => { if (camera instanceof THREE.PerspectiveCamera) camera.clearViewOffset(); }, [camera]);
  // The deck goes dark and the bed quiet when the battle leaves.
  useLayoutEffect(() => () => { BATTLE_LIGHT.count.value = 0; voice.bed(0); }, [voice]);

  useFrame(({ clock }, real) => {
    pace.current = slow.rate(real);
    const delta = real * pace.current;
    const root = group.current;
    if (!root) return;
    const siege = live.siege;
    const battle = live.battle;
    const steps = battle ? advanceLive(live, Math.min(delta, 0.25) * 1000 * speed, Date.now() - slow.lag * 1000) : 0;
    // The fleets meet on the field first (its moments), then the siege's (meydan plan 2026-12-06).
    const onField = battle !== null && battle.phase !== 'SIEGE';
    const units = battleSprites(live);
    for (const moved of [
      battle && strikes.current.battle !== battle ? numbersAtStart(live) : null,
      battle && phaseWas.current === 'FIELD' && battle.phase === 'SIEGE' ? numbersAtSiege(battle) : null,
    ]) {
      if (!moved) continue;
      headings.renumber(moved);
      landings.renumber(moved);
      moveNumbers(flight.current, moved);
      moveNumbers(lastAct, moved);
      moveNumbers(struck.current, moved);
    }
    if (wound && fresh.current && battle && siege) {
      landings.over(units, LANDING_S);
      capsules.observe(battleZones(live), units);
      watcher.observe(siege);
      phaseWas.current = battle.phase;
    }
    fresh.current = false;
    if (strikes.current.battle !== battle) strikes.current = { battle, field: { seen: new Set(), armed: new Set() }, siege: { seen: new Set(), armed: new Set() } };
    const { field, siege: base } = strikes.current;
    const fieldNews = battle ? firstStrikes(field.seen, field.armed, fieldMoments(battle, takeFieldEvents(live))) : [];
    const siegeNews = siege ? firstStrikes(base.seen, base.armed, siegeMoments(siege, takeSiegeEvents(live))) : [];
    // A capsule's throw and a Plasma bolt (Faz 5 step 5.8b), on the field and in the siege alike.
    const thrown = battle && steps > 0 ? capsules.observe(battleZones(live), units) : [];
    // The fleet flies into the siege from its field: only the line-up's ships land.
    const inSiege = siege && steps > 0 ? watcher.observe(siege).filter((m) => m.kind !== 'LAND') : [];
    const heroNews = battle && steps > 0 ? commanderFx.observe(battle) : [];
    const moments = [...landingMoments(setDown.current, live), ...fieldNews, ...siegeNews, ...thrown, ...inSiege, ...heroNews];
    // Ships are drawn where the engine puts them: one step behind, blended, so they glide between the 30 Hz steps.
    drawnPos.clear();
    for (const u of units) drawnPos.set(u.idx, battle ? drawnAt(live, u) : { x: u.x, y: u.y });
    const step = Math.min(delta, 0.1) * speed;
    const alive = new Set<number>();
    for (const u of units) {
      const want = flightHeight(u, siege?.units[u.idx]);
      const was = flight.current.get(u.idx);
      flight.current.set(u.idx, { ship: u.ship, commander: u.commander, team: u.team, h: was ? easeHeight(was.h, want, step) : want });
      alive.add(u.idx);
    }
    for (const idx of flight.current.keys()) if (!alive.has(idx)) flight.current.delete(idx);
    const place = (idx: number): Place | undefined => {
      const at = drawnPos.get(idx);
      const f = flight.current.get(idx);
      return at && f ? { x: at.x, y: at.y, h: f.h + bobOf(idx, clock.elapsedTime), yaw: headings.yaw(idx), width: unitLook(f), ...(breathesFire(f.ship, skins?.[f.team]) ? { fire: true } : {}) } : undefined;
    };
    if (battle) {
      if (lastKill(phaseWas.current, battle, moments)) slow.start();
      phaseWas.current = battle.phase;
    }
    // What the hand feels this frame (review E3): a fall, one of my losses now and then.
    const felt = battleHaptic(moments, clock.elapsedTime - lossFelt.current);
    if (felt) { voice.feel(felt); if (felt === 'tap' && moments.some((m) => m.kind === 'LOSS')) lossFelt.current = clock.elapsedTime; }
    if (landHaptic(moments, clock.elapsedTime - landFelt.current)) { landFelt.current = clock.elapsedTime; touchDown.current = clock.elapsedTime + LANDING_S * 0.7; }
    if (touchDown.current !== null && clock.elapsedTime >= touchDown.current) { touchDown.current = null; voice.feel('thunk'); }
    for (const m of moments) {
      if ((m.kind === 'BLOW' || m.kind === 'HEAL' || m.kind === 'SHOT') && m.from !== undefined) lastAct.set(m.from, clock.elapsedTime);
      // The numbers (R4): a ship's mends, and a big moment's damage, where it struck.
      const over = m.to !== undefined ? place(m.to)?.h : undefined;
      if (m.kind === 'HEAL' && m.amount !== undefined) numbers.current?.add({ key: `h${String(m.to ?? m.x1)}`, tone: 'HEAL', x: m.x1, y: m.y1, ...(over !== undefined ? { h: over } : {}), amount: m.amount, weight: m.weight ?? 1 }, clock.elapsedTime);
      if ((m.kind === 'HIT' || m.kind === 'DEFLECT') && (m.an !== undefined || m.first === true || m.edge === true) && m.amount !== undefined && m.from !== undefined) {
        numbers.current?.add({ key: `d${String(m.from)}`, tone: 'HIT', x: m.x1, y: m.y1, ...(over !== undefined ? { h: over } : {}), amount: m.amount, weight: m.weight ?? 0, ...(m.first === true ? { first: true } : {}) }, clock.elapsedTime);
      }
      if (m.kind === 'HERO_ACTIVE') {
        const src = m.from === undefined ? undefined : place(m.from);
        const x = src?.x ?? m.x0, y = src?.y ?? m.y0;
        // Hisar's wall goes up where it will stand, before the bow as it is drawn.
        const bow = m.by === 'HISAR' && m.from !== undefined ? headingOf(headings.yaw(m.from)) : null;
        const to: [number, number, number] = bow === null ? [m.x1, m.y1, SHIP_H] : [x + Math.cos(bow), y + Math.sin(bow), SHIP_H];
        fx.current?.spawn(heroActiveMotes(m, [x, y, src?.h ?? SHIP_H], to, (m.x0 * 1.7 + m.y0 * 2.9) % 6.283));
      } else if (m.kind === 'HERO_SHOCK') {
        const src = m.from === undefined ? undefined : place(m.from);
        fx.current?.spawn(heroShockMotes(m, [src?.x ?? m.x0, src?.y ?? m.y0, src?.h ?? SHIP_H], (m.x0 * 1.7 + m.y0 * 2.9) % 6.283));
      } else if (m.kind === 'LOSS' && m.commander === true) {
        const src = m.from === undefined ? undefined : place(m.from);
        const x = src?.x ?? m.x0, y = src?.y ?? m.y0;
        fx.current?.spawn(commanderFallMotes(m, [x, y, src?.h ?? SHIP_H], (m.x0 * 1.7 + m.y0 * 2.9) % 6.283, floorAt(x - HALF, y - HALF)));
      } else {
        fx.current?.spawn(motesOf(m, place));
        if (m.edge === true) fx.current?.spawn(edgeMotes(m, [m.x0, m.y0, SHIP_H], [m.x1, m.y1, over ?? SHIP_H]));
      }
      for (const flash of flashesOf(m, place)) lights.current.push({ flash, age: 0 });
      shake.current = Math.max(shake.current, shakeOf(m));
      if (m.kind === 'FALL' && m.by === 'COMMAND_CENTER') knocks.current.push(...CORE_CHAIN.map((after, i) => ({ due: clock.elapsedTime + after, power: 0.45 + i * 0.12 })));
      if (m.kind === 'GUARD' && m.dome) rings.current?.hit(m.x1, m.y1, m.flight ?? 0);
      if (m.kind === 'HIT' && m.id) motion.hit(m.id, performance.now());
      if (m.kind === 'SHOT' && m.id) motion.fired(m.id, performance.now());
      if (m.kind === 'FALL') chunks.current?.burst(m.x0 - HALF, m.y0 - HALF);
      const lost = m.kind === 'LOSS' ? SHIP_TYPES.find((t) => t === m.by) : undefined;
      // The plates fall from where the hull flew, the height its blast is drawn at (siegeFx LOSS), not a fixed one.
      if (lost) wrecks.current?.add(wreckPieces(m.x0 - HALF, m.y0 - HALF, (m.from === undefined ? undefined : place(m.from)?.h) ?? SHIP_H, m.commander === true ? COMMANDER_LOOK.AKINCI : shipLook(lost)));
    }
    knocks.current = knocks.current.filter((k) => {
      if (clock.elapsedTime < k.due) return true;
      shake.current = Math.max(shake.current, k.power);
      return false;
    });
    knock(real, clock.elapsedTime);
    for (const l of lights.current) l.age += Math.min(delta, 0.1);
    const { slots, kept } = litSlots(lights.current);
    lights.current = kept;
    slots.forEach((l, i) => { BATTLE_LIGHT.at.value[i]?.set(l.x - HALF, l.h, l.y - HALF, l.reach); BATTLE_LIGHT.color.value[i]?.set(...l.color); });
    BATTLE_LIGHT.count.value = slots.length;
    const across = (x: number, y: number) => world(x, y, 0).project(camera).x;
    for (const c of battleCues(moments, across)) voice.sound(c.cue, { gain: c.gain, pan: c.pan, rate: c.rate, delay: c.delay });
    if (battle && !battle.finished) voice.bed(bed.level(moments, real));
    else voice.bed(0);
    if (battle && steps > 0) onFrame(moments);
    if (battle && onField) {
      for (const u of battle.field.ships) {
        const at = drawnPos.get(u.idx);
        if (u.alive && at) headings.face(u.idx, at.x, at.y, fieldYaw(battle, u), delta * speed);
      }
    } else if (siege && battle) headings.observe(siege, delta * speed, (idx) => drawnPos.get(idx));
    else for (const u of units) headings.face(u.idx, u.x, u.y, lineUpYaw(live.side, u.team), 1);
    const drawn = landings.over(units, delta * speed).map((u) => ({ ...u, ...(drawnPos.get(u.idx) ?? {}), h: (flight.current.get(u.idx)?.h ?? SHIP_H) + bobOf(u.idx, clock.elapsedTime) }));
    fx.current?.spawn(wallBreaks(commanderFx.takeBroken(), drawn, (idx) => headings.yaw(idx)));
    fx.current?.step(delta * speed, [
      ...statusMotes(drawn.filter((u) => !u.faded).map((u) => ({ ...u, jammed: u.jammed === true })), clock.elapsedTime),
      ...(siege && !onField ? ruinMotes(siege.buildings, clock.elapsedTime) : []),
      ...wellMotes(battleWells(live)),
      ...cableMotes(battleCables(live), place, clock.elapsedTime),
      ...chargeMotes(battleCharges(live), clock.elapsedTime),
      ...mendMotes(openMends(live, drawn), clock.elapsedTime),
      ...(battle ? wallHeld(battle, commanderFx.walls, drawn, (idx) => headings.yaw(idx)) : []),
    ]);
    exhaust.current?.draw(drawn, headings, clock.elapsedTime, delta, skins);
    rings.current?.draw(tauntRings(live), (idx) => {
      const at = drawnPos.get(idx);
      return at && { ...at, h: (flight.current.get(idx)?.h ?? SHIP_H) + bobOf(idx, clock.elapsedTime) };
    });
    marks.current?.draw({ fields: fieldMarks(live), rings: chosenRings(live), targets: targetMarks(live), moment: moment && drawnMarks(marksAt(moment, live), (idx) => {
      const at = drawnPos.get(idx), f = flight.current.get(idx);
      return at && { ...at, h: f?.h ?? SHIP_H };
    }) }, clock.elapsedTime);
    // Each role moves in its own way: an offset on what is drawn, never on the engine's place (shadows stay under the place).
    const moved = drawn.map((u) => {
      if (u.fall) return u;
      const m = roleMotion(u.ship, u.idx, clock.elapsedTime, clock.elapsedTime - (lastAct.get(u.idx) ?? Number.NEGATIVE_INFINITY), headings.yaw(u.idx));
      return { ...u, x: u.x + m.dx, y: u.y + m.dz, h: u.h + m.dh, pitch: m.pitch, spin: m.spin };
    });
    shadows.current?.draw(drawn.filter((u) => !u.faded).map((u) => ({ ship: u.ship, commander: u.commander, x: u.x, y: u.y, h: u.h, yaw: headings.yaw(u.idx) })));
    bases.current?.draw(moved.filter((u) => !u.faded && !u.fall));
    numbers.current?.frame(clock.elapsedTime);
    hulls.current?.draw(moved, headings, clock.elapsedTime);
    commanderHulls.current?.draw(moved, headings, clock.elapsedTime);
    if (!siege) return;
    const hurt = new Set<string>();
    const smoky = new Set<string>();
    const burning = new Set<string>();
    SCREEN_UP.setFromMatrixColumn(camera.matrixWorld, 1).setY(0);
    if (SCREEN_UP.lengthSq() < 1e-6) SCREEN_UP.set(0, 0, -1);
    SCREEN_UP.normalize();
    for (const u of drawn) {
      // A hit is a drop in either the hull or a Shield's barrier (K1b); the bars show just after one (review B2).
      const was = struck.current.get(u.idx);
      const now = u.health + (u.guard ?? 0);
      if (was && now < was.level - 1e-6) was.at = clock.elapsedTime;
      if (!was) struck.current.set(u.idx, { level: now, at: Number.NEGATIVE_INFINITY, ghost: u.health });
      else was.level = now;
      const since = clock.elapsedTime - (struck.current.get(u.idx)?.at ?? Number.NEGATIVE_INFINITY);
      // What the last hits took melts behind the bar even while it is hidden, so a bar that comes back starts true.
      const mark = struck.current.get(u.idx)!;
      mark.ghost = barGhost(mark.ghost, u.health, since, delta * speed);
      const worn = u.guard !== undefined && u.guard < 1 && since < BAR_HOLD_S;
      // Commander Ships always display their wider Hero HP bar; regular ships show when hurt or low.
      if (!u.commander && !barShown(u.health, since) && !worn && u.back === undefined) continue;
      const key = `u${String(u.idx)}`;
      // Off the hull toward the screen's top, clear of it and of its mark: seen straight down a bar only raised over
      // the hull sat on the mark (owner 2026-12-09 R4).
      const lift = u.commander ? unitLook(u) * 0.55 + 0.5 : SHIP_BAR.lift(u.ship);
      const top = world(u.x, u.y, u.h + unitLook(u) * 0.35).addScaledVector(SCREEN_UP, lift);
      barAt(key, top, SHIP_BAR.wide * (u.commander ? 1.72 : 1), u.health, u.team === 'ATTACK' ? ALLY_BAR : FOE_BAR, mark.ghost);
      hurt.add(key);
      // The barrier: a thin cold bar over the hull's; empty while broken.
      // A broken one (R3): its return counted in dashes that light in turn, where the bar was.
      if (u.guard !== undefined) {
        const at = top.addScaledVector(SCREEN_UP, SHIP_BAR.high * 0.9);
        if (u.back === undefined) {
          barAt(`${key}g`, at, SHIP_BAR.wide, u.guard, GUARD_BAR);
          hurt.add(`${key}g`);
        } else {
          SIDE.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
          for (const [i, d] of refillDashes(u.back).entries()) {
            const dash = `${key}g${String(i)}`;
            barAt(dash, at.clone().addScaledVector(SIDE, (d.from + d.width / 2 - 0.5) * SHIP_BAR.wide), SHIP_BAR.wide * d.width, d.lit, GUARD_BAR);
            hurt.add(dash);
          }
        }
      }
    }
    // A struck wall piece shows what is left of it, like a building (owner 2026-12-15), a short bar over the piece.
    for (const w of wallBars(siege)) {
      const key = `w${String(w.tile)}`;
      barAt(key, world(w.x, w.y, 1.6), 1.1, w.health, FOE_BAR);
      hurt.add(key);
    }
    for (const b of buildingBars(siege)) {
      const key = `b${b.id}`;
      barAt(key, world(b.x, b.y, b.size * 0.95 + 0.4), Math.max(1.8, b.size * 0.85), b.health, FOE_BAR);
      hurt.add(key);
      if (b.smoking && !plumes.current.has(b.id)) {
        const texture = smoke.clone();
        texture.repeat.set(1 / 8, 1 / 8);
        texture.needsUpdate = true;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: SMOKE_TINT, depthWrite: false, transparent: true, opacity: 0.85 }));
        const size = b.size * 0.95;
        sprite.scale.set(size, size * 1.4, 1);
        // Rising out of the roof: the plume's foot sits on the model's top.
        sprite.position.copy(world(b.x, b.y, b.size * 0.55 + size * 0.55));
        root.add(sprite);
        plumes.current.set(b.id, { sprite, texture, age: (b.x * 7 + b.y * 3) % 1 });
      }
      smoky.add(b.id);
      if (b.burning && !fires.current.has(b.id)) {
        const texture = fire.clone();
        texture.repeat.set(1 / 6, 1 / 6);
        texture.needsUpdate = true;
        // Drawn over the building's own picture (it stands at the same depth), like the bar.
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
        sprite.renderOrder = 4;
        const size = b.size * 0.7;
        sprite.scale.set(size, size * 1.25, 1);
        // Out of the roof, under the plume that rises above it.
        sprite.position.copy(world(b.x, b.y, b.size * 0.5 + size * 0.35));
        root.add(sprite);
        fires.current.set(b.id, { sprite, texture, age: (b.x * 3 + b.y * 7) % 1 });
      }
      if (b.burning) burning.add(b.id);
    }
    dropBars(hurt);
    for (const [id, p] of plumes.current) {
      if (!smoky.has(id)) { root.remove(p.sprite); p.sprite.material.dispose(); p.texture.dispose(); plumes.current.delete(id); continue; }
      p.age = (p.age + delta / 1.6) % 1;
      const frame = Math.floor(p.age * SMOKE_FRAMES);
      p.texture.offset.set((frame % 8) / 8, 1 - (Math.floor(frame / 8) + 1) / 8);
    }
    for (const [id, p] of fires.current) {
      if (!burning.has(id)) { root.remove(p.sprite); p.sprite.material.dispose(); p.texture.dispose(); fires.current.delete(id); continue; }
      p.age = (p.age + delta / 0.9) % 1;
      const frame = Math.floor(p.age * FIRE_FRAMES);
      p.texture.offset.set((frame % 6) / 6, 1 - (Math.floor(frame / 6) + 1) / 6);
    }
  });

  return (
    <>
      <group ref={group} />
      <FieldFrames live={live} side={live.battle?.side ?? live.side} stage={frameStage(live)} />
      <TauntRings ref={rings} />
      <SkinAssetBoundary fallback={null}><BattleMarks ref={marks} /></SkinAssetBoundary>
      <Exhaust ref={exhaust} />
      <GroundShadows ref={shadows} />
      <TeamBases ref={bases} />
      <Hulls ref={hulls} skins={skins} />
      <Suspense fallback={null}><CommanderHulls ref={commanderHulls} commanders={activeCommanders} /></Suspense>
      <CommanderPlates live={live} />
      <AbilityReach live={live} />
      <BattleNumbers ref={numbers} />
      {/* agy's model loads on its own: the battle never waits for it. */}
      <SkinAssetBoundary fallback={null}><Suspense fallback={null}><Rocket live={live} wound={wound} speed={speed} spawn={(m) => fx.current?.spawn(m)} clanFlag={clanFlag} sound={voice.sound} /></Suspense></SkinAssetBoundary>
      {live.fieldOnly && <SkinAssetBoundary fallback={null}><Suspense fallback={null}><MotherShip live={live} speed={speed} spawn={(m) => fx.current?.spawn(m)} sound={voice.sound} /></Suspense></SkinAssetBoundary>}
      <Chunks ref={chunks} pace={pace} />
      <Wrecks ref={wrecks} pace={pace} />
      <CapsuleZones live={live} />
      <SiegeFx ref={fx} />
    </>
  );
}

interface ChunksHandle { burst: (x: number, z: number) => void }

const PLACE = new THREE.Matrix4();
const AT = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const RIGHT = new THREE.Vector3();
const SIDE = new THREE.Vector3();
/** The screen's top as a way along the ground, this frame. */
const SCREEN_UP = new THREE.Vector3();
const LEAN = new THREE.Euler();
const SIZE = new THREE.Vector3();

/** Pieces of a fallen building: thrown up and out, falling slowly, gone where they land. */
function Chunks({ ref, pace }: { ref: Ref<ChunksHandle>; pace: RefObject<number> }) {
  const kit = useKitMesh(KIT_OBSTACLES.DEBRIS?.node ?? '', FX_KIT);
  const im = useRef<THREE.InstancedMesh>(null);
  const flying = useRef<{ x: number; z: number; vx: number; vy: number; vz: number; spin: number; size: number; age: number }[]>([]);
  useImperativeHandle(ref, () => ({
    burst: (x, z) => {
      for (let i = 0; i < 8; i++) {
        const way = (i / 8) * Math.PI * 2 + x;
        const out = 1.6 + ((i * 37) % 10) / 6;
        flying.current.push({ x, z, vx: Math.cos(way) * out, vz: Math.sin(way) * out, vy: 4 + ((i * 53) % 10) / 4, spin: 3 + i, size: 0.3 + ((i * 29) % 10) / 40, age: 0 });
      }
      flying.current = flying.current.slice(-CHUNKS);
    },
  }), []);
  useFrame((_, delta) => {
    const mesh = im.current;
    if (!mesh || !kit) return;
    flying.current = flying.current.filter((c) => { c.age += delta * pace.current; return c.age < CHUNK_S; });
    flying.current.forEach((c, i) => {
      const t = c.age;
      TURN.setFromEuler(LEAN.set(c.spin * t, c.spin * t * 0.7, 0));
      PLACE.compose(AT.set(c.x + c.vx * t, Math.max(0.05, 0.8 + c.vy * t - 4.6 * t * t), c.z + c.vz * t), TURN, SIZE.set(c.size, c.size, c.size)).multiply(kit.mesh.matrixWorld);
      mesh.setMatrixAt(i, PLACE);
    });
    mesh.count = flying.current.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (!kit) return null;
  return <instancedMesh ref={im} args={[kit.mesh.geometry, kit.material, CHUNKS]} count={0} frustumCulled={false} raycast={() => undefined} />;
}

interface WrecksHandle { add: (pieces: readonly WreckPiece[]) => void }
const WRECKS = 160;

/**
 * What is left of the ships lost (review 2026-12-15 C4; VFX brief). What happens: a lost hull's torn plates fall from
 * where it flew and lie scorched on the floor for a while, then sink out. Asset: the fx kit's `DEBRIS` chunks, burnt
 * dark. Why: the field keeps the battle's cost in sight; before, it was bare 30 s in, as if nothing had died.
 */
function Wrecks({ ref, pace }: { ref: Ref<WrecksHandle>; pace: RefObject<number> }) {
  const kit = useKitMesh(KIT_OBSTACLES.DEBRIS?.node ?? '', FX_KIT);
  const burnt = useMemo(() => {
    if (!kit) return null;
    const m = kit.material.clone();
    if ('color' in m && m.color instanceof THREE.Color) m.color.multiplyScalar(0.55);
    return m;
  }, [kit]);
  useLayoutEffect(() => () => burnt?.dispose(), [burnt]);
  const im = useRef<THREE.InstancedMesh>(null);
  const lying = useRef<{ piece: WreckPiece; age: number }[]>([]);
  useImperativeHandle(ref, () => ({
    add: (pieces) => { lying.current = [...lying.current, ...pieces.map((piece) => ({ piece, age: 0 }))].slice(-WRECKS); },
  }), []);
  useFrame((_, delta) => {
    const mesh = im.current;
    if (!mesh || !kit) return;
    lying.current = lying.current.filter((w) => { w.age += delta * pace.current; return w.age < WRECK_S; });
    lying.current.forEach((w, i) => {
      const at = pieceAt(w.piece, w.age);
      const size = w.piece.size;
      TURN.setFromEuler(LEAN.set(at.turn, at.turn * 0.6, at.turn * 0.3));
      PLACE.compose(AT.set(at.x, at.y, at.z), TURN, SIZE.set(size, size * 0.6, size)).multiply(kit.mesh.matrixWorld);
      mesh.setMatrixAt(i, PLACE);
    });
    mesh.count = lying.current.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (!kit || !burnt) return null;
  return <instancedMesh ref={im} args={[kit.mesh.geometry, burnt, WRECKS]} count={0} frustumCulled={false} raycast={() => undefined} />;
}

