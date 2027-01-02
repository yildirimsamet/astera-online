import type { CosmeticId } from '@astera/rules';

/** What the board says of each look the week holds; its picture is cut from the shop's own 3D stage (`tools/skin-cutouts.mjs`). */
export const WELCOME_SKINS = {
  'ring-helios': {
    category: 'RING', art: '/assets/images/cosmetics/cutout/ring-helios.webp',
    name: 'rewards.welcome.skinRingHelios', where: 'rewards.welcome.whereRing', worn: 'rewards.welcome.wornRing',
  },
  'engine-titan': {
    category: 'ENGINE', art: '/assets/images/cosmetics/cutout/engine-titan.webp',
    name: 'rewards.welcome.skinEngineTitan', where: 'rewards.welcome.whereEngine', worn: 'rewards.welcome.wornEngine',
  },
  /** Not of the week: the third invited friend's (owner 2026-12-23), for the same stage and the same moment. */
  'ring-envoy': {
    category: 'RING', art: '/assets/images/cosmetics/cutout/ring-envoy.webp',
    name: 'skins.productring-envoy', where: 'rewards.welcome.whereRing', worn: 'rewards.welcome.wornRing',
  },
  /** Trophy Road exclusive prestige cosmetics (never sold for money or gems). */
  'flag-apex': {
    category: 'FLAG', art: '/assets/images/cosmetics/cutout/flag-apex.webp',
    name: 'skins.productflag-apex', where: 'rewards.welcome.whereFlag', worn: 'rewards.welcome.wornFlag',
  },
  'engine-nova': {
    category: 'ENGINE', art: '/assets/images/cosmetics/cutout/engine-nova.webp',
    name: 'skins.productengine-nova', where: 'rewards.welcome.whereEngine', worn: 'rewards.welcome.wornEngine',
  },
  'ring-admiral': {
    category: 'RING', art: '/assets/images/cosmetics/cutout/ring-admiral.webp',
    name: 'skins.productring-admiral', where: 'rewards.welcome.whereRing', worn: 'rewards.welcome.wornRing',
  },
  'planet-zenith': {
    category: 'PLANET', art: '/assets/images/cosmetics/cutout/planet-zenith.webp',
    name: 'skins.zenith', where: 'rewards.welcome.wherePlanet', worn: 'rewards.welcome.wornPlanet',
  },
} as const satisfies Partial<Record<CosmeticId, { category: 'RING' | 'ENGINE' | 'FLAG' | 'PLANET'; art: string; name: string; where: string; worn: string }>>;

export type WelcomeSkinId = keyof typeof WELCOME_SKINS;
export const isWelcomeSkin = (id: string | undefined): id is WelcomeSkinId => id !== undefined && id in WELCOME_SKINS;
