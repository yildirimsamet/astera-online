import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ASTEROID_RIM_EXPANSION,
  ASTEROID_RIM_OPACITY,
} from '../src/galaxy/Asteroids.js';
import { asteroidRimColour } from '../src/galaxy/asteroidSignal.js';

describe('the asteroid silhouette rim', () => {
  it('expands the real rock geometry by a light, narrow amount', () => {
    expect(ASTEROID_RIM_EXPANSION).toBeGreaterThan(0);
    expect(ASTEROID_RIM_EXPANSION).toBeLessThan(0.1);
  });

  it('keeps the rim visible without washing out the rock surface', () => {
    expect(ASTEROID_RIM_OPACITY).toBeGreaterThan(0);
    expect(ASTEROID_RIM_OPACITY).toBeLessThan(0.25);
  });

  it('keeps ordinary rocks visible and preserves the isotope signal', () => {
    expect(asteroidRimColour(false)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(asteroidRimColour(true)).toBe('#8eea36');
    expect(asteroidRimColour(false)).not.toBe(asteroidRimColour(true));
  });

  it('renders an instanced back-face rim, so visibility does not add one draw call per rock', () => {
    const source = readFileSync('src/galaxy/Asteroids.tsx', 'utf8');
    expect(source).toContain('name="asteroid-rims"');
    expect(source).toMatch(/name="asteroid-rims"[\s\S]*?raycast=\{\(\) => null\}/);
    expect(source).toContain('side: THREE.BackSide');
    expect(source).toContain('instanceMatrix * expanded');
  });

  it('keeps the rim behind nearer worlds and leaves the rock body on the opaque path', () => {
    const source = readFileSync('src/galaxy/Asteroids.tsx', 'utf8');
    expect(source).toContain('depthTest: true');
    expect(source).toContain('source?.material.clone()');
    expect(source).toContain('args={[source.geometry, surface, bucket.rocks.length]}');
    expect(source).toContain('surface?.dispose()');
    expect(source).not.toMatch(/(?:source\.material|material)\.transparent\s*=\s*true/u);
  });
});

/** Owner 2026-12-04 (L2): "Scroll'u komple gizleyelim, hiç çıkmasın" — a game draws no scrollbar anywhere. */
describe('the native scrollbar', () => {
  it('is hidden everywhere, in Firefox and Chromium/WebKit', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\*\s*\{\s*scrollbar-width:\s*none;/);
    expect(css).toMatch(/\*::-webkit-scrollbar\s*\{\s*display:\s*none;/);
    expect(css).not.toContain('::-webkit-scrollbar-thumb');
  });
});
