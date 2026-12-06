import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CapsuleType, ShipType, StoredResource } from '@astera/rules/base2d';
import { BASE_SIDES, FORMATIONS, type BaseSide, type Formation } from '@astera/rules/siege2d';
import type { TFunction } from 'i18next';
import type { LiveRaid } from './liveRaid.js';
import { BattleScore, Chip, DeployBand, Dialog, FloatWord, ForceBalance, GameButton, HaulList, PickLine, TroopCard } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { CAPSULE_ART } from './art.js';
import { shipArt } from './kitModels.js';

/**
 * THE BATTLE'S SCREEN, one layout for the live raid, the practice and the replay (owner 2026-12-03, 7): the haul top
 * left, the clock top centre, and over the rack the way out on the left and the score on the right. The field is the
 * rest: nothing lies over the middle of it but a word that says why a finger did nothing.
 */
export interface BattleHudProps {
  clock: { label: string; value: string } | null;
  score: { percent: number; stars: number } | null;
  haul: { title: string; amounts: Readonly<Record<StoredResource, number>> } | null;
  tray: readonly { ship: ShipType; left: number; level: number }[];
  selected: ShipType | null;
  onSelect: (ship: ShipType) => void;
  capsules?: readonly { capsule: CapsuleType; left: number }[];
  selectedCapsule?: CapsuleType | null;
  onSelectCapsule?: (capsule: CapsuleType) => void;
  word: { id: number; text: string } | null;
  hint: string | null;
  /** The way out; `ask` makes sure first (a battle under way). */
  out: { label: string; ask: boolean; onOut: () => void } | null;
  /** Who is winning: each side's share of what it began with. */
  force?: { ours: number; theirs: number } | null;
  /** A key beside the way out (the replay's speed). */
  extra?: ReactNode;
  /** Before the battle, a step's chips and its button: the sides then "from here", the formations then "attack". */
  plan?: PlanStep | null;
  /** The line over the cards (what the finger does now); replaces the chosen card's line. */
  pickText?: string | null;
}

export interface PlanStep {
  chips: readonly { id: string; name: string; how: string }[];
  on: string;
  onChip: (id: string) => void;
  action: string;
  glyph: 'next' | 'attack';
  /** Null while the plan is on its way. */
  onAction: (() => void) | null;
}

/** The scout's step on the HUD: the four sides and "from here", then the formations and "attack". */
export function scoutPlan(s: LiveRaid, t: TFunction, on: {
  side: (side: BaseSide) => void; confirm: () => void; formation: (f: Formation) => void; attack: (() => void) | null;
}): PlanStep {
  if (s.step === 'SIDE') {
    return {
      chips: BASE_SIDES.map((id) => ({ id, name: t(`base2.battle.sides.${id}`), how: t('base2.battle.side', { side: t(`base2.battle.sides.${id}`) }) })),
      on: s.side, onChip: (id) => { const side = BASE_SIDES.find((x) => x === id); if (side) on.side(side); },
      action: t('base2.battle.fromSide'), glyph: 'next', onAction: on.confirm,
    };
  }
  return {
    chips: FORMATIONS.map((id) => ({ id, name: t(`base2.battle.formations.${id}`), how: t(`base2.battle.formationHow.${id}`) })),
    on: s.formation, onChip: (id) => { const f = FORMATIONS.find((x) => x === id); if (f) on.formation(f); },
    action: t('base2.live.attack'), glyph: 'attack', onAction: on.attack,
  };
}

/** The line over the scout's chips: what this step asks. */
export const scoutPick = (s: LiveRaid, t: TFunction): string => (s.step === 'SIDE' ? t('base2.battle.pickSide')
  : `${t(`base2.battle.formations.${s.formation}`)}: ${t(`base2.battle.formationHow.${s.formation}`)}`);

const RESOURCES = [
  { id: 'ALLOY', art: RESOURCE_ART.alloy, label: 'statusBar.alloyLabel' },
  { id: 'CRYSTAL', art: RESOURCE_ART.crystal, label: 'statusBar.crystalLabel' },
  { id: 'DEUTERIUM', art: RESOURCE_ART.deuterium, label: 'statusBar.deuteriumLabel' },
] as const;

export function BattleHud({ clock, score, haul, tray, selected, onSelect, capsules = [], selectedCapsule = null, onSelectCapsule, word, hint, out, extra, force = null, plan = null, pickText }: BattleHudProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const chosenShip = tray.find((b) => b.ship === selected);
  const chosenCapsule = capsules.find((c) => c.capsule === selectedCapsule);
  const pick = pickText !== undefined ? pickText : chosenShip
    ? t('base2.battle.pickShip', { name: t(`base2.ships.${chosenShip.ship}`), level: t('base2.card.level', { level: chosenShip.level }), left: chosenShip.left })
    : chosenCapsule ? t('base2.battle.pickCapsule', { name: t(`base2.capsules.items.${chosenCapsule.capsule}.name`), left: chosenCapsule.left }) : null;
  return (
    <>
      <div className="v2-battle__top">
        {haul && <HaulList title={haul.title} rows={RESOURCES.map((r) => ({ art: r.art, label: t(r.label), value: full(haul.amounts[r.id]), amount: haul.amounts[r.id], format: full }))} />}
        {clock && (
          <div className="v2-battle__clock">
            <span className="gk-display">{clock.label}</span>
            <b className="gk-display gk-num">{clock.value}</b>
            {force && <ForceBalance ours={force.ours} theirs={force.theirs} label={t('base2.battle.force', { ours: Math.round(force.ours * 100), theirs: Math.round(force.theirs * 100) })} />}
          </div>
        )}
      </div>
      <div className="v2-battle__word">
        <FloatWord word={word} />
      </div>
      <div className="v2-battle__foot">
        <div className="v2-battle__row">
          {out && (
            <GameButton size="sm" tone="danger" glyph="back" className="gk-btn--compact" onPress={() => { if (out.ask) setAsking(true); else out.onOut(); }}>{out.label}</GameButton>
          )}
          {extra}
          {hint !== null && <p className="v2-live__hint">{hint}</p>}
          {plan && <GameButton tone="action" heavy glyph={plan.glyph} className="v2-battle__attack" pending={plan.onAction === null} onPress={() => { plan.onAction?.(); }}>{plan.action}</GameButton>}
          {score && <BattleScore percent={score.percent} stars={score.stars} caption={t('base2.live.damage')} label={t('base2.live.scoreOf', { ...score })} />}
        </div>
        {plan && <PickLine text={pick} />}
        {plan && (
          <div className="v2-battle__plan">
            {plan.chips.map((c) => (
              <Chip key={c.id} on={plan.on === c.id} label={c.how} onPress={() => { plan.onChip(c.id); }}>{c.name}</Chip>
            ))}
          </div>
        )}
        {(tray.length > 0 || capsules.length > 0) && (
          <>
            <PickLine text={pick} />
            <DeployBand groups={[
              tray.length > 0 && tray.map((b) => (
                <TroopCard key={b.ship} name={t(`base2.ships.${b.ship}`)} art={shipArt(b.ship)} left={b.left} level={b.level}
                  levelLabel={t('base2.card.level', { level: b.level })} selected={selected === b.ship} onSelect={() => { onSelect(b.ship); }} />
              )),
              capsules.length > 0 && capsules.map((c) => (
                <TroopCard key={c.capsule} name={t(`base2.capsules.items.${c.capsule}.name`)}
                  art={CAPSULE_ART[c.capsule].art} accent={CAPSULE_ART[c.capsule].color} left={c.left}
                  selected={selectedCapsule === c.capsule} onSelect={() => { onSelectCapsule?.(c.capsule); }} />
              )),
            ]} />
          </>
        )}
      </div>
      {asking && out && (
        <Dialog ribbon={t('base2.live.endAsk')} tone="hostile" onBack={() => { setAsking(false); }}
          actions={<>
            <GameButton tone="ghost" onPress={() => { setAsking(false); }}>{t('base2.live.resume')}</GameButton>
            <GameButton tone="danger" onPress={() => { setAsking(false); out.onOut(); }}>{out.label}</GameButton>
          </>}>
          <p>{t('base2.live.endNote')}</p>
        </Dialog>
      )}
    </>
  );
}
