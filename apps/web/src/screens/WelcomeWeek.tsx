import { WELCOME_WEEK } from '@astera/rules';
import type { TFunction } from 'i18next';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useOpenWelcome, useWelcome } from '../api/queries.js';
import { Glyph, POD_ART } from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { roughDuration, useNow } from '../lib/time.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { describe, useToast } from '../ui/Toast.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { flyResource } from '../v2base/flyResource.js';
import { SkinReveal } from './SkinReveal.js';
import { SkinStage } from './SkinStage.js';
import { featuredSkin, welcomeBoard, welcomeSkins, type WelcomeCell, type WelcomeSkin } from './welcomeBoard.js';
import { WELCOME_SKINS, isWelcomeSkin, type WelcomeSkinId } from './welcomeSkins.js';
import './welcome.css';

/*
  VFX brief (owner 2026-11-23 item 8 / A4, 2026-12-23):
  - What happens: a supply capsule stands in its bay; the hold strains its clamps, the lid is thrown open with hard sparks
    off the seal, and what it held flies to the top bar.
  - From the library: `pod-closed/open.webp`, the resources' own art. A look's box shows the look (`SkinReveal` has its moment).
  - Why it tells this event: the sparks come off the metal of the lid; no light is there without a source.
*/
/** As long as a launch's hold: one gesture that cannot happen by accident. */
const HOLD_MS = 600;
/** The lid's flight and the haul's leap, before the box reads as opened. */
const OPEN_MS = 1_100;
/** How long the purse stays over the board. */
const POURED_MS = 2_600;
const SPARKS = Array.from({ length: 8 }, (_, i) => ({ '--a': `${String(i * 45 + 20)}deg`, animationDelay: `${String((i % 3) * 30)}ms` }) as CSSProperties);

interface Purse { alloy: number; crystal: number; deuterium?: number; gems?: number; cosmeticId?: string }

function Holds({ holds }: { holds: Purse }) {
  const { t } = useTranslation();
  const resources = holds.deuterium && holds.deuterium > 0
    ? (['crystal', 'alloy', 'deuterium'] as const)
    : (['crystal', 'alloy'] as const);
  return (
    <span className="ww-holds">
      {resources.map(resource => {
        const amount = resource === 'deuterium' ? (holds.deuterium ?? 0) : holds[resource];
        return (
          <span key={resource} className={`ww-hold ww-hold--${resource}`} aria-label={`${compact(amount)} ${t(`vocabulary.resource.${resource}`)}`}>
            <img src={RESOURCE_ART[resource]} alt="" draggable={false} />
            {compact(amount)}
          </span>
        );
      })}
      {holds.gems && holds.gems > 0 ? (
        <span className="ww-hold ww-hold--gems" data-gem-reward="" aria-label={`${compact(holds.gems)} ${t('skins.gemsTab')}`}>
          <img src={V2_ART.gem} alt="" draggable={false} />
          {compact(holds.gems)}
        </span>
      ) : null}
    </span>
  );
}

/** The capsule in its bay; the box of a look shows the look itself. */
function Crate({ skin, opened, opening }: { skin: WelcomeSkinId | null; opened: boolean; opening: boolean }) {
  return (
    <span className="ww-crate" aria-hidden="true">
      <img className="ww-pod" src={skin ? WELCOME_SKINS[skin].art : opened || opening ? POD_ART.open : POD_ART.closed} alt="" draggable={false} />
      {opening && !skin && SPARKS.map((style, i) => <span key={i} className="ww-spark" style={style} />)}
    </span>
  );
}

/** "3 boxes left", "Open it now": how far a look is. */
const farOf = (t: TFunction, skin: WelcomeSkin): string =>
  skin.state === 'owned' ? t('rewards.welcome.owned')
    : skin.state === 'ready' ? t('rewards.welcome.openNow')
      : skin.state === 'next' ? t('rewards.welcome.inNext') : t('rewards.welcome.left', { count: skin.left });

/**
 * THE LOOKS OF THE WEEK ON THEIR STAGE (owner 2026-12-23; UI-13 one subject, large). The next one not yet won stands
 * there live, with where it shows and how many boxes are left to it; a tap on the other one turns the stage to it.
 */
function Show({ skins, live }: { skins: readonly (WelcomeSkin & { id: WelcomeSkinId })[]; live: boolean }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<WelcomeSkinId | null>(null);
  const shown = skins.find((skin) => skin.id === picked) ?? skins.find((skin) => skin.id === featuredSkin(skins).id);
  if (!shown) return null;
  const { name, where } = WELCOME_SKINS[shown.id];
  return (
    <div data-testid="welcome-stage" className="ww-show">
      <SkinStage id={shown.id} live={live} />
      <p className="ww-show__tag gk-label">{t('rewards.welcome.prize')}</p>
      <div className="ww-show__picks">
        {skins.map((skin) => (
          <button key={skin.id} type="button" className="ww-show__pick" aria-pressed={skin.id === shown.id}
            aria-label={`${t(WELCOME_SKINS[skin.id].name)}. ${farOf(t, skin)}`}
            onClick={() => { playSound('tab'); haptic('tap'); setPicked(skin.id); }}>
            <img src={WELCOME_SKINS[skin.id].art} alt="" draggable={false} />
            {skin.state === 'owned' ? <Glyph id="check" /> : <span className="gk-num">{skin.box}</span>}
          </button>
        ))}
      </div>
      <div className="ww-show__told">
        <div className="ww-show__words">
          <h4 className="ww-show__name gk-display gk-outlined">{t(name)}</h4>
          <p className="ww-show__where">{t(where)}</p>
        </div>
        <span className="ww-show__far" data-state={shown.state}>{farOf(t, shown)}</span>
      </div>
    </div>
  );
}

/** One kind after the other, or they leave as a single heap and only the last is seen. */
const FLY_STEP_MS = 130;

/** What was in the box flies to its place in the top bar (UI-06); without a bar on screen nothing flies. */
function flyHome(purse: Purse, from: DOMRect | undefined): void {
  if (!from) return;
  const kinds = [...(['crystal', 'alloy', 'deuterium'] as const).filter((kind) => (purse[kind] ?? 0) > 0), ...((purse.gems ?? 0) > 0 ? ['gem' as const] : [])];
  kinds.forEach((kind, i) => { window.setTimeout(() => { flyResource(kind, from, 4); }, i * FLY_STEP_MS); });
}

function Box({ cell, opening, fresh, guideTarget = false, onOpen }: { cell: WelcomeCell; opening: boolean; fresh: boolean; guideTarget?: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const title = t('rewards.welcome.title', { box: cell.box, of: WELCOME_WEEK.boxes });
  const state = opening ? 'ready' : cell.state;
  const wait = cell.state === 'waiting' && cell.readyInMs !== null ? t('rewards.welcome.wait', { time: roughDuration(cell.readyInMs / 60_000) }) : null;

  const stop = (): void => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const commit = (): void => { stop(); onOpen(); };
  const start = (): void => {
    if (timer.current !== null) return;
    playSound('rattle');
    haptic('tap');
    setHolding(true);
    timer.current = window.setTimeout(() => { timer.current = null; commit(); }, HOLD_MS);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    commit();
  };
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const skin = isWelcomeSkin(cell.cosmeticId) ? cell.cosmeticId : null;
  const face = (
    <>
      <span className="ww-num">{cell.box}</span>
      {state === 'opened' && <span className="ww-check"><Glyph id="check" className="gk-glyph" /></span>}
      <Crate skin={skin} opened={state === 'opened'} opening={opening} />
      {wait && <span className="ww-wait"><Glyph id="clock" className="gk-glyph" />{wait}</span>}
      <span className="ww-foot">
        {cell.big && <span className="ww-big">{t('rewards.welcome.big')}</span>}
        {skin && <span className="ww-skin">{t(WELCOME_SKINS[skin].name)}</span>}
        {cell.holds && <Holds holds={cell.holds} />}
        {/* The plate under the thumb: hold here. */}
        {state === 'ready' && !opening && <span className="ww-plate">{t('rewards.welcome.hold')}</span>}
      </span>
    </>
  );
  const marks = {
    'data-testid': `welcome-box-${String(cell.box)}`,
    'data-state': opening ? 'opening' : cell.state,
    ...(cell.big ? { 'data-big': '' } : {}),
    ...(skin ? { 'data-look': skin } : {}),
    ...(fresh ? { 'data-fresh': '' } : {}),
  };
  if (cell.state === 'ready' || opening) {
    const purse = cell.holds ? `${compact(cell.holds.crystal)} ${t('vocabulary.resource.crystal')}, ${compact(cell.holds.alloy)} ${t('vocabulary.resource.alloy')}` : '';
    return (
      <div className="ww-cell" {...marks} {...(holding ? { 'data-holding': '' } : {})} {...(guideTarget && cell.state === 'ready' && !opening ? { 'data-tutorial-target': 'active' } : {})}>
        <button type="button" className="ww-hit" disabled={opening}
          aria-label={`${title} · ${t('rewards.welcome.ready')}. ${t('rewards.welcome.hold')}: ${purse}`}
          onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
          onKeyDown={onKeyDown} onContextMenu={(event) => { event.preventDefault(); }}>
          {face}
        </button>
      </div>
    );
  }
  const said = cell.state === 'opened' ? t('rewards.welcome.opened') : wait ?? t('rewards.welcome.later');
  return <div className="ww-cell" role="group" aria-label={`${title} · ${said}`} {...marks}>{face}</div>;
}

/**
 * NEW COMMANDER 7 DAYS AS ONE BOARD (owner 2026-11-18: "7 günlük ödül tablosu", after the boards of
 * other games; 2026-12-23: the looks are what draws a player back). The next look stands live over the week; under it the
 * opened boxes, the one to open now with what it holds, the wait for the next, and those ahead, the two that hold a look
 * drawn as the look. The ready box opens where it stands, with the crate's own hold. `titled` off: the host names it.
 */
export function WelcomeWeek({ titled = true, guideClaim = false, onOpened }: { titled?: boolean; guideClaim?: boolean; onOpened?: (box: number) => void }) {
  const { t } = useTranslation();
  const baseGame = useBaseGame() !== null;
  const say = useToast();
  const welcome = useWelcome().data?.welcome;
  const nearReady = welcome?.readyAt != null && welcome.readyAt.getTime() - Date.now() < 60_000;
  const now = useNow(nearReady ? 1_000 : 30_000);
  const open = useOpenWelcome();
  const [opening, setOpening] = useState<number | null>(null);
  /** The box just opened: its stamp lands once, not on every visit. */
  const [fresh, setFresh] = useState<number | null>(null);
  const [poured, setPoured] = useState<Purse | null>(null);
  const [won, setWon] = useState<{ skin: WelcomeSkinId; purse: Purse } | null>(null);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The server's answer first: a box offered again meanwhile would take a second press, and lose the first one's answer.
    if (opening === null || open.isPending) return undefined;
    const done = window.setTimeout(() => { setFresh(opening); setOpening(null); }, OPEN_MS);
    return () => { window.clearTimeout(done); };
  }, [opening, open.isPending]);
  useEffect(() => {
    if (!poured) return undefined;
    const clear = window.setTimeout(() => { setPoured(null); }, POURED_MS);
    return () => { window.clearTimeout(clear); };
  }, [poured]);

  const board = welcomeBoard(welcome, now, baseGame);
  if (!board || (welcome?.box == null && opening === null && !poured && !won)) return null;
  const opened = board.filter(cell => cell.state === 'opened').length;
  const looks = welcomeSkins(board).flatMap(skin => (isWelcomeSkin(skin.id) ? [{ ...skin, id: skin.id }] : []));

  const openBox = (box: number) => {
    playSound('crate');
    haptic('commit');
    setOpening(box);
    open.mutate(undefined, {
      onSuccess: (result) => {
        const { cosmeticId } = result.granted;
        if (isWelcomeSkin(cosmeticId)) {
          setOpening(null);
          setWon({ skin: cosmeticId, purse: result.granted });
        } else {
          setPoured(result.granted);
          flyHome(result.granted, grid.current?.querySelector(`[data-testid="welcome-box-${String(box)}"] .ww-crate`)?.getBoundingClientRect());
        }
        onOpened?.(box);
      },
      onError: (error) => { setOpening(null); say(describe(error), 'error'); },
    });
  };

  return (
    <section data-testid="welcome-week" className="ww" aria-label={t('rewards.welcome.board')}>
      {titled && (
        <header className="ww-head">
          <h3 className="v2-legend">{t('rewards.welcome.board')}</h3>
          <span className="ww-count gk-num">{opened}/{WELCOME_WEEK.boxes}</span>
        </header>
      )}
      {looks.length > 0 && <Show skins={looks} live={won === null} />}
      <div className="ww-intro">
        {!titled && <span className="ww-count gk-num">{opened}/{WELCOME_WEEK.boxes}</span>}
        <p data-testid="welcome-rule" className="ww-rule">{t('rewards.welcome.rule', { gap: WELCOME_WEEK.gapHours })}</p>
      </div>
      <div ref={grid} className="ww-grid">
        {board.map(cell => <Box key={cell.box} cell={cell} opening={opening === cell.box} fresh={fresh === cell.box} guideTarget={guideClaim} onOpen={() => { openBox(cell.box); }} />)}
      </div>
      {poured && (
        <p data-testid="welcome-poured" className="ww-poured" aria-live="polite">
          {t('rewards.welcome.poured', {
            purse: [
              `+${compact(poured.crystal)} ${t('vocabulary.resource.crystal')}`,
              `+${compact(poured.alloy)} ${t('vocabulary.resource.alloy')}`,
              ...(poured.deuterium && poured.deuterium > 0 ? [`+${compact(poured.deuterium)} ${t('vocabulary.resource.deuterium')}`] : []),
              ...(poured.gems && poured.gems > 0 ? [`+${compact(poured.gems)} ${t('skins.gemsTab')}`] : []),
            ].join(' · '),
          })}
        </p>
      )}
      {won && <SkinReveal id={won.skin} onClose={(from) => { setWon(null); flyHome(won.purse, from); }}><Holds holds={won.purse} /></SkinReveal>}
    </section>
  );
}
