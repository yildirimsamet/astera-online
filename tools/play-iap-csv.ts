import { BUNDLE_EUR_CENTS, GEM_PACKS, LEGEND_RING_IDS, LEGEND_SKIN_IDS, PLAY_STORE_PRODUCTS, cosmeticEurCents, type PlayStoreProduct } from '../packages/rules/src/index.js';

/**
 * Generates a Google Play Console bulk-import CSV for all 52 Astera Online IAP products
 * (6 Clash of Clans gem packs + 46 active paid cosmetics/bundle).
 *
 * Usage:
 *   pnpm exec tsx tools/play-iap-csv.ts > play-iap-products.csv
 */

const CSV_HEADER =
  'Product ID,Published State,Purchase Type,Auto Translate,Locale; Title; Description,Auto Fill Prices,Price,Pricing Template ID';

function escapeCsv(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The legendary worlds and rings under the names the shop gives them (`skins.ts` en, tr). */
const LEGEND_NAMES: Readonly<Record<(typeof LEGEND_SKIN_IDS)[number] | (typeof LEGEND_RING_IDS)[number], readonly [string, string]>> = {
  'planet-horizon': ['Event Horizon', 'Olay Ufku'],
  'planet-helios': ['Sun Cage', 'Güneş Kafesi'],
  'planet-voideye': ['Watching Eye', 'Bakan Göz'],
  'planet-prism': ['Diamond Heart', 'Elmas Kalp'],
  'planet-tempest': ['Storm Giant', 'Fırtına Devi'],
  'planet-sovereign': ['Golden Capital', 'Altın Başkent'],
  'ring-dragon': ["Dragon's Watch", 'Ejder Nöbeti'],
  'ring-arcadia': ['Arcadia', 'Arkadya'],
  'ring-chronos': ['Grand Clock', 'Büyük Saat'],
  'ring-whales': ['Star Whales', 'Yıldız Balinaları'],
  'ring-blades': ['Circle of Blades', 'Kılıç Çemberi'],
  'ring-sakura': ['Sakura Wreath', 'Sakura Çelengi'],
};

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
  const legend = [...LEGEND_SKIN_IDS, ...LEGEND_RING_IDS].find((id) => id === product.itemId);
  if (legend) {
    const [en, tr] = LEGEND_NAMES[legend];
    const ring = legend.startsWith('ring-');
    return {
      enTitle: `${en} Planet ${ring ? 'Ring' : 'Skin'}`,
      enDesc: `Permanent ${en} planet ${ring ? 'ring' : 'skin'} for your Astera Online account. Appearance only.`,
      trTitle: `${tr} Gezegen ${ring ? 'Halkası' : 'Görünümü'}`,
      trDesc: `Astera Online hesabınız için kalıcı ${tr} gezegen ${ring ? 'halkası' : 'görünümü'}. Yalnızca görünümü değiştirir.`,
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
  if (product.itemId === 'bundle') return { currency: 'EUR', micros: BUNDLE_EUR_CENTS * 10_000 };
  return { currency: 'EUR', micros: cosmeticEurCents(product.itemId) * 10_000 };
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
