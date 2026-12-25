/** The dragon's head, claw and tail plume. z runs forward, y up. node tools/legend-rings/dragon.mjs */
import { ball, curve, Sculpt, writeModel } from './sculpt.mjs';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
const RED = [0.60, 0.030, 0.022], DEEP = [0.20, 0.008, 0.012], GOLD = [0.92, 0.52, 0.13], BONE = [0.90, 0.78, 0.55], DARK = [0.10, 0.055, 0.035];
const hide = (x, y, z) => ({ rgb: mix(RED, DEEP, (y - 0.05) * 3.2 + Math.max(0, -z) * 0.4), gloss: 0.62, scale: Math.max(0, Math.min(1, (0.30 - z) * 4)) });
const gold = { rgb: GOLD, gloss: 0.95 };
const lip = { rgb: mix(RED, GOLD, 0.62), gloss: 0.8 };
const maw = { rgb: [0.42, 0.010, 0.016], gloss: 0.7, glow: 0.10 };
const tooth = { rgb: [0.98, 0.93, 0.80], gloss: 0.9 };

function head() {
  const s = new Sculpt();
  // Neck, skull, muzzle.
  s.add(curve([[0, -0.03, -0.62, 0.185], [0, 0.0, -0.40, 0.185], [0, 0.055, -0.15, 0.18]], 4), hide, 0.05);
  s.add(ball([0, 0.10, -0.02], [0.185, 0.155, 0.24]), hide, 0.08);
  s.add(ball([0, 0.075, 0.30], [0.135, 0.092, 0.30]), hide, 0.09);
  s.add(ball([0, 0.105, 0.52], [0.115, 0.075, 0.115]), hide, 0.06);
  s.add(ball([0.055, 0.145, 0.555], [0.046, 0.040, 0.058]), lip, 0.03, true);
  s.add(curve([[0, 0.20, 0.10, 0.030], [0, 0.175, 0.28, 0.028], [0, 0.165, 0.43, 0.022]], 4), gold, 0.04);
  // Cheeks and the heavy brow that makes it look angry.
  s.add(ball([0.150, 0.02, 0.03], [0.085, 0.105, 0.17]), hide, 0.06, true);
  s.add(curve([[0.060, 0.170, 0.295, 0.028], [0.125, 0.222, 0.205, 0.046], [0.190, 0.262, 0.045, 0.042], [0.235, 0.330, -0.13, 0.012]], 5), { rgb: mix(RED, GOLD, 0.45), gloss: 0.8 }, 0.03, true);
  // The upper lip runs back in a snarl.
  s.add(curve([[0.055, 0.050, 0.615, 0.030], [0.118, 0.030, 0.50, 0.032], [0.128, 0.020, 0.32, 0.028], [0.165, -0.030, 0.12, 0.026]], 5), lip, 0.03, true);
  // The lower jaw hangs open.
  s.add(curve([[0.115, -0.055, 0.00, 0.075], [0.100, -0.155, 0.18, 0.056], [0.078, -0.225, 0.36, 0.046], [0.035, -0.265, 0.495, 0.042]], 5), hide, 0.05, true);
  s.add(ball([0, -0.225, 0.33], [0.085, 0.036, 0.19]), hide, 0.05);
  s.add(curve([[0.128, -0.085, 0.10, 0.022], [0.105, -0.165, 0.27, 0.022], [0.060, -0.215, 0.455, 0.022]], 5), lip, 0.02, true);
  // The mouth, and a tongue in it.
  s.cut(curve([[0, -0.060, 0.02, 0.070], [0, -0.080, 0.22, 0.072], [0, -0.095, 0.45, 0.070], [0, -0.10, 0.70, 0.075]], 4), maw, 0.02);
  s.add(curve([[0, -0.140, 0.05, 0.040], [0, -0.165, 0.25, 0.040], [0, -0.150, 0.42, 0.032], [0, -0.085, 0.56, 0.014]], 5, [[0, 1, 0], 0.45]), { rgb: [0.75, 0.05, 0.05], gloss: 0.9 }, 0.012);
  // Teeth: four fangs, and a row between them.
  const fang = (x, y, z, long, thick, up) => s.add(curve([[x, y, z, thick], [x * 1.04, y + long * 0.55 * up, z + 0.012, thick * 0.72], [x * 0.98, y + long * up, z - 0.012, 0.002]], 4), tooth, 0.006, true);
  fang(0.088, 0.020, 0.545, 0.150, 0.023, -1); fang(0.122, 0.005, 0.385, 0.105, 0.018, -1);
  fang(0.066, -0.195, 0.462, 0.135, 0.020, 1); fang(0.100, -0.160, 0.290, 0.085, 0.015, 1);
  for (const [x, z] of [[0.040, 0.600], [0.112, 0.470], [0.128, 0.310], [0.138, 0.245], [0.148, 0.185]]) fang(x, 0.012, z, 0.058, 0.013, -1);
  for (const [x, z] of [[0.028, 0.500], [0.088, 0.380], [0.108, 0.215], [0.116, 0.150]]) fang(x, -0.17 + (0.35 - z) * 0.16, z, 0.052, 0.011, 1);
  // Nostrils and burning eyes set deep under the brow.
  s.cut(ball([0.062, 0.158, 0.600], [0.020, 0.017, 0.030]), { rgb: [0.25, 0.02, 0.01], gloss: 0.3, glow: 0.35 }, 0.012, true);
  s.cut(ball([0.158, 0.150, 0.185], [0.050, 0.042, 0.066]), { rgb: DEEP, gloss: 0.3 }, 0.02, true);
  s.add(ball([0.132, 0.148, 0.185], [0.044, 0.040, 0.054]), { rgb: [1, 0.78, 0.25], gloss: 1, glow: 1 }, 0.004, true);
  // Antlers sweeping back, each with two tines.
  const horn = (x, y, z) => ({ rgb: mix(mix(GOLD, BONE, (y - 0.24) * 5), DARK, (y - 0.52) * 4 + Math.max(0, -z - 0.55) * 2), gloss: 0.75 });
  s.add(curve([[0.095, 0.205, -0.03, 0.050], [0.150, 0.335, -0.16, 0.041], [0.215, 0.430, -0.36, 0.033], [0.250, 0.545, -0.58, 0.022], [0.235, 0.700, -0.76, 0.005]], 6), horn, 0.03, true);
  s.add(curve([[0.180, 0.385, -0.24, 0.030], [0.270, 0.470, -0.27, 0.021], [0.330, 0.610, -0.34, 0.004]], 5), horn, 0.02, true);
  s.add(curve([[0.235, 0.480, -0.46, 0.024], [0.320, 0.510, -0.57, 0.016], [0.380, 0.600, -0.70, 0.004]], 5), horn, 0.02, true);
  // A frill of blades behind the jaw, and a barbed chin.
  for (const [y, back, rise, size] of [[0.16, -0.40, 0.20, 0.050], [0.07, -0.44, 0.07, 0.055], [-0.03, -0.38, -0.09, 0.050], [-0.10, -0.24, -0.20, 0.040]])
    s.add(curve([[0.165, y, -0.02, size], [0.275, y + rise * 0.45, back * 0.55, size * 0.75], [0.345, y + rise, back, 0.004]], 5, [[1, 0.1, 0.55], 0.34]), (x, _, z) => ({ rgb: mix(RED, GOLD, (Math.abs(x) - 0.20) * 7), gloss: 0.7, glow: Math.max(0, Math.abs(x) - 0.29) * 2.2 + Math.max(0, z) * 0 }), 0.02, true);
  s.add(curve([[0.020, -0.285, 0.44, 0.024], [0.032, -0.375, 0.36, 0.016], [0.034, -0.440, 0.24, 0.003]], 4), gold, 0.02, true);
  s.add(curve([[0.060, -0.255, 0.28, 0.022], [0.080, -0.345, 0.18, 0.014], [0.085, -0.395, 0.07, 0.003]], 4), gold, 0.02, true);
  return s.mesh({ lo: [-0.44, -0.48, -0.80], hi: [0.44, 0.74, 0.68], cell: 0.0072, triangles: [9500, 1500] });
}

/** A foreleg reaching out and back, four hooked talons spread. It grows from the origin toward +x. */
function claw() {
  const s = new Sculpt();
  s.add(ball([0.02, -0.02, 0.0], [0.24, 0.20, 0.30]), hide, 0.05);
  s.add(curve([[0.05, -0.04, 0.00, 0.17], [0.30, -0.16, -0.14, 0.125], [0.42, -0.24, -0.22, 0.095], [0.50, -0.30, -0.06, 0.080], [0.58, -0.36, 0.16, 0.070]], 6), hide, 0.05);
  s.add(ball([0.62, -0.38, 0.23], [0.115, 0.080, 0.125]), hide, 0.05);
  s.add(curve([[0.43, -0.20, -0.27, 0.060], [0.40, -0.10, -0.42, 0.030], [0.36, 0.02, -0.52, 0.004]], 4), gold, 0.03);
  const toe = (dx, dy, dz) => {
    s.add(curve([[0.62, -0.38, 0.24, 0.058], [0.62 + dx * 0.55, -0.36 + dy * 0.5, 0.24 + dz * 0.55, 0.046], [0.62 + dx, -0.42 + dy, 0.24 + dz, 0.040]], 4), hide, 0.03);
    s.add(curve([[0.62 + dx * 0.95, -0.41 + dy, 0.24 + dz * 0.95, 0.036], [0.62 + dx * 1.45, -0.44 + dy, 0.24 + dz * 1.42, 0.028], [0.62 + dx * 1.62, -0.58 + dy, 0.24 + dz * 1.62, 0.003]], 5), { rgb: [0.93, 0.66, 0.25], gloss: 0.95 }, 0.008);
  };
  toe(0.17, 0.02, 0.07); toe(0.11, 0.03, 0.17); toe(0.0, 0.02, 0.20); toe(-0.10, -0.03, -0.12);
  return s.mesh({ lo: [-0.26, -0.70, -0.60], hi: [0.98, 0.26, 0.66], cell: 0.0125, triangles: [1500, 240] });
}

/** The tail ends in a plume of flame-shaped blades. It trails toward -z. */
function plume() {
  const s = new Sculpt();
  s.add(curve([[0, 0, 0.30, 0.060], [0, 0, 0.0, 0.058], [0, 0, -0.30, 0.030]], 3), hide, 0.03);
  const flame = (x, y, z) => ({ rgb: mix(mix(RED, GOLD, -z * 1.3), [1, 0.72, 0.25], -z * 1.3 - 0.6), gloss: 0.7, glow: Math.max(0, -z - 0.35) * 0.9, sway: Math.min(1, Math.max(0, -z + Math.hypot(x, y) * 0.6)) });
  for (const [x, y, z, size] of [[0, 0.12, -0.97, 0.100], [0, 0.42, -0.72, 0.085], [0, -0.34, -0.72, 0.085], [0, 0.58, -0.36, 0.062], [0, -0.50, -0.38, 0.062], [0.26, 0.16, -0.62, 0.060], [-0.26, -0.08, -0.62, 0.060]])
    s.add(curve([[0, 0, 0.02, 0.05], [x * 0.55, y * 0.75, z * 0.42, size], [x * 0.9, y * 0.98, z * 0.76, size * 0.62], [x, y * 0.86, z, 0.003]], 6, [[1, 0, 0], 0.26]), flame, 0.02);
  return s.mesh({ lo: [-0.36, -0.60, -0.99], hi: [0.36, 0.68, 0.38], cell: 0.0125, triangles: [1300, 260] });
}

const started = Date.now();
const [h, c, p] = await Promise.all([head(), claw(), plume()]);
await writeModel('apps/web/public/assets/models/rings/dragon.glb', { head: h[0], claw: c[0], plume: p[0], 'head-low': h[1], 'claw-low': c[1], 'plume-low': p[1] });
console.log(`${String(Date.now() - started)} ms`);
