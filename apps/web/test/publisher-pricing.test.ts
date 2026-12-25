import { describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { COSMETICS, GEM_PACKS, LEGEND_SKIN_IDS, isLegendRing } from '@astera/rules';
import { hydratePublisherPricing } from '../public/publisher-pricing.js';

const markup = `<!doctype html><html lang="tr"><body>
  <span data-offer-price="planet-lava">€2.99</span>
  <span data-offer-price="planet-germany">€2.99</span>
  <span data-offer-price="planet-japan">€2.99</span>
  <strong data-offer-price="bundle">€8.49</strong>
  <p data-pricing-status>Konum fiyatı yükleniyor.</p>
</body></html>`;

const page = (): Document => new DOMParser().parseFromString(markup, 'text/html');

describe('publisher pricing from the live catalog', () => {
  it('hydrates every new paid cosmetic while ignoring included flags and unknown products', async () => {
    const paid = COSMETICS.filter(item => item.category !== 'PLANET' && !item.free && !item.retired && !isLegendRing(item.id));
    const included = COSMETICS.filter(item => item.free);
    const document = new DOMParser().parseFromString(`<html lang="tr"><body>${
      [...paid.map(item => item.id), ...included.map(item => item.id), 'unknown-offer'].map(id => `<span data-offer-price="${id}">base</span>`).join('')
    }</body></html>`, 'text/html');
    const prices = Object.fromEntries([...paid.map(item => item.id), ...included.map(item => item.id), 'unknown-offer']
      .map(id => [id, { formatted: '₺49', currencyCode: 'TRY' }]));
    await hydratePublisherPricing(document, vi.fn(() => Promise.resolve(new Response(JSON.stringify({ countryCode: 'TR', prices })))));
    for (const item of paid) expect(document.querySelector(`[data-offer-price="${item.id}"]`)?.textContent).toBe('₺49');
    for (const item of included) expect(document.querySelector(`[data-offer-price="${item.id}"]`)?.textContent).toBe('base');
    expect(document.querySelector('[data-offer-price="unknown-offer"]')?.textContent).toBe('base');
  });

  it.each(['pricing.html', 'fiyatlar.html'])('publishes every paid cosmetic with its EUR fallback in %s', async filename => {
    const markup = await readFile(resolve(process.cwd(), 'public', filename), 'utf8');
    const document = new DOMParser().parseFromString(markup, 'text/html');
    // A legendary ring joins the page when its store product opens.
    const published = COSMETICS.filter(item => item.category !== 'PLANET' && !item.free && !item.retired && !isLegendRing(item.id));
    expect(published).toHaveLength(37);
    for (const item of COSMETICS.filter(item => item.retired)) expect(document.querySelector(`[data-offer-price="${item.id}"]`)).toBeNull();
    for (const item of published) {
      const amount = item.category === 'SHIP' || item.category === 'PROBE' ? '3.99' : item.category === 'ENGINE' ? '2.49' : '1.99';
      const price = document.querySelector(`[data-offer-price="${item.id}"]`);
      expect(document.querySelectorAll(`[data-offer-price="${item.id}"]`)).toHaveLength(1);
      expect(price?.textContent.trim()).toBe(`€${amount}`);
      expect(price?.closest('li')?.querySelector('img')?.getAttribute('src')?.endsWith(`/${item.id}.webp`)).toBe(true);
    }
  });

  it.each(['pricing.html', 'fiyatlar.html'])('publishes the six legendary worlds at 3.49 € in %s, and takes their live price', async filename => {
    const document = new DOMParser().parseFromString(await readFile(resolve(process.cwd(), 'public', filename), 'utf8'), 'text/html');
    const shown = (id: string) => [...document.querySelectorAll(`[data-offer-price="${id}"]`)].map(price => price.textContent);
    for (const id of LEGEND_SKIN_IDS) expect(shown(id), id).toEqual(['€3.49']);
    const prices = Object.fromEntries(LEGEND_SKIN_IDS.map(id => [id, { formatted: '€3,49', currencyCode: 'EUR' }]));
    await hydratePublisherPricing(document, vi.fn(() => Promise.resolve(new Response(JSON.stringify({ countryCode: 'TR', prices })))));
    for (const id of LEGEND_SKIN_IDS) expect(shown(id), id).toEqual(['€3,49']);
  });

  it.each([['pricing.html', 'en-IE'], ['fiyatlar.html', 'tr-TR']] as const)('lists the six gem packs with their EUR and Turkish lira prices in %s', async (filename, locale) => {
    const document = new DOMParser().parseFromString(await readFile(resolve(process.cwd(), 'public', filename), 'utf8'), 'text/html');
    for (const pack of GEM_PACKS) {
      const price = document.querySelector(`[data-offer-price="${pack.id}"]`);
      expect(price?.textContent.trim()).toBe(`€${(pack.eurCents / 100).toFixed(2)}`);
      const row = price?.closest('li')?.textContent ?? '';
      expect(row).toContain(pack.gems.toLocaleString(locale));
      expect(row).toContain(`₺${(pack.tryKurus / 100).toLocaleString(locale)}`);
    }
  });

  it('hydrates the gem packs from the live catalog', async () => {
    const document = new DOMParser().parseFromString(`<html lang="tr"><body>${GEM_PACKS.map(pack => `<span data-offer-price="${pack.id}">base</span>`).join('')}</body></html>`, 'text/html');
    const prices = Object.fromEntries(GEM_PACKS.map(pack => [pack.id, { formatted: '€1.19', currencyCode: 'EUR' }]));
    await hydratePublisherPricing(document, vi.fn(() => Promise.resolve(new Response(JSON.stringify({ countryCode: 'DE', prices })))));
    for (const pack of GEM_PACKS) expect(document.querySelector(`[data-offer-price="${pack.id}"]`)?.textContent).toBe('€1.19');
  });

  it.each([
    ['pricing.html', ['Vanguard', 'Orbital Guard', 'Bastion', 'Meridian']],
    ['fiyatlar.html', ['Öncü', 'Yörünge Muhafızı', 'Burç', 'Meridyen']],
  ] as const)('names the four included standards without a paid offer in %s', async (filename, names) => {
    const markup = await readFile(resolve(process.cwd(), 'public', filename), 'utf8');
    const document = new DOMParser().parseFromString(markup, 'text/html');
    for (const name of names) expect(document.body.textContent).toContain(name);
    for (const item of COSMETICS.filter(item => item.free)) expect(document.querySelector(`[data-offer-price="${item.id}"]`)).toBeNull();
  });

  it('shows the Turkish and EUR offer prices returned for a Turkish visitor', async () => {
    const document = page();
    const fetcher = vi.fn(() => Promise.resolve(new Response(JSON.stringify({
      countryCode: 'TR', prices: {
        'planet-lava': { formatted: '₺99', currencyCode: 'TRY' },
        'planet-germany': { formatted: '€2.99', currencyCode: 'EUR' },
        'planet-japan': { formatted: '€2.99', currencyCode: 'EUR' },
        bundle: { formatted: '₺279', currencyCode: 'TRY' },
      },
    }), { status: 200 })));

    await hydratePublisherPricing(document, fetcher);

    expect(fetcher).toHaveBeenCalledWith('/api/skins/polar-pricing', { credentials: 'omit' });
    expect(document.querySelector('[data-offer-price="planet-lava"]')?.textContent).toBe('₺99');
    expect(document.querySelector('[data-offer-price="planet-germany"]')?.textContent).toBe('€2.99');
    expect(document.querySelector('[data-offer-price="planet-japan"]')?.textContent).toBe('€2.99');
    expect(document.querySelector('[data-offer-price="bundle"]')?.textContent).toBe('₺279');
    expect(document.querySelector('[data-pricing-status]')?.textContent).toMatch(/türkiye/i);
  });

  it('keeps the base prices and explains the fallback when live pricing is unavailable', async () => {
    const document = page();
    await hydratePublisherPricing(document, vi.fn(() => Promise.resolve(new Response('', { status: 503 }))));

    expect(document.querySelector('[data-offer-price="planet-lava"]')?.textContent).toBe('€2.99');
    expect(document.querySelector('[data-pricing-status]')?.textContent).toMatch(/EUR|euro/i);
  });

  it('ignores malformed price data instead of writing it into the page', async () => {
    const document = page();
    await hydratePublisherPricing(document, vi.fn(() => Promise.resolve(new Response(JSON.stringify({
      countryCode: 'TR', prices: { 'planet-lava': { formatted: '<script>bad</script>', currencyCode: 'TRY' } },
    }), { status: 200 }))));

    expect(document.querySelector('[data-offer-price="planet-lava"]')?.textContent).toBe('€2.99');
  });

  it('explains local or unknown country pricing without displaying ZZ as a country', async () => {
    const document = page();
    await hydratePublisherPricing(document, vi.fn(() => Promise.resolve(new Response(JSON.stringify({
      countryCode: 'ZZ', prices: { 'planet-lava': { formatted: '€2.99', currencyCode: 'EUR' } },
    }), { status: 200 }))));
    expect(document.querySelector('[data-pricing-status]')?.textContent).toMatch(/EUR taban fiyatları/i);
    expect(document.querySelector('[data-pricing-status]')?.textContent).not.toContain('ZZ');
  });
});
