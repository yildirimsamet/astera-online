import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { z } from 'zod';
import { BUNDLE_EUR_CENTS, COSMETICS, GEM_PACKS, PLAY_STORE_PRODUCTS, cosmeticEurCents, isLegendRing, isLegendSkin, type CosmeticCategory, type PlayStoreProduct } from '../packages/rules/src/index.js';
import { titleAndDescription } from './play-iap-csv.js';

/**
 * Creates or updates all 52 active Astera one-time products in Google Play through the
 * Play Developer API (owner prices 2026-12-18). Safe to re-run: every product is
 * patched with allowMissing, then its purchase option is activated.
 *
 * Gem packs start from Clash of Clans' USD ladder, cosmetics from the web euro
 * price; Play converts those to every region and Turkey is then set to the lira
 * the owner chose (CoC Turkey for gems, the web lira for cosmetics).
 *
 * Usage (service account key outside the repo):
 *   pnpm exec tsx tools/play-iap-sync.ts            # dry run: prints what would change
 *   pnpm exec tsx tools/play-iap-sync.ts --apply
 *   pnpm exec tsx tools/play-iap-sync.ts --apply --only astera_gems_80
 */

const PACKAGE_NAME = 'space.asteraonline.app';
const PURCHASE_OPTION_ID = 'buy';
const KEY_PATH = `${homedir()}/.config/astera/play-service-account.json`;
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}`;

/** A legendary ring in Turkey (owner 2026-12-25). */
const LEGEND_RING_TRY_LIRA = 99;
/** Web lira per cosmetic category (Polar / Shopier), whole lira. */
const COSMETIC_TRY_LIRA: Readonly<Record<string, number>> = {
  PLANET: 99,
  RING: 49,
  ENGINE: 69,
  FLAG: 49,
  PROBE: 99,
  SHIP: 99,
  MINER: 99,
};
const BUNDLE_TRY_LIRA = 279;

const moneySchema = z.object({ currencyCode: z.string(), units: z.string().default('0'), nanos: z.number().int().default(0) });
export type Money = z.infer<typeof moneySchema>;

export interface RegionPrices {
  readonly regionsVersion: string;
  readonly regions: Readonly<Record<string, Money>>;
  readonly usd: Money;
  readonly eur: Money;
}

interface RegionalConfig { regionCode: string; price: Money; availability: 'AVAILABLE' }
export interface PlayOneTimeProduct {
  packageName: string;
  productId: string;
  listings: { languageCode: string; title: string; description: string }[];
  purchaseOptions: {
    purchaseOptionId: string;
    buyOption: { legacyCompatible: true; multiQuantityEnabled: false };
    regionalPricingAndAvailabilityConfigs: RegionalConfig[];
    newRegionsConfig: { usdPrice: Money; eurPrice: Money; availability: 'AVAILABLE' };
  }[];
  regionsVersion: { version: string };
}

const fromCents = (currencyCode: string, cents: number): Money => ({
  currencyCode,
  units: String(Math.floor(cents / 100)),
  nanos: (cents % 100) * 10_000_000,
});

const cosmeticCategory = (product: PlayStoreProduct): CosmeticCategory =>
  COSMETICS.find((c) => c.id === product.itemId)?.category ?? 'PLANET';

export function playBasePrice(product: PlayStoreProduct): Money {
  if (product.kind === 'gems') {
    const pack = GEM_PACKS.find((p) => p.id === product.itemId);
    if (!pack) throw new Error(`unknown gem pack ${product.itemId}`);
    return fromCents('USD', pack.usdCents);
  }
  if (product.itemId === 'bundle') return fromCents('EUR', BUNDLE_EUR_CENTS);
  return fromCents('EUR', cosmeticEurCents(product.itemId));
}

function turkeyPrice(product: PlayStoreProduct): Money {
  if (product.kind === 'gems') {
    const pack = GEM_PACKS.find((p) => p.id === product.itemId);
    if (!pack) throw new Error(`unknown gem pack ${product.itemId}`);
    return fromCents('TRY', pack.tryKurus);
  }
  const lira = product.itemId === 'bundle' ? BUNDLE_TRY_LIRA : isLegendRing(product.itemId) ? LEGEND_RING_TRY_LIRA : (COSMETIC_TRY_LIRA[cosmeticCategory(product)] ?? 99);
  return fromCents('TRY', lira * 100);
}

export function playOneTimeProduct(product: PlayStoreProduct, converted: RegionPrices): PlayOneTimeProduct {
  const copy = titleAndDescription(product);
  // A legendary world is 3.49 € everywhere: Turkey pays what Google converts that to (owner 2026-12-25).
  const prices: Record<string, Money> = isLegendSkin(product.itemId) ? converted.regions : { ...converted.regions, TR: turkeyPrice(product) };
  return {
    packageName: PACKAGE_NAME,
    productId: product.playSku,
    listings: [
      { languageCode: 'en-US', title: copy.enTitle, description: copy.enDesc },
      { languageCode: 'tr-TR', title: copy.trTitle, description: copy.trDesc },
    ],
    purchaseOptions: [{
      purchaseOptionId: PURCHASE_OPTION_ID,
      buyOption: { legacyCompatible: true, multiQuantityEnabled: false },
      regionalPricingAndAvailabilityConfigs: Object.entries(prices)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([regionCode, price]) => ({ regionCode, price, availability: 'AVAILABLE' })),
      newRegionsConfig: { usdPrice: converted.usd, eurPrice: converted.eur, availability: 'AVAILABLE' },
    }],
    regionsVersion: { version: converted.regionsVersion },
  };
}

// ---- network ----

const keySchema = z.object({ client_email: z.string(), private_key: z.string() });
const convertSchema = z.object({
  convertedRegionPrices: z.record(z.string(), z.object({ price: moneySchema })),
  convertedOtherRegionsPrice: z.object({ usdPrice: moneySchema, eurPrice: moneySchema }),
  regionVersion: z.object({ version: z.string() }),
});

async function accessToken(): Promise<string> {
  const key = keySchema.parse(JSON.parse(readFileSync(KEY_PATH, 'utf8')));
  const b64 = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${unsigned}.${signature}`,
  });
  return z.object({ access_token: z.string() }).parse(await response.json()).access_token;
}

async function call(token: string, method: string, url: string, body?: object): Promise<unknown> {
  const response = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${url} → ${String(response.status)} ${text.slice(0, 1500).replace(/\s+/g, " ")}`);
  return text === '' ? {} : JSON.parse(text);
}

async function convert(token: string, price: Money): Promise<RegionPrices> {
  const parsed = convertSchema.parse(await call(token, 'POST', `${API}/pricing:convertRegionPrices`, { price }));
  return {
    regionsVersion: parsed.regionVersion.version,
    regions: Object.fromEntries(Object.entries(parsed.convertedRegionPrices).map(([region, value]) => [region, value.price])),
    usd: parsed.convertedOtherRegionsPrice.usdPrice,
    eur: parsed.convertedOtherRegionsPrice.eurPrice,
  };
}

async function main(apply: boolean, only: string | undefined): Promise<void> {
  const token = await accessToken();
  const cache = new Map<string, RegionPrices>();
  for (const product of PLAY_STORE_PRODUCTS.filter((p) => only === undefined || p.playSku === only)) {
    const base = playBasePrice(product);
    const cacheKey = `${base.currencyCode}:${base.units}.${String(base.nanos)}`;
    let converted = cache.get(cacheKey);
    if (!converted) {
      converted = await convert(token, base);
      cache.set(cacheKey, converted);
    }
    const body = playOneTimeProduct(product, converted);
    const tr = body.purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR')?.price;
    process.stdout.write(`${product.playSku}: ${base.currencyCode} ${base.units}.${String(base.nanos / 10_000_000).padStart(2, '0')} · TR ₺${tr?.units ?? '?'} · ${String(body.purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.length ?? 0)} regions\n`);
    if (!apply) continue;
    const query = new URLSearchParams({
      allowMissing: 'true',
      updateMask: 'listings,purchaseOptions',
      'regionsVersion.version': converted.regionsVersion,
    });
    await call(token, 'PATCH', `${API}/onetimeproducts/${product.playSku}?${query.toString()}`, body);
    await call(token, 'POST', `${API}/oneTimeProducts/${product.playSku}/purchaseOptions:batchUpdateStates`, {
      requests: [{ activatePurchaseOptionRequest: { packageName: PACKAGE_NAME, productId: product.playSku, purchaseOptionId: PURCHASE_OPTION_ID } }],
    });
  }
  process.stdout.write(apply ? 'Applied.\n' : 'Dry run. Re-run with --apply to write to Play.\n');
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  const onlyAt = process.argv.indexOf('--only');
  await main(process.argv.includes('--apply'), onlyAt === -1 ? undefined : process.argv[onlyAt + 1]);
}
