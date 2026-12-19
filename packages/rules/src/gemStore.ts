import { COSMETICS, isRetiredCosmetic, type CosmeticId } from './cosmeticCatalog.js';

/**
 * GEM PACKS & GOOGLE PLAY / REVENUECAT STORE CATALOG (owner 2026-12-18).
 *
 * The 6 gem packs follow Clash of Clans' exact tier & USD price ladder:
 *   80 ($0.99), 500 ($4.99), 1,200 ($9.99), 2,500 ($19.99), 6,500 ($49.99), 14,000 ($99.99).
 *
 * Every paid cosmetic on sale (45 individual + 1 elemental bundle = 46 offers) and every gem pack (6)
 * maps deterministically to a unique Google Play product ID (`[a-z0-9_]+`) used in Play Console
 * and RevenueCat Offerings. Free flags and retired looks (owner 2026-12-19) have no store SKU.
 */
export const GEM_PACK_IDS = [
  'gems-80',
  'gems-500',
  'gems-1200',
  'gems-2500',
  'gems-6500',
  'gems-14000',
] as const;

export type GemPackId = (typeof GEM_PACK_IDS)[number];

export interface GemPackDefinition {
  readonly id: GemPackId;
  readonly playSku: string;
  readonly gems: number;
  /** Clash of Clans base USD price in cents. */
  readonly usdCents: number;
  /** Default EUR price in cents for Web Polar / Play Console CSV baseline. */
  readonly eurCents: number;
  /** TRY price in kuruş: Clash of Clans Turkey store, copied by the owner 2026-12-18 (Play TR + Shopier). */
  readonly tryKurus: number;
}

export const GEM_PACKS: readonly GemPackDefinition[] = [
  { id: 'gems-80', playSku: 'astera_gems_80', gems: 80, usdCents: 99, eurCents: 119, tryKurus: 1500 },
  { id: 'gems-500', playSku: 'astera_gems_500', gems: 500, usdCents: 499, eurCents: 599, tryKurus: 7900 },
  { id: 'gems-1200', playSku: 'astera_gems_1200', gems: 1200, usdCents: 999, eurCents: 1199, tryKurus: 15900 },
  { id: 'gems-2500', playSku: 'astera_gems_2500', gems: 2500, usdCents: 1999, eurCents: 2399, tryKurus: 32900 },
  { id: 'gems-6500', playSku: 'astera_gems_6500', gems: 6500, usdCents: 4999, eurCents: 5999, tryKurus: 81900 },
  { id: 'gems-14000', playSku: 'astera_gems_14000', gems: 14000, usdCents: 9999, eurCents: 11999, tryKurus: 159900 },
];

const GEM_PACK_BY_ID = new Map<string, GemPackDefinition>(GEM_PACKS.map((p) => [p.id, p]));

export const isGemPackId = (value: string): value is GemPackId => GEM_PACK_BY_ID.has(value);
export const gemPackById = (id: string): GemPackDefinition | null => GEM_PACK_BY_ID.get(id) ?? null;

export type StoreItemId = CosmeticId | 'bundle' | GemPackId;

export type PlayStoreProduct =
  | { readonly kind: 'gems'; readonly consumable: true; readonly itemId: GemPackId; readonly playSku: string; readonly gems: number }
  | { readonly kind: 'cosmetic'; readonly consumable: false; readonly itemId: CosmeticId | 'bundle'; readonly playSku: string };

const toCosmeticPlaySku = (id: CosmeticId | 'bundle'): string => `astera_cosmetic_${id.replace(/-/g, '_')}`;

export const PLAY_STORE_PRODUCTS: readonly PlayStoreProduct[] = [
  ...GEM_PACKS.map((pack): PlayStoreProduct => ({
    kind: 'gems',
    consumable: true,
    itemId: pack.id,
    playSku: pack.playSku,
    gems: pack.gems,
  })),
  { kind: 'cosmetic', consumable: false, itemId: 'bundle', playSku: toCosmeticPlaySku('bundle') },
  ...COSMETICS.filter((c) => !c.free && !isRetiredCosmetic(c.id)).map((c): PlayStoreProduct => ({
    kind: 'cosmetic',
    consumable: false,
    itemId: c.id,
    playSku: toCosmeticPlaySku(c.id),
  })),
];

const BY_PLAY_SKU = new Map<string, PlayStoreProduct>(PLAY_STORE_PRODUCTS.map((p) => [p.playSku, p]));
const BY_ITEM_ID = new Map<string, PlayStoreProduct>(PLAY_STORE_PRODUCTS.map((p) => [p.itemId, p]));

export const storeItemForPlaySku = (playSku: string): PlayStoreProduct | null => BY_PLAY_SKU.get(playSku) ?? null;
export const playSkuForStoreItem = (itemId: string): string | null => BY_ITEM_ID.get(itemId)?.playSku ?? null;
