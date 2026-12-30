import type { TFunction } from 'i18next';
import { SHIP_TYPES, isCommanderHull } from '@astera/rules/base2d';
import type { FieldStory, Fighter, Striker } from './fieldStory.js';
import type { Team } from './replayMoment.js';

type Told = NonNullable<FieldStory['moment']>;
const isFighter = (type: Striker['type']): type is Fighter => isCommanderHull(type) || SHIP_TYPES.some((s) => s === type);
/** A ship type's name, or a Commander Ship's own. */
export const fighterName = (who: Fighter, t: TFunction): string => (isCommanderHull(who) ? t(`base2.commander.hulls.${who}.name`) : t(`base2.ships.${who}`));

/** What felled the most in the moment, as the end of its line; nothing when nothing is known to have. */
export const mostWords = ({ by }: Told, t: TFunction): string =>
  (by === null ? '' : ` · ${t('base2.log.moment.most', { name: isFighter(by) ? fighterName(by, t) : t(`base2.items.${by}`) })}`);

/** The replay's line over the moment: facts, to the side the reader was on (`viewer`), or to one who only looks on. */
export function momentWords(m: Told, viewer: Team | null, t: TFunction): string {
  const key = viewer === null ? (m.team === 'ATTACK' ? 'raiderLost' : 'baseLost') : m.team === viewer ? 'lost' : 'killed';
  return t(`base2.log.moment.${key}`, { count: m.lost, ship: m.ship ? fighterName(m.ship, t) : t('base2.live.storyShips') }) + mostWords(m, t);
}
