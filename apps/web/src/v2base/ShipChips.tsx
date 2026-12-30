import { useTranslation } from 'react-i18next';
import { SHIPS, type ShipType } from '@astera/rules/base2d';
import { LevelStars } from '../game-ui/index.js';
import { useShipArt } from './shipSkin.js';

/** A row of small ship tiles: a picture a type, how many and at what level where given; `named` for ships the reader may not have met. */
export function ShipChips({ label, ships, named = false }: { label: string; named?: boolean; ships: readonly { ship: ShipType; count?: number; level?: number }[] }) {
  const { t } = useTranslation();
  const shipArt = useShipArt();
  return (
    <ul className="v2-shipchips" aria-label={label}>
      {ships.map(({ ship, count, level }) => {
        const said = [t(`base2.ships.${ship}`), ...(count === undefined ? [] : [`×${String(count)}`]), ...(level === undefined || count !== undefined ? [] : [t('base2.army.levelShort', { level })])].join(' ');
        return (
          <li key={ship} aria-label={said}>
            <img src={shipArt(ship)} alt="" draggable={false} />
            {named && <span className="v2-shipchips__name">{t(`base2.ships.${ship}`)}</span>}
            {count !== undefined && <b className="gk-num">{`×${String(count)}`}</b>}
            {level !== undefined && <LevelStars level={level} {...(count === undefined ? { max: SHIPS[ship].maxLevel } : {})} />}
          </li>
        );
      })}
    </ul>
  );
}
