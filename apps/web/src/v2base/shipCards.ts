import { useTranslation } from 'react-i18next';
import { SHIPS, V2_WALLS_ENABLED, type ShipType } from '@astera/rules/base2d';
import { shipProfile, type ShipLift } from '@astera/rules/siege2d';
import type { ShipCardProps } from '../game-ui/index.js';
import { itemArt } from './art.js';
import { useShipArt } from './shipSkin.js';
import { shipFacts } from './shipInfo.js';
import { familyOf, roleOf } from './shipRole.js';

/** What every ship card says before its footer, shared by the army shelves and the hangar's fleet. */
export function useShipCards() {
  const { t } = useTranslation();
  const shipArt = useShipArt();
  /** Picture, name, what it is for, level, battle figures. */
  const cardOf = (ship: ShipType, level: number, stats: ShipCardProps['stats'], onInfo: ShipCardProps['info']): Omit<ShipCardProps, 'footer' | 'state' | 'onPress' | 'count'> => {
    const profile = shipProfile(ship, level);
    const role = roleOf(profile);
    return {
      ship, art: shipArt(ship), name: t(`base2.ships.${ship}`), role: { label: t(`base2.army.role.${role}`), family: familyOf(role) },
      overWalls: V2_WALLS_ENABLED && profile.jumper, overWallsLabel: t('base2.army.overWalls'), overWallsArt: itemArt('ENERGY_WALL'), level, maxLevel: SHIPS[ship].maxLevel, levelLabel: t('base2.army.levelShort', { level }), stats, info: onInfo,
    };
  };
  /**
   * Training shows what a ship has, lit where the commander's research or a part raises it (owner 2026-12-24); the Lab
   * shows only what the next level adds (the card is narrow, the info sheet has both).
   */
  const figures = (ship: ShipType, level: number, of: 'TRAIN' | 'RESEARCH', lift?: ShipLift): ShipCardProps['stats'] =>
    shipFacts(ship, level, of, t, lift).flatMap((f): ShipCardProps['stats'] => {
      if (f.glyph === undefined || f.glyph === 'bay') return [];
      if (of === 'RESEARCH') return f.gain === undefined ? [] : [{ glyph: f.glyph, value: f.gain, label: `${f.label} ${f.value} ${f.gain}`, lit: true }];
      return [{ glyph: f.glyph, value: f.value, label: f.label, lit: f.lit }];
    });
  return { cardOf, figures };
}
