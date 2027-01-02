import { LEGEND_RING_IDS, LEGEND_SKIN_IDS, TROPHY_PLANET_SKIN_IDS, type CosmeticCategory, type CosmeticId, type PlanetSkinId } from '@astera/rules';
import { skinAsset } from './skinAssets.js';

/** Merchandising stays separate from ownership and the visual recipe. */
export const SKIN_COLLECTIONS = {
  elemental: {
    ids: ['planet-lava', 'planet-ice', 'planet-toxic', 'planet-desert'],
    nameKey: 'skins.elementalWorlds',
    descriptionKey: 'skins.elementalDescription',
  },
  country: {
    ids: ['planet-turkey', 'planet-germany', 'planet-france', 'planet-spain', 'planet-japan'],
    nameKey: 'skins.countryWorlds',
    descriptionKey: 'skins.countryDescription',
  },
  legendary: {
    ids: [...LEGEND_SKIN_IDS, ...TROPHY_PLANET_SKIN_IDS],
    nameKey: 'skins.legendaryWorlds',
    descriptionKey: 'skins.legendaryDescription',
  },
} as const;

/** A country's flag stays whole under the recovery shield; only the elemental worlds crack and have a second look to show. */
export const hasRecoveryLook = (id: string): boolean => SKIN_COLLECTIONS.elemental.ids.some((world) => world === id);

export type SkinCollectionId = keyof typeof SKIN_COLLECTIONS;
export const SKIN_COLLECTION_IDS = ['legendary', 'elemental', 'country'] as const satisfies readonly SkinCollectionId[];

/** The rings' own kinds (owner 2026-12-25): bodies, lights of the sky, and ice, crystal and fire. */
export const RING_COLLECTIONS = {
  legendary: { ids: [...LEGEND_RING_IDS, 'ring-admiral'] as const, nameKey: 'skins.legendaryRings' },
  star: { ids: ['ring-aurora', 'ring-helios', 'ring-singularity', 'ring-nebula', 'ring-envoy'], nameKey: 'skins.starRings' },
  elemental: { ids: ['ring-inferno', 'ring-saturn', 'ring-prism'], nameKey: 'skins.elementalRings' },
} as const;
export const RING_COLLECTION_IDS = ['legendary', 'star', 'elemental'] as const satisfies readonly (keyof typeof RING_COLLECTIONS)[];

interface ShopCollection {
  readonly id: string;
  readonly ids: readonly CosmeticId[];
  readonly nameKey: (typeof SKIN_COLLECTIONS)[SkinCollectionId]['nameKey'] | (typeof RING_COLLECTIONS)[keyof typeof RING_COLLECTIONS]['nameKey'];
}
/** The kinds a shop room shelves its looks by, in order; a category without kinds is one shelf. */
export const SHOP_COLLECTIONS: Partial<Record<CosmeticCategory, readonly ShopCollection[]>> = {
  PLANET: SKIN_COLLECTION_IDS.map((id) => ({ id, ...SKIN_COLLECTIONS[id] })),
  RING: RING_COLLECTION_IDS.map((id) => ({ id, ...RING_COLLECTIONS[id] })),
};

export const PLANET_SKIN_CATALOG = {
  'planet-lava': {
    image: '/assets/images/skins/planet-lava.png',
    nameKey: 'skins.lava',
    storyKey: 'skins.lavaStory',
    accent: '#ff9a50',
    glow: 'rgba(240, 96, 36, 0.35)',
    edition: '01',
  },
  'planet-ice': {
    image: '/assets/images/skins/planet-ice.png',
    nameKey: 'skins.ice',
    storyKey: 'skins.iceStory',
    accent: '#a7e8ff',
    glow: 'rgba(100, 178, 255, 0.32)',
    edition: '02',
  },
  'planet-toxic': {
    image: '/assets/images/skins/planet-toxic.png',
    nameKey: 'skins.toxic',
    storyKey: 'skins.toxicStory',
    accent: '#bbf36b',
    glow: 'rgba(145, 220, 62, 0.28)',
    edition: '03',
  },
  'planet-desert': {
    image: '/assets/images/skins/planet-desert.png',
    nameKey: 'skins.desert',
    storyKey: 'skins.desertStory',
    accent: '#f0bd78',
    glow: 'rgba(231, 164, 83, 0.27)',
    edition: '04',
  },
  'planet-turkey': {
    image: skinAsset('images/skins/planet-turkey.png'),
    nameKey: 'skins.turkey',
    storyKey: 'skins.turkeyStory',
    accent: '#f17b79',
    glow: 'rgba(235, 55, 72, 0.30)',
    edition: '01',
  },
  'planet-germany': {
    image: skinAsset('images/skins/planet-germany.png'),
    nameKey: 'skins.germany',
    storyKey: 'skins.germanyStory',
    accent: '#efc077',
    glow: 'rgba(230, 178, 64, 0.27)',
    edition: '02',
  },
  'planet-france': {
    image: skinAsset('images/skins/planet-france.png'),
    nameKey: 'skins.france',
    storyKey: 'skins.franceStory',
    accent: '#9bbcff',
    glow: 'rgba(91, 137, 245, 0.29)',
    edition: '03',
  },
  'planet-spain': {
    image: skinAsset('images/skins/planet-spain.png'),
    nameKey: 'skins.spain',
    storyKey: 'skins.spainStory',
    accent: '#f3bb6d',
    glow: 'rgba(226, 142, 59, 0.29)',
    edition: '04',
  },
  'planet-japan': {
    image: skinAsset('images/skins/planet-japan.png'),
    nameKey: 'skins.japan',
    storyKey: 'skins.japanStory',
    accent: '#f3a9a9',
    glow: 'rgba(231, 73, 86, 0.29)',
    edition: '05',
  },
  'planet-horizon': {
    image: '/assets/images/skins/planet-horizon.png',
    nameKey: 'skins.horizon',
    storyKey: 'skins.horizonStory',
    accent: '#ffb163',
    glow: 'rgba(255, 140, 60, 0.30)',
    edition: '01',
  },
  'planet-helios': {
    image: '/assets/images/skins/planet-helios.png',
    nameKey: 'skins.helios',
    storyKey: 'skins.heliosStory',
    accent: '#ffc14d',
    glow: 'rgba(255, 168, 40, 0.34)',
    edition: '02',
  },
  'planet-voideye': {
    image: '/assets/images/skins/planet-voideye.png',
    nameKey: 'skins.voideye',
    storyKey: 'skins.voideyeStory',
    accent: '#d873ff',
    glow: 'rgba(178, 60, 235, 0.32)',
    edition: '03',
  },
  'planet-prism': {
    image: '/assets/images/skins/planet-prism.png',
    nameKey: 'skins.prism',
    storyKey: 'skins.prismStory',
    accent: '#ff9fd2',
    glow: 'rgba(255, 110, 185, 0.28)',
    edition: '04',
  },
  'planet-tempest': {
    image: '/assets/images/skins/planet-tempest.png',
    nameKey: 'skins.tempest',
    storyKey: 'skins.tempestStory',
    accent: '#7fb4ff',
    glow: 'rgba(80, 140, 255, 0.30)',
    edition: '05',
  },
  'planet-sovereign': {
    image: '/assets/images/skins/planet-sovereign.png',
    nameKey: 'skins.sovereign',
    storyKey: 'skins.sovereignStory',
    accent: '#ffd374',
    glow: 'rgba(240, 180, 70, 0.32)',
    edition: '06',
  },
  'planet-zenith': {
    image: '/assets/images/skins/planet-zenith.png',
    nameKey: 'skins.zenith',
    storyKey: 'skins.zenithStory',
    accent: '#f6cf6a',
    glow: 'rgba(246, 207, 106, 0.34)',
    edition: '07',
  },
} as const satisfies Record<PlanetSkinId, {
  image: string;
  nameKey: string;
  storyKey: string;
  accent: string;
  glow: string;
  edition: string;
}>;

/** Editions are numbered inside each collection, not across unrelated lines. */
export const skinEditionTotal = (collection: SkinCollectionId): string =>
  String(SKIN_COLLECTIONS[collection].ids.length).padStart(2, '0');
