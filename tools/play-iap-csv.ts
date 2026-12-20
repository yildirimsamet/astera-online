import { COSMETICS, GEM_PACKS, PLAY_STORE_PRODUCTS, type PlayStoreProduct } from '../packages/rules/src/index.js';

/**
 * Generates a Google Play Console bulk-import CSV for all 52 Astera Online IAP products
 * (6 Clash of Clans gem packs + 46 active paid cosmetics/bundle).
 *
 * Usage:
 *   pnpm exec tsx tools/play-iap-csv.ts > play-iap-products.csv
 */

const CSV_HEADER =
  'Product ID,Published State,Purchase Type,Auto Translate,Locale; Title; Description,Auto Fill Prices,Price,Pricing Template ID';

export const COSMETIC_EUR_CENTS: Readonly<Record<string, number>> = {
  PLANET: 299,
  RING: 199,
  ENGINE: 249,
  FLAG: 199,
  PROBE: 399,
  SHIP: 399,
  MINER: 299,
};

function escapeCsv(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function titleAndDescription(product: PlayStoreProduct): { enTitle: string; enDesc: string; trTitle: string; trDesc: string } {
  if (product.kind === 'gems') {
    const count = product.gems.toLocaleString('en-US');
    const trCount = product.gems.toLocaleString('tr-TR');
    return {
      enTitle: `${count} Gems`,
      enDesc: `${count} Astera Online Gems for builder docks and instant work speed-ups.`,
      trTitle: `${trCount} Elmas`,
      trDesc: `İnşaat dronları ve süre hızlandırma için ${trCount} Astera Online Elması.`,
    };
  }
  if (product.itemId === 'bundle') {
    return {
      enTitle: 'Elemental Planet Skin Bundle',
      enDesc: 'Permanent Lava, Ice, Toxic, and Desert planet skins for your Astera Online account.',
      trTitle: '4lü Gezegen Görünümü Paketi',
      trDesc: 'Lav, Buz, Zehir ve Çöl gezegen görünümlerini hesabınıza kalıcı olarak ekler.',
    };
  }
  const label = product.itemId
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return {
    enTitle: `${label} Cosmetic`,
    enDesc: `Permanent ${label} visual cosmetic for your Astera Online account.`,
    trTitle: `${label} Görünümü`,
    trDesc: `Astera Online hesabınız için kalıcı ${label} kozmetik görünümü.`,
  };
}

function priceMicrosFor(product: PlayStoreProduct): { currency: string; micros: number } {
  if (product.kind === 'gems') {
    const pack = GEM_PACKS.find((p) => p.id === product.itemId)!;
    return { currency: 'USD', micros: pack.usdCents * 10_000 };
  }
  if (product.itemId === 'bundle') return { currency: 'EUR', micros: 849 * 10_000 };
  const def = COSMETICS.find((c) => c.id === product.itemId);
  const eurCents = def ? (COSMETIC_EUR_CENTS[def.category] ?? 299) : 299;
  return { currency: 'EUR', micros: eurCents * 10_000 };
}

export function buildPlayIapCsv(): string {
  const rows = [CSV_HEADER];
  for (const product of PLAY_STORE_PRODUCTS) {
    const copy = titleAndDescription(product);
    const locales = `en-US; ${copy.enTitle}; ${copy.enDesc}; tr-TR; ${copy.trTitle}; ${copy.trDesc}`;
    const { currency, micros } = priceMicrosFor(product);
    const fields = [
      product.playSku,
      'published',
      'managed_by_android',
      'false',
      locales,
      'true',
      `${currency}; ${String(micros)}`,
      '',
    ];
    rows.push(fields.map(escapeCsv).join(','));
  }
  return `${rows.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  process.stdout.write(buildPlayIapCsv());
}
