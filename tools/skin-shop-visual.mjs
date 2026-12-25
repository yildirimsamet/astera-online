/** Photograph the shop's window and rooms in the six languages using the gallery fixture; no API or payment is called. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

export async function verifySkinShop(output) {
  await mkdir(output, { recursive: true });
  const web = process.env.WEB ?? 'http://localhost:5173';
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    for (const language of ['tr', 'en', 'de', 'fr', 'es', 'ja']) {
      const page = await browser.newPage({ viewport: { width: 350, height: 812 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const places = page.locator('.gk-shoprail button');
      // `-short`: the purse cannot pay, so its press carries one line more.
      for (const [view, count] of [['skin-shop-live', 7], ['skin-shop-short', 2]]) {
        await page.goto(`${web}/v2-gallery.html?view=${view}&game=v2&lng=${language}`, { waitUntil: 'domcontentloaded' });
        await places.first().waitFor();
        assert.equal(await places.count(), 7);
        for (let i = 0; i < count; i++) {
          await places.nth(i).click();
          const cut = await page.locator('.gk-shoprail button, .gk-shoprail button > span, .gk-shop__pay .gk-btn, .gk-shop__pay .gk-btn__detail, .gk-shop__cardfoot').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => `${el.className}: ${el.textContent}`));
          assert.deepEqual(cut, [], `${language} ${view} place ${i}`);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
          await page.screenshot({ path: join(output, `${language}-${view}-${i}.png`) });
        }
      }
      assert.deepEqual(errors, []);
      console.log(`PASS ${language}: seven places and a light purse, every press and price fits 350 px`);
      await page.close();
    }
  } finally { await browser.close(); }
}
