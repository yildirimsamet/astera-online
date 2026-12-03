import { describe, expect, it } from 'vitest';
import { atGalaxy, opened, shownPanel, type Place } from '../src/v2base/place.js';

/**
 * THE BASE IS A PLACE, NOT A PAGE (owner 2026-12-04, K5: the dock and the galaxy's tools stand on the base too). A page
 * opened there lies over it and closes back onto it; only going to the galaxy leaves it.
 */
const galaxy: Place = { panel: null, base: false };
const base: Place = { panel: null, base: true };

describe('where the commander stands', () => {
  it('on a v2 server the world’s page is the base itself', () => {
    expect(opened(galaxy, 'planet', true)).toEqual(base);
    expect(shownPanel(base)).toBe('planet');
  });

  it('on a v1 server it stays a page', () => {
    expect(opened(galaxy, 'planet', false)).toEqual({ panel: 'planet', base: false });
    expect(opened({ panel: 'planet', base: false }, null, false)).toEqual(galaxy);
  });

  it('a page opens over the base, and closes back onto it', () => {
    const shop = opened(base, 'skin-shop', true);
    expect(shop).toEqual({ panel: 'skin-shop', base: true });
    expect(shownPanel(shop)).toBe('skin-shop');
    expect(opened(shop, null, true)).toEqual(base);
  });

  it('a page’s own door to the base closes the page', () => {
    expect(opened({ panel: 'intel', base: true }, 'planet', true)).toEqual(base);
    expect(opened({ panel: 'intel', base: false }, 'planet', true)).toEqual(base);
  });

  it('going to the galaxy leaves the base and whatever page was open', () => {
    expect(atGalaxy()).toEqual(galaxy);
    expect(shownPanel(galaxy)).toBeNull();
  });
});
