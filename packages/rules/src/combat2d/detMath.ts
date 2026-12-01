/**
 * DETERMINISTIC TRANSCENDENTALS (v2 plan §4.1). The battle runs on the phone and again on the
 * server and must agree bit for bit. IEEE 754 fixes + − × ÷ in every JS engine, but each engine
 * computes `Math.atan2` with its own libm (JavaScriptCore on iOS uses Apple's), so the engine
 * may not call it. This is fdlibm's `atan`/`atan2` (the algorithm V8 and SpiderMonkey already
 * use) written in arithmetic alone; the high word is read through a DataView, which is exact.
 */
const ATAN_HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.5707963267948965580];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2,
  4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2,
];
const PI = 3.1415926535897931160;
const PI_LO = 1.2246467991473532e-16;
const PI_O_2 = 1.5707963267948965580;
const PI_O_4 = 7.8539816339744827900e-1;
/** 2^66 and 2^-29, written out exactly (fdlibm's thresholds). */
const TWO_66 = 73786976294838206464;
const TWO_M29 = 0.00000000186264514923095703125;

const view = new DataView(new ArrayBuffer(8));
/** The double's high 32 bits without the sign: exponent and top of the mantissa. */
function highWord(v: number): number {
  view.setFloat64(0, v);
  return view.getUint32(0) & 0x7fffffff;
}
const negative = (v: number): boolean => v < 0 || Object.is(v, -0);

/** fdlibm `atan`, for a finite or infinite argument. */
function detAtan(input: number): number {
  const ax = Math.abs(input);
  if (ax >= TWO_66) return input < 0 ? -(ATAN_HI[3]! + ATAN_LO[3]!) : ATAN_HI[3]! + ATAN_LO[3]!;
  let x = input;
  let id = -1;
  if (ax < 0.4375) {
    if (ax < TWO_M29) return input;
  } else if (ax < 1.1875) {
    if (ax < 0.6875) { id = 0; x = (2 * ax - 1) / (2 + ax); } else { id = 1; x = (ax - 1) / (ax + 1); }
  } else if (ax < 2.4375) { id = 2; x = (ax - 1.5) / (1 + 1.5 * ax); } else { id = 3; x = -1 / ax; }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT[0]! + w * (AT[2]! + w * (AT[4]! + w * (AT[6]! + w * (AT[8]! + w * AT[10]!)))));
  const s2 = w * (AT[1]! + w * (AT[3]! + w * (AT[5]! + w * (AT[7]! + w * AT[9]!))));
  if (id < 0) return x - x * (s1 + s2);
  const r = ATAN_HI[id]! - ((x * (s1 + s2) - ATAN_LO[id]!) - x);
  return input < 0 ? -r : r;
}

/** fdlibm `atan2`: the same quadrants, axes and signed zeros as `Math.atan2`. */
export function detAtan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return Number.NaN;
  if (x === 1) return detAtan(y);
  const m = (negative(y) ? 1 : 0) | (negative(x) ? 2 : 0);
  if (y === 0) return m === 2 ? PI : m === 3 ? -PI : y;
  if (x === 0) return negative(y) ? -PI_O_2 : PI_O_2;
  if (!Number.isFinite(x)) {
    if (!Number.isFinite(y)) return [PI_O_4, -PI_O_4, 3 * PI_O_4, -3 * PI_O_4][m]!;
    return [0, -0, PI, -PI][m]!;
  }
  if (!Number.isFinite(y)) return negative(y) ? -PI_O_2 : PI_O_2;
  const k = (highWord(y) - highWord(x)) >> 20;
  let z: number;
  if (k > 60) {
    z = PI_O_2 + 0.5 * PI_LO;
    if (m >= 2) return m === 2 ? z : -z;
  } else if (negative(x) && k < -60) z = 0;
  else z = detAtan(Math.abs(y / x));
  switch (m) {
    case 0: return z;
    case 1: return -z;
    case 2: return PI - (z - PI_LO);
    default: return (z - PI_LO) - PI;
  }
}
