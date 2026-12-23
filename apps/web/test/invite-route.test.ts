import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH } from '@astera/rules';

const conf = readFileSync(resolve(process.cwd(), '../../deploy/nginx/astera.conf'), 'utf8');

it('serves an invite link through the game entry, and nothing else under /i/', () => {
  const rule = /location ~ "(\^\/i\/[^"]+)" \{([\s\S]*?)\}/u.exec(conf);
  expect(rule?.[2]).toContain('rewrite ^ /index.html last;');
  const route = new RegExp(rule![1]!, 'u');
  const code = INVITE_CODE_ALPHABET.slice(0, INVITE_CODE_LENGTH);
  for (const good of [`/i/${code}`, `/i/${code}/`, `/i/${code.toLowerCase()}`]) expect(route.test(good), good).toBe(true);
  for (const bad of ['/i/', '/i/short', `/i/${code}X`, `/i/${code}/more`, '/i/../../x']) expect(route.test(bad), bad).toBe(false);
});

it('keeps invite links out of search', () => {
  const robots = readFileSync(resolve(process.cwd(), 'public/robots.txt'), 'utf8');
  expect(robots).toMatch(/^Disallow: \/i\/$/mu);
});

/** App Links (owner 2026-12-23): Android opens `/i/CODE` in the app only when this file names the app and the key Play signs it with. */
it('tells Android which app may open an invite link', () => {
  const [link, ...more] = z.array(z.object({
    relation: z.array(z.string()),
    target: z.object({ namespace: z.string(), package_name: z.string(), sha256_cert_fingerprints: z.array(z.string()) }),
  })).parse(JSON.parse(readFileSync(resolve(process.cwd(), 'public/.well-known/assetlinks.json'), 'utf8')));
  expect(more).toEqual([]);
  expect(link!.relation).toEqual(['delegate_permission/common.handle_all_urls']);
  expect(link!.target).toMatchObject({ namespace: 'android_app', package_name: 'space.asteraonline.app' });
  // Play's signing key and the post-quantum one that follows it.
  expect(link!.target.sha256_cert_fingerprints).toHaveLength(2);
  for (const key of link!.target.sha256_cert_fingerprints) expect(key).toMatch(/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/u);
  const manifest = readFileSync(resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  expect(manifest).toMatch(/android:autoVerify="true"[\s\S]*?android:host="asteraonline\.space"[\s\S]*?android:pathPrefix="\/i\/"/u);
});
