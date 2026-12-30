import { useTranslation } from 'react-i18next';
import type { StoredResource } from '@astera/rules/base2d';
import type { PirateFleet } from '../api/schemas.js';
import { CostLine, GameButton } from '../game-ui/index.js';
import { countdown, duration } from '../lib/time.js';
import { pirateCrew, type PirateBlock } from '../lib/pirateFleet.js';
import { ShipChips } from '../v2base/ShipChips.js';
import { OwnSkins } from '../v2base/shipSkin.js';
import { Figure, Shell } from './FocusPanel.js';
import { MOTHER_SHIP_ART } from './pirateArt.js';
import './pirateFleet.css';

const BLOCK = {
  MINE_FLYING: 'base2.pirate.flying', TAKEN: 'base2.pirate.busy', NO_SHIPS: 'base2.raid.noShips', LEAVES_FIRST: 'base2.pirate.tooLate',
} as const satisfies Record<PirateBlock, string>;

export interface PirateFleetFocusProps {
  fleet: PirateFleet;
  now: number;
  /** The whole home fleet's flight there, in minutes; 0: there is none. */
  minutes: number;
  /** What a win brings home, and whether the rocket leaves some behind; null until the base is read. */
  haul: { haul: Record<StoredResource, number>; short: boolean } | null;
  block: PirateBlock | null;
  /** Why nothing leaves this base at all, in words. */
  launchBlock?: string | null;
  /** The commander's own fleet waits over it, or fights it alone: the key opens the battle. */
  over: { label: string; onPress: () => void } | null;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onAttack: () => void;
}

/**
 * A PIRATE FLEET'S CARD (owner 2026-12-26: "Gemilerini ve dizilişini görürsün, yenip yenemeyeceğini sen tartarsın"): which
 * ships, how they line up, what the mother ship carries, when they go and how long the flight is. Nothing is weighed for the
 * commander; the key says why it is closed.
 */
export function PirateFleetFocus({ fleet, now, minutes, haul, block, launchBlock = null, over, open, onToggle, onClose, onAttack }: PirateFleetFocusProps) {
  const { t } = useTranslation();
  const left = fleet.leavesAt.getTime() - now;
  // Its time is over and somebody still fights it: it goes when that is done.
  const leaves = left > 0 ? t('base2.pirate.leaves', { time: countdown(left) }) : t('base2.pirate.leavesAfter');
  const refusal = launchBlock ?? (block === null ? null : t(BLOCK[block]));
  const loot = haul && <CostLine cost={{ alloy: haul.haul.ALLOY, crystal: haul.haul.CRYSTAL, deuterium: haul.haul.DEUTERIUM }} />;
  const key = over
    ? <GameButton tone="action" heavy glyph="attack" className="gk-focus__wide" marks={{ 'data-attack': '', 'data-primary': '' }} onPress={over.onPress}>{over.label}</GameButton>
    : <GameButton tone="action" wide glyph="attack" className="gk-focus__wide" marks={{ 'data-attack': '', 'data-primary': '' }} disabledReason={refusal} onPress={onAttack}>{t('base2.live.attack')}</GameButton>;
  const ships = (
    // Their hulls, never the commander's own skins.
    <OwnSkins.Provider value={{}}><ShipChips label={t('base2.pirate.ships')} ships={pirateCrew(fleet)} named={open} /></OwnSkins.Provider>
  );
  return (
    <Shell art={<img src={MOTHER_SHIP_ART} alt="" draggable={false} className="pirate-card__art" />} tone="hostile"
      eyebrow={t('base2.pirate.eyebrow')} title={fleet.name} open={open} onToggle={onToggle} onClose={onClose}
      summary={<span>{leaves}</span>}
      peek={<>{ships}{loot && <div className="pirate-card__loot"><span className="gk-label">{t('base2.pirate.loot')}</span>{loot}</div>}{key}</>}
      actions={key}>
      <div className="gk-fbody pirate-card">
        {ships}
        <div className="gk-well gk-figures gk-figures--well gk-figures--two">
          <Figure label={t('base2.pirate.formation')} value={t(`base2.battle.formations.${fleet.formation}`)} />
          <Figure label={t('base2.pirate.flight')} value={minutes > 0 ? duration(minutes) : '—'} />
          {loot && <div className="gk-figure pirate-card__haul"><span className="gk-label">{t('base2.pirate.loot')}</span>{loot}</div>}
        </div>
        <div className="gk-fnotes">
          <p className="gk-sub">{t(`base2.battle.formationHow.${fleet.formation}`)}</p>
          {haul?.short && <p className="gk-sub">{t('base2.pirate.rocketShort')}</p>}
          <p className="gk-sub">{t('base2.pirate.rule')}</p>
        </div>
      </div>
    </Shell>
  );
}
