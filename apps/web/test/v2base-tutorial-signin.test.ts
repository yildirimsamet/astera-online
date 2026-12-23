import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, '../src/v2base/v2base.css'), 'utf8');
const layer = (selector: string): number => {
  const rule = css.split('}').find((block) => block.split('{')[0]?.split('*/').at(-1)?.trim() === selector);
  return Number(/z-index:\s*(\d+)/u.exec(rule ?? '')?.[1] ?? Number.NaN);
};

describe('sign in during the first lesson', () => {
  /** Owner 2026-12-24: a commander back on a new phone met the greeting, and its veil took every press on "Sign in". */
  it('stands over the greeting\'s veil, under the coach and the sign-in form', () => {
    const bar = layer('body:has(> .v2-npc-scrim) .v2-sandbox-top-wrap');
    expect(bar).toBeGreaterThan(layer('.v2-npc-scrim'));
    expect(bar).toBeLessThan(layer('.v2-npc-coach'));
    expect(bar).toBeLessThan(layer('.v2-auth-scrim'));
  });
});
