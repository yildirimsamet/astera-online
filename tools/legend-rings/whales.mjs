/** The star whale. z runs forward from the flukes to the snout, y up. node tools/legend-rings/whales.mjs */
import { ball, curve, Sculpt, writeModel } from './sculpt.mjs';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
const BACK = [0.020, 0.060, 0.130], FLANK = [0.045, 0.165, 0.290], PALE = [0.66, 0.80, 0.88];
/** `glow` says where the stars may stand, `scale` where the throat is pleated. */
const skin = (x, y, z) => {
  const belly = -y - 0.030 + Math.max(0, z - 0.1) * 0.10 - Math.max(0, -z) * 0.22 + 0.012 * Math.sin(z * 17 + Math.abs(x) * 20);
  return { rgb: mix(mix(BACK, FLANK, (0.10 - y) * 5), PALE, belly * 13), gloss: 0.8, glow: Math.max(0, Math.min(1, 0.5 - belly * 14)) * 0.8, scale: Math.max(0, Math.min(1, belly * 16)) * Math.max(0, Math.min(1, (z + 0.12) * 5)) };
};
const wing = span => (x, y, z) => ({ rgb: mix(mix(BACK, FLANK, 0.5), PALE, (Math.abs(x) - 0.18) * 1.6 + (-y - 0.1) * 0.8), gloss: 0.75, glow: 0.35, sway: Math.max(0, Math.min(1, (Math.abs(x) - 0.13) / span)), scale: 0 * z });

const s = new Sculpt();
// The body: a deep chest drawn out into the tail.
s.add(curve([[0, -0.015, 0.80, 0.075], [0, -0.012, 0.62, 0.138], [0, -0.005, 0.40, 0.185], [0, 0, 0.14, 0.196], [0, 0.010, -0.12, 0.165], [0, 0.022, -0.38, 0.110], [0, 0.026, -0.62, 0.062], [0, 0.022, -0.82, 0.038]], 7), skin, 0.02);
// The long flat rostrum and the full throat under it.
s.add(ball([0, 0.028, 0.72], [0.118, 0.060, 0.235]), skin, 0.06);
s.add(ball([0, -0.085, 0.56], [0.138, 0.090, 0.330]), skin, 0.07);
s.add(ball([0, -0.075, 0.845], [0.080, 0.044, 0.090]), skin, 0.05);
// The mouth is a long line that drops before the eye.
s.cut(curve([[0.010, 0.000, 0.985, 0.006], [0.085, -0.002, 0.88, 0.008], [0.126, -0.016, 0.70, 0.008], [0.158, -0.046, 0.52, 0.008], [0.182, -0.085, 0.44, 0.004]], 7), { rgb: [0.010, 0.028, 0.060], gloss: 0.5 }, 0.012, true);
s.add(ball([0.170, -0.028, 0.455], [0.022, 0.019, 0.026]), skin, 0.02, true);
s.add(ball([0.186, -0.028, 0.456], 0.0095), { rgb: [0.55, 0.95, 1], gloss: 1, glow: 1 }, 0.002, true);
// Knobs along the snout and the ridge down its middle, the blowhole's guard.
for (const [x, y, z] of [[0.030, 0.082, 0.86], [0.036, 0.090, 0.78], [0.042, 0.100, 0.70], [0.075, 0.066, 0.82], [0.085, 0.074, 0.74], [0.095, 0.082, 0.66], [0.066, 0.045, 0.90]]) s.add(ball([x, y - 0.006, z], 0.0125), skin, 0.014, true);
s.add(curve([[0, 0.070, 0.92, 0.012], [0, 0.092, 0.74, 0.015], [0, 0.135, 0.54, 0.020]], 4), skin, 0.03);
s.add(ball([0, 0.158, 0.50], [0.036, 0.024, 0.050]), skin, 0.03);
// The dorsal fin on its hump, and knuckles down to the flukes.
s.add(curve([[0, 0.140, -0.10, 0.055], [0, 0.185, -0.21, 0.040], [0, 0.205, -0.30, 0.010]], 5, [[1, 0, 0], 0.42]), skin, 0.05);
for (let i = 0; i < 6; i++) s.add(ball([0, 0.118 - i * 0.0115, -0.37 - i * 0.062], [0.012, 0.016, 0.022]), skin, 0.018);
// Flippers a third of the body long, their leading edge knobbed.
s.add(curve([[0.130, -0.095, 0.34, 0.058], [0.250, -0.150, 0.27, 0.066], [0.400, -0.205, 0.13, 0.058], [0.530, -0.235, -0.04, 0.040], [0.610, -0.235, -0.18, 0.012]], 7, [[0.32, 0.93, 0.05], 0.30]), wing(0.45), 0.035, true);
for (let i = 0; i < 6; i++) { const t = i / 5; s.add(ball([0.235 + t * 0.325, -0.146 - t * 0.088, 0.335 - t * 0.375], 0.015 - t * 0.004), wing(0.45), 0.02, true); }
// The flukes: two swept wings with a notch between.
s.add(curve([[0.0, 0.020, -0.800, 0.052], [0.120, 0.022, -0.835, 0.066], [0.255, 0.030, -0.880, 0.046], [0.365, 0.046, -0.945, 0.012]], 7, [[0, 1, 0], 0.24]), (x, y, z) => ({ ...wing(1)(x, y, z), sway: 0 }), 0.03, true);

const started = Date.now();
const [whale, small] = await s.mesh({ lo: [-0.66, -0.30, -0.985], hi: [0.66, 0.25, 0.995], cell: 0.0078, triangles: [5200, 900] });
await writeModel('apps/web/public/assets/models/rings/whales.glb', { whale, 'whale-low': small });
console.log(`${String(Date.now() - started)} ms`);
