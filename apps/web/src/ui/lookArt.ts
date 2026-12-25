import { cosmeticById, type CosmeticId } from '@astera/rules';
import { PLANET_SKIN_CATALOG } from './skinCatalog.js';

/** A look on its own, cut out of its real 3D model (`tools/skin-cutouts.mjs`), so it can stand in any light. */
export const lookCutout = (id: CosmeticId): string => `/assets/images/shop/looks/${id}.webp`;

/** The colour a look is known by: its stage and its tile are lit in it. */
export const lookAccent = (id: CosmeticId): string =>
  id in PLANET_SKIN_CATALOG ? PLANET_SKIN_CATALOG[id as keyof typeof PLANET_SKIN_CATALOG].accent : cosmeticById(id)?.accent ?? 'var(--gk-tint)';
