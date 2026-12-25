// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAND_FILES, landFile } from '../src/v2base/landFiles.js';

/**
 * `/assets/` is cached for a year as never changing. On 2026-12-25 a rebuilt model went out under its old name and was
 * dressed in the old picture still held by the CDN: the road's walls and trucks came out in patches.
 */
const DIR = new URL('../public/assets/v2base/land/', import.meta.url);

describe('the land\'s files', () => {
  it('each is asked for by its content, so a rebuilt one is never mixed with a cached one', () => {
    const made = Object.fromEntries(readdirSync(DIR).map((f) => [f, createHash('sha256').update(readFileSync(new URL(f, DIR))).digest('hex').slice(0, 8)]));
    expect(LAND_FILES).toEqual(made);
    expect(landFile('colony.webp')).toBe(`/assets/v2base/land/colony.webp?v=${made['colony.webp']!}`);
  });
});
