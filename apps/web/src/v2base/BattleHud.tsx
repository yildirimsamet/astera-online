import { useState, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { commanderEdge, type CapsuleType, type CommanderHull, type ModuleId, type ShipType, type StoredResource, type WornModule } from '@astera/rules/base2d';
import type { TFunction } from 'i18next';
import { FIELD_FOCUS_MAX } from '@astera/rules/siege2d';
import { COMMANDER, COMMANDER_CARD, anyPlaced, canFocus, commanderCard, focusLeft, focusWait, orderable, scoutTray, type HeroAbilityStatus, type LiveRaid, type TrayCard } from './liveRaid.js';
import { BattleScore, DeployBand, Dialog, FloatWord, ForceBalance, GameButton, Glyph, HaulList, HeroAbilityButton, PickLine, SkillBar, SkillButton, TroopCard } from '../game-ui/index.js';
import { compact, full } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { CAPSULE_ART } from './art.js';
import { shieldLine, type ShieldCost } from './ownShield.js';
import { PartDialog, usePartViews } from './PartDialog.js';
import { useShipArt } from './shipSkin.js';
import { ABILITY_ACCENT, ABILITY_ART, COMMANDER_PORTRAIT } from './commanderRunway.js';
import { troopPick } from './troopPick.js';
import './troopPick.css';

/**
 * THE BATTLE'S SCREEN, one layout for the live raid, the practice and the replay (owner 2026-12-03, 7): the haul top
 * left, the clock top centre, and over the rack the way out on the left and the score on the right. The field is the
 * rest: nothing lies over the middle of it but a word that says why a finger did nothing.
 */
export interface BattleHudProps {
  clock: { label: string; value: string } | null;
  score: { percent: number; stars: number } | null;
  /** `fill`, how full the cargo rocket is (0–1, owner 2026-12-17): given, the rocket stands beside the lines. */
  haul: { title: string; amounts: Readonly<Record<StoredResource, number>>; fill?: number | undefined;
    /** Before the battle, all the base has: `amounts` is what of it fits in the rocket (owner 2026-12-22). */
    base?: Readonly<Record<StoredResource, number>> | undefined } | null;
  /** The fleet's cards; `parts`, what the type wears (owner 2026-12-15), frozen when the fleet left. */
  tray: readonly { ship: ShipType; left: number; level: number; parts?: readonly WornModule[] }[];
  /** My Commander Ship's card, the first in the strip (phase 14 D2); null when none came. */
  commander?: ReturnType<typeof commanderCard>;
  selected: TrayCard | null;
  onSelect: (card: TrayCard) => void;
  capsules?: readonly { capsule: CapsuleType; left: number }[];
  selectedCapsule?: CapsuleType | null;
  onSelectCapsule?: (capsule: CapsuleType) => void;
  /** Commander Ship manual active ability status (fixed slot beside capsules; never shifts on death). */
  hero?: HeroAbilityStatus | null;
  onTriggerHero?: () => void;
  word: { id: number; text: string } | null;
  hint: string | null;
  /** The way out; `ask` makes sure first (a battle under way). Calm `tone` (steel/self) evacuates without danger framing. */
  out: { label: string; ask: boolean; onOut: () => void; note?: string | undefined; tone?: 'danger' | 'steel' | 'self' | undefined; ribbon?: string | undefined } | null;
  /** Who is winning: each side's share of what it began with. */
  force?: { ours: number; theirs: number } | null;
  /** A key beside the way out (the replay's speed). */
  extra?: ReactNode;
  /** Lining up, the attack button. */
  plan?: PlanStep | null;
  /** A field touched, made sure of. */
  ask?: SideAsk | null;
  /** The enemy's Commander Ship, while the base is scouted and the fleet lined up. */
  foe?: FoeLine | null;
  /** The line over the cards (what the finger does now); replaces the chosen card's line. */
  pickText?: string | null;
  /** The ship cards are shut (liveRaid `cardsLocked`): greyed, no reticle; the capsule cards stay open. */
  locked?: boolean;
  /** Optional drag-to-deploy pointer handler during formation phase. */
  onCardDragStart?: (card: TrayCard, event: PointerEvent<HTMLButtonElement>) => void;
  /** Suppresses synthetic click immediately after a card drag-and-drop finishes. */
  wasDragClick?: () => boolean;
}

export interface PlanStep {
  action: string;
  /** Null while the plan is on its way. */
  onAction: (() => void) | null;
  /** Disabled until the commander places at least one ship on the field. */
  disabled?: boolean;
  /** What starting the battle costs the commander's own shield: said over the key, and asked about (owner 2026-12-22). */
  shield?: ShieldCost | null;
  /** Which of the week's attacks the press spends (C3): said over the key. */
  spends?: { nth: number; max: number } | null;
}

/** "Attack from this field?" (owner 2026-12-07): a field touched is made sure of first. */
export interface SideAsk { ribbon: string; note: string; yes: string; no: string; onYes: () => void; onNo: () => void }

/** Who the enemy's Commander Ship is and which of the two beats the other: a fact of the hulls, no word on who wins the fight. */
export interface FoeLine { name: string; level: string; edge: string | null; tone: 'good' | 'warn' | 'even' }
export const foeLine = (s: LiveRaid, t: TFunction): FoeLine | null => duelLine(s.commander?.hull, s.defence?.commander, t);
export function duelLine(mine: CommanderHull | undefined, foe: { hull: CommanderHull; level: number } | undefined, t: TFunction): FoeLine | null {
  if (!foe) return null;
  const tone = !mine ? 'even' : commanderEdge(mine, foe.hull) > 1 ? 'good' : commanderEdge(foe.hull, mine) > 1 ? 'warn' : 'even';
  return {
    name: t(`base2.commander.hulls.${foe.hull}.name`), level: t('base2.commander.level', { level: foe.level }), tone,
    edge: !mine ? null : tone === 'even' ? t('base2.commander.duel.same') : t(`base2.commander.duel.${tone === 'good' ? 'wins' : 'loses'}.${mine}`),
  };
}

export const FoeShip = ({ foe }: { foe: FoeLine }) => (
  <p data-foe-ship className="v2-battle__foe" data-tone={foe.tone}>
    <b className="gk-display">{foe.name}</b><span>{foe.level}</span>{foe.edge && <strong>{foe.edge}</strong>}
  </p>
);

/** What fleet place `k` is called: the Commander Ship by its own name. */
const nameOf = (s: LiveRaid, k: number, t: TFunction): string =>
  k !== COMMANDER ? t(`base2.ships.${s.fleet[k]!.ship}`) : s.commander ? t(`base2.commander.hulls.${s.commander.hull}.name`) : '';

/**
 * The scout's HUD (owner 2026-12-07): no buttons for the field, the ground is touched; a field touched is asked about;
 * lining up, the cards hold the ships still to place, and only what is placed attacks (owner 2026-12-31). One place for both raid screens.
 */
export function scoutHud(s: LiveRaid, t: TFunction, on: { yes: () => void; no: () => void; attack: (() => void) | null; shield?: ShieldCost | null; spends?: PlanStep['spends'] }): {
  pickText: string; plan: PlanStep | null; ask: SideAsk | null; tray: { ship: ShipType; left: number; level: number }[]; commander: ReturnType<typeof commanderCard>; foe: FoeLine | null;
} {
  if (s.step === 'SIDE') {
    const side = t(`base2.battle.sides.${s.side}`);
    return {
      pickText: t('base2.battle.pickSide'), plan: null, tray: [], commander: null, foe: s.asking ? foeLine(s, t) : null,
      ask: s.asking ? { ribbon: t('base2.battle.askSide', { side }), note: t('base2.battle.askSideNote'), yes: t('base2.battle.fromSide'), no: t('base2.battle.notHere'), onYes: on.yes, onNo: on.no } : null,
    };
  }
  const tray = scoutTray(s);
  const lead = commanderCard(s);
  const card = s.chosenType === COMMANDER_CARD ? lead && { name: nameOf(s, COMMANDER, t), left: lead.left }
    : tray.filter((c) => c.ship === s.chosenType).map((c) => ({ name: t(`base2.ships.${c.ship}`), left: c.left }))[0];
  return {
    // The Commander Ship down and no ship with it: why the key is shut comes before what to place.
    pickText: s.commanderPlace && !anyPlaced(s) && s.chosenType === null ? t('base2.battle.notAlone') : card ? t('base2.battle.placeHow', { name: card.name, left: card.left })
      : t([...tray, ...lead ? [lead] : []].some((c) => c.left > 0) ? 'base2.battle.pickCard' : 'base2.battle.allPlaced'),
    plan: { action: t('base2.live.attack'), onAction: on.attack, disabled: !anyPlaced(s), shield: on.shield ?? null, spends: on.spends ?? null }, ask: null, tray, commander: lead, foe: foeLine(s, t),
  };
}

/**
 * On the field, the focus orders left and the wait until the next in a few words, or the chosen waiting for a foe (owner
 * 2026-12-15, short 2026-12-31). Off the field: none.
 */
export function fieldPick(s: LiveRaid, t: TFunction): string | null {
  if (s.battle?.phase !== 'FIELD') return null;
  const left = focusLeft(s);
  if (left > 0 && !canFocus(s)) return t('base2.battle.focusWait', { seconds: Math.ceil(focusWait(s)) });
  if (left <= 0 || s.chosen.length === 0) return t('base2.battle.focusReady', { left, max: FIELD_FOCUS_MAX });
  const going = orderable(s), first = going[0];
  return first === undefined ? t('base2.refuse.REPAIR_ORDER')
    : t('base2.battle.focusChosen', { name: nameOf(s, first, t), count: going.length, left, max: FIELD_FOCUS_MAX });
}

/** The line of a battle under way, one for every screen that shows one: on the field `fieldPick`, in the siege that a finger sends the chosen at a building. */
export function battlePick(s: LiveRaid, t: TFunction): string | null {
  const first = s.chosen[0];
  return fieldPick(s, t) ?? (first === undefined ? null : t('base2.battle.chosen', { name: nameOf(s, first, t), count: s.chosen.length }));
}

const RESOURCES = [
  { id: 'ALLOY', art: RESOURCE_ART.alloy, label: 'statusBar.alloyLabel' },
  { id: 'CRYSTAL', art: RESOURCE_ART.crystal, label: 'statusBar.crystalLabel' },
  { id: 'DEUTERIUM', art: RESOURCE_ART.deuterium, label: 'statusBar.deuteriumLabel' },
] as const;

export function BattleHud({ clock, score, haul, tray, commander = null, selected, onSelect, onCardDragStart, wasDragClick, capsules = [], selectedCapsule = null, onSelectCapsule, hero = null, onTriggerHero, word, hint, out, extra, force = null, plan = null, ask = null, foe = null, pickText, locked = false }: BattleHudProps) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [spending, setSpending] = useState(false);
  const [part, setPart] = useState<{ module: ModuleId; level: number } | null>(null);
  const { views } = usePartViews();
  const partsOf = (worn: readonly WornModule[] = []) =>
    views(worn.map((m) => ({ kind: 'PART' as const, module: m.id, level: m.level })), (module, level) => { setPart({ module, level }); });
  // A force meter or a score only runs once the fleet has landed: until then the cards place ships and choose none.
  const battleOn = force !== null || score !== null;
  const chosenShip = tray.find((b) => b.ship === selected);
  const chosenCapsule = capsules.find((c) => c.capsule === selectedCapsule);
  const pick = ask ? `${ask.ribbon} · ${ask.note}` : pickText !== undefined ? pickText : chosenShip
    ? t('base2.battle.pickShip', { name: t(`base2.ships.${chosenShip.ship}`), level: t('base2.card.level', { level: chosenShip.level }), left: chosenShip.left })
    : chosenCapsule ? t('base2.battle.pickCapsule', { name: t(`base2.capsules.items.${chosenCapsule.capsule}.name`), left: chosenCapsule.left }) : null;
  // Before the battle the home fleet stands where the haul's column would: one short line (G-01), beside the rocket that
  // sets how much of it can be taken (owner 2026-12-22).
  const row = !battleOn;
  // Choosing a field is all there is to do: said on a plate at the top (G-23). With cards or a question it stays over them.
  const brief = !battleOn && !ask && !plan && tray.length === 0 && !commander ? pick : null;
  return (
    <>
      <div className="v2-battle__top" data-row={row || undefined}>
        {haul && <HaulList row={row} title={haul.title} rows={RESOURCES.map((r) => {
          const amount = haul.amounts[r.id], all = haul.base?.[r.id];
          return {
            art: r.art, label: t(r.label), amount, format: row ? compact : full,
            ...(all === undefined ? { value: full(amount) } : { value: t('base2.live.inRocketOf', { taken: full(amount), all: full(all) }), of: { text: compact(all), share: all > 0 ? amount / all : 1 } }),
          };
        })}
          {...(haul.fill !== undefined && (!row || haul.base) ? { cargo: { fill: haul.fill, label: t('base2.live.cargoFill', { percent: Math.round(haul.fill * 100) }) } } : {})} />}
        {(clock !== null || force !== null) && (
          <div className="v2-battle__clock">
            {clock && <span className="gk-display">{clock.label}</span>}
            {clock && <b className="gk-display gk-num">{clock.value}</b>}
            {force && <ForceBalance ours={force.ours} theirs={force.theirs} label={t('base2.battle.force', { ours: Math.round(force.ours * 100), theirs: Math.round(force.theirs * 100) })} />}
          </div>
        )}
        {brief !== null && <p className="v2-battle__brief gk-display">{brief}</p>}
      </div>
      <div className="v2-battle__word">
        <FloatWord word={word} />
      </div>
      <div className="v2-battle__foot">
        {/* What to do comes first, over the keys (owner 2026-12-22, D10-1): under them it stood on the screen's last 12 px.
            One plate with the enemy's ship (design audit A5): bare, both were lost over the rocks and the dashed line. */}
        {((brief === null && pick !== null) || foe) && (
          <div className="v2-battle__say" data-live={battleOn || undefined}>
            <PickLine text={brief === null ? pick : null} />
            {foe && <FoeShip foe={foe} />}
          </div>
        )}
        {/* A touched field is asked about here, not in a window: its home fleet stays in sight (owner 2026-12-08). */}
        {ask && (
          <div className="v2-battle__row" role="group" aria-label={`${ask.ribbon}: ${ask.note}`}>
            <GameButton size="sm" tone="ghost" glyph="back" className="gk-btn--compact" onPress={ask.onNo}>{ask.no}</GameButton>
            <GameButton tone="action" heavy glyph="attack" className="v2-battle__attack" onPress={ask.onYes}>{ask.yes}</GameButton>
          </div>
        )}
        {plan?.shield && !ask && <p data-own-shield className="gk-inote v2-battle__shield" data-tone="warn"><Glyph id="shield" />{shieldLine(plan.shield, t)}</p>}
        {plan?.spends && !ask && <p data-spends className="gk-inote v2-battle__shield"><Glyph id="attack" />{t('base2.mock.spends', plan.spends)}</p>}
        <div className="v2-battle__row" hidden={ask !== null}>
          {out && !ask && (
            <GameButton size="sm" tone={out.tone ?? 'danger'} glyph="back" className="gk-btn--compact" onPress={() => { if (out.ask) setAsking(true); else out.onOut(); }}>{out.label}</GameButton>
          )}
          {extra}
          {hint !== null && <p className="v2-live__hint">{hint}</p>}
          {plan && (
            <GameButton tone="action" heavy glyph="attack" className="v2-battle__attack"
              pending={plan.onAction === null}
              disabledReason={plan.disabled ? plan.action : null}
              onPress={() => { if (plan.disabled) return; if (plan.shield) setSpending(true); else plan.onAction?.(); }}>
              {plan.action}
            </GameButton>
          )}
          {score && <BattleScore percent={score.percent} stars={score.stars} caption={t('base2.live.damage')} label={t('base2.live.scoreOf', { ...score })} />}
        </div>
        {/* Commander Ship active ability (fixed left slot, never shifts) + battle capsules (owner 2026-12-18). */}
        {(hero !== null || capsules.length > 0) && (
          <SkillBar label={t('base2.army.tabs.CAPSULES')}>
            {hero !== null && (
              <HeroAbilityButton
                name={t(`base2.commander.hulls.${hero.hull}.ability.name`)}
                state={!hero.alive ? 'down' : hero.cdSeconds > 0 ? 'wait' : hero.ready ? 'ready' : 'noTarget'}
                says={!hero.alive ? t('base2.commander.down') : hero.cdSeconds > 0 ? t('base2.commander.wait', { s: Math.ceil(hero.cdSeconds) }) : t(hero.ready ? 'base2.commander.ready' : hero.far ? 'base2.commander.far' : 'base2.commander.noTarget')}
                art={ABILITY_ART[hero.hull]}
                accent={ABILITY_ACCENT[hero.hull]}
                hpRatio={hero.hpRatio}
                active={hero.activeSeconds > 0}
                onTrigger={() => { onTriggerHero?.(); }}
              />
            )}
            {capsules.map((c) => (
              <SkillButton key={c.capsule} dataId={c.capsule} name={t(`base2.capsules.items.${c.capsule}.name`)}
                art={CAPSULE_ART[c.capsule].art} accent={CAPSULE_ART[c.capsule].color} left={c.left}
                selected={selectedCapsule === c.capsule} onSelect={() => { onSelectCapsule?.(c.capsule); }} />
            ))}
          </SkillBar>
        )}
        {(tray.length > 0 || commander) && (
          <DeployBand groups={[
            commander && (
              <TroopCard dataId={COMMANDER_CARD} name={t(`base2.commander.hulls.${commander.hull}.name`)} art={COMMANDER_PORTRAIT[commander.hull]} left={commander.left}
                levelLabel={t('base2.commander.level', { level: commander.level })} mark={String(commander.level)} selected={!locked && selected === COMMANDER_CARD}
                pick={troopPick(battleOn && !locked, commander.left, selected === COMMANDER_CARD)} locked={locked}
                onSelect={() => { if (!wasDragClick?.()) onSelect(COMMANDER_CARD); }}
                {...(onCardDragStart ? { onDragStart: (e) => { onCardDragStart(COMMANDER_CARD, e); } } : {})} />
            ),
            tray.map((b) => (
              <TroopCard key={b.ship} dataId={b.ship} name={t(`base2.ships.${b.ship}`)} art={shipArt(b.ship)} left={b.left} level={b.level}
                levelLabel={t('base2.card.level', { level: b.level })} selected={!locked && selected === b.ship} pick={troopPick(battleOn && !locked, b.left, selected === b.ship)} locked={locked}
                onSelect={() => { if (!wasDragClick?.()) onSelect(b.ship); }}
                {...(onCardDragStart ? { onDragStart: (e) => { onCardDragStart(b.ship, e); } } : {})}
                parts={partsOf(b.parts)} />
            )),
          ]} />
        )}
      </div>
      {asking && out && (
        <Dialog ribbon={out.ribbon ?? t('base2.live.endAsk')} tone={out.tone && out.tone !== 'danger' ? 'info' : 'hostile'} onBack={() => { setAsking(false); }}
          actions={<>
            <GameButton tone="ghost" onPress={() => { setAsking(false); }}>{t('base2.live.resume')}</GameButton>
            <GameButton tone={out.tone && out.tone !== 'danger' ? 'self' : 'danger'} onPress={() => { setAsking(false); out.onOut(); }}>{out.label}</GameButton>
          </>}>
          <p>{out.note ?? t('base2.live.endNote')}</p>
        </Dialog>
      )}
      {spending && plan?.shield && plan.onAction && (
        <Dialog ribbon={t(plan.shield.ends ? 'base2.live.shieldEndsAsk' : 'base2.live.shieldCutAsk')} tone="hostile" onBack={() => { setSpending(false); }}
          actions={<>
            <GameButton tone="ghost" onPress={() => { setSpending(false); }}>{t('base2.live.shieldNo')}</GameButton>
            <GameButton tone="action" heavy glyph="attack" onPress={() => { setSpending(false); plan.onAction?.(); }}>{t('base2.live.shieldYes')}</GameButton>
          </>}>
          <p>{shieldLine(plan.shield, t)}</p>
          <p>{t('base2.live.shieldAuto')}</p>
        </Dialog>
      )}
      {part && <PartDialog module={part.module} level={part.level} onClose={() => { setPart(null); }} />}
    </>
  );
}
