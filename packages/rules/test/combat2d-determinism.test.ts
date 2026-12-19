import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detAtan2, detCos, detSin } from '../src/combat2d/detMath.js';

/**
 * v2 PLAN §4.1 / STEP 0.3 (docs/astera-v2-tam-entegrasyon-plani.md §10). A live drop is
 * simulated on the phone and again on the server; the two must agree bit for bit. IEEE 754
 * fixes + − × ÷ and sqrt in every JS engine; the transcendental Math functions are left to
 * each engine's libm and differ (JavaScriptCore on iOS uses Apple's). The engine therefore
 * computes them itself, from arithmetic alone.
 */
/** Every battle folder: the fleet engine and the base siege (v2 §10.2c). */
const SRCS = ['../src/combat2d', '../src/siege2d'].map((d) => join(import.meta.dirname, d));

describe('combat2d determinism', () => {
  it('detAtan2 agrees with Math.atan2 to within one ulp-scale error everywhere', () => {
    const values = [0, 1e-300, 1e-9, 0.001, 0.3, 0.4375, 0.6875, 1, 1.1875, 2.4375, 3, 17, 1e6, 1e300];
    let worst = 0;
    for (const ay of values) for (const ax of values) for (const sy of [1, -1]) for (const sx of [1, -1]) {
      const y = sy * ay, x = sx * ax;
      worst = Math.max(worst, Math.abs(detAtan2(y, x) - Math.atan2(y, x)));
    }
    for (let k = 0; k < 4096; k++) {
      const a = (k / 4096) * 2 * Math.PI - Math.PI;
      const y = Math.sin(a) * 37.5, x = Math.cos(a) * 37.5;
      worst = Math.max(worst, Math.abs(detAtan2(y, x) - Math.atan2(y, x)));
    }
    expect(worst).toBeLessThan(1e-15);
  });

  it('detSin and detCos agree with Math.sin and Math.cos to 1e-15 over the angles a battle uses (R2 D1)', () => {
    let worst = 0;
    for (let i = -20_000; i <= 20_000; i++) {
      const a = i * 0.0031;
      worst = Math.max(worst, Math.abs(detSin(a) - Math.sin(a)), Math.abs(detCos(a) - Math.cos(a)));
    }
    expect(worst).toBeLessThan(1e-15);
    expect([detSin(0), detCos(0)]).toEqual([0, 1]);
  });
  it('detAtan2 keeps the axes and signed zeros of Math.atan2 exactly', () => {
    for (const [y, x] of [[0, 1], [0, -1], [-0, -1], [1, 0], [-1, 0], [0, 0], [-0, 0], [0, -0], [-0, -0], [5, 5], [-5, -5]] as const) {
      expect(Object.is(detAtan2(y, x), Math.atan2(y, x)), `${String(y)},${String(x)}`).toBe(true);
    }
  });

  it('the engine calls no engine-defined Math function and no ** operator', () => {
    const banned = /Math\.(atan2|atan|asin|acos|sin|cos|tan|exp|expm1|log|log1p|log2|log10|pow|hypot|cbrt|sinh|cosh|tanh|random)\b|\*\*(?!\/)/;
    // every file of the engine, its sub-folders too (siege2d/mind: the commanders)
    const offenders = SRCS.flatMap((src) => readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !f.endsWith('detMath.ts')).map((f) => join(src, f)))
      .flatMap((f) => readFileSync(f, 'utf8').split('\n')
        .map((line, i) => ({ f, i: i + 1, line: line.replace(/\/\/.*$/, '').replace(/^\s*\/?\*.*$/, '') }))
        .filter(({ line }) => banned.test(line)).map(({ f, i }) => `${f}:${String(i)}`));
    expect(offenders).toEqual([]);
  });
});
