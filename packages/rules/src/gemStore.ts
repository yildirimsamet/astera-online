import { COSMETICS, cosmeticById, isLegendRing, isRetiredCosmetic, type CosmeticCategory, type CosmeticId } from './cosmeticCatalog.js';
import { LEGEND_SKIN_IDS } from './cosmetics.js';

/**
 * GEM PACKS & GOOGLE PLAY / REVENUECAT STORE CATALOG (owner 2026-12-18).
 *
 * The 6 gem packs follow Clash of Clans' exact tier & USD price ladder:
 *   80 ($0.99), 500 ($4.99), 1,200 ($9.99), 2,500 ($19.99), 6,500 ($49.99), 14,000 ($99.99).
 *
 * Every paid cosmetic on sale (58 individual + 1 elemental bundle = 59 offers) and every gem pack (6)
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
  /** TRY price in kuruş, for Play in Turkey and Shopier (owner 2026-12-25: raised so that no look costs more than the pack that buys it). */
  readonly tryKurus: number;
}

export const GEM_PACKS: readonly GemPackDefinition[] = [
  { id: 'gems-80', playSku: 'astera_gems_80', gems: 80, usdCents: 99, eurCents: 119, tryKurus: 2500 },
  { id: 'gems-500', playSku: 'astera_gems_500', gems: 500, usdCents: 499, eurCents: 599, tryKurus: 12900 },
  { id: 'gems-1200', playSku: 'astera_gems_1200', gems: 1200, usdCents: 999, eurCents: 1199, tryKurus: 27900 },
  { id: 'gems-2500', playSku: 'astera_gems_2500', gems: 2500, usdCents: 1999, eurCents: 2399, tryKurus: 54900 },
  { id: 'gems-6500', playSku: 'astera_gems_6500', gems: 6500, usdCents: 4999, eurCents: 5999, tryKurus: 139900 },
  { id: 'gems-14000', playSku: 'astera_gems_14000', gems: 14000, usdCents: 9999, eurCents: 11999, tryKurus: 279900 },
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

/** What a look of each category costs in money, in euro cents, for the Play tools and the gem price. Polar's own prices are configured; a test holds them to this table. */
export const COSMETIC_EUR_CENTS: Readonly<Record<CosmeticCategory, number>> = {
  PLANET: 299, RING: 199, ENGINE: 249, FLAG: 199, PROBE: 299, SHIP: 399, MINER: 299,
};
/** A legendary world costs more than another planet look (3.49 € by the owner, 2026-12-24). */
const LEGEND_EUR_CENTS = 349;
export const isLegendSkin = (id: string): boolean => LEGEND_SKIN_IDS.some((legend) => legend === id);
/** A legendary ring stands above every other ring and below a legendary world (proposed 2026-12-25; the owner sets it). */
const LEGEND_RING_EUR_CENTS = 299;
/** What one look costs in money, in euro cents. */
export const cosmeticEurCents = (id: CosmeticId): number =>
  isLegendSkin(id) ? LEGEND_EUR_CENTS : isLegendRing(id) ? LEGEND_RING_EUR_CENTS : COSMETIC_EUR_CENTS[cosmeticById(id)?.category ?? 'PLANET'];
/** The four elemental looks together. */
export const BUNDLE_EUR_CENTS = 849;

/** What a look of each category costs in Turkey, in kuruş: under the price abroad, and the same on Play, Shopier and Polar (owner 2026-12-25). One euro price has one lira price, so it has one gem price too (owner 2026-12-27). */
const COSMETIC_TRY_KURUS: Readonly<Record<CosmeticCategory, number>> = {
  PLANET: 9900, RING: 4900, ENGINE: 6900, FLAG: 4900, PROBE: 9900, SHIP: 12900, MINER: 9900,
};
const LEGEND_TRY_KURUS = 11900;
const LEGEND_RING_TRY_KURUS = 9900;
/** What one look costs in kuruş. */
export const cosmeticTryKurus = (id: CosmeticId): number =>
  isLegendSkin(id) ? LEGEND_TRY_KURUS : isLegendRing(id) ? LEGEND_RING_TRY_KURUS : COSMETIC_TRY_KURUS[cosmeticById(id)?.category ?? 'PLANET'];
export const BUNDLE_TRY_KURUS = 27900;

const RATE = GEM_PACKS.find((p) => p.id === 'gems-1200')!;

/** Money's worth in gems at the 1,200-gem pack's rate, to the nearest 5 (owner 2026-12-24: a price ends in 0 or 5; not the 500 pack's, at which the gems left after the tutorial bought a planet). */
export const gemsForEurCents = (cents: number): number => Math.round((cents * RATE.gems) / RATE.eurCents / 5) * 5;

/** What a look, or the four together, costs in gems; null for one that is not sold (free, retired or only won). */
export function skinGemPrice(id: CosmeticId | 'bundle'): number | null {
  if (id === 'bundle') return gemsForEurCents(BUNDLE_EUR_CENTS);
  const item = cosmeticById(id);
  return item && !item.free && !item.retired ? gemsForEurCents(cosmeticEurCents(item.id)) : null;
}

export const storeItemForPlaySku = (playSku: string): PlayStoreProduct | null => BY_PLAY_SKU.get(playSku) ?? null;
export const playSkuForStoreItem = (itemId: string): string | null => BY_ITEM_ID.get(itemId)?.playSku ?? null;
