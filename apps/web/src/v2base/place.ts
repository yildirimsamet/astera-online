import type { Panel } from '../screens/GalaxyView.jsx';

/** Where the commander stands: on the base or over the galaxy, and the page open over it. */
export interface Place {
  panel: Panel;
  base: boolean;
}

export const atGalaxy = (): Place => ({ panel: null, base: false });

/** A page opened (or, with null, closed). On a v2 server the world's page is the base itself, a place under the pages. */
export const opened = (place: Place, next: Panel, v2: boolean): Place =>
  v2 && next === 'planet' ? { panel: null, base: true } : { panel: next, base: place.base };

/** What the galaxy and the shell read: the open page, or the base under it as the world's page. */
export const shownPanel = ({ panel, base }: Place): Panel => panel ?? (base ? 'planet' : null);
