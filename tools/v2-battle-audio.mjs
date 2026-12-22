#!/usr/bin/env node
/**
 * The raid's own sounds (owner 2026-12-05): cuts the Space Combat Kit audio (VSX Games, from the owner's asset library)
 * into `apps/web/public/assets/audio/battle/<cue>.mp3`. Offline: needs `ffmpeg` and `ffprobe` on the PATH.
 *
 *   node tools/v2-battle-audio.mjs ~/Desktop/Coding/MyProjects/game-assets/library/audio/sfx/space-combat-kit [cue …]
 *
 * Each source loses its leading silence, is cut to its length with a 60 ms fade-out (and a 30 ms fade-in when cut from its middle), high-passed at 50 Hz, made mono at
 * 44.1 kHz, levelled to -16 LUFS and encoded as MP3 (VBR q4). It prints each cue's final length and size.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PREFIX = 'universalvehiclecombat--demoassets--audio--';
const AOE = '../stylized-vfx-bundle/stylized-aoe-vfx--audio--wav--';
/**
 * cue, source file after the prefix (or a path from the kit's folder, with a `/`), seconds kept at most, and (optional)
 * seconds skipped after the leading silence, so a capsule's peak meets its landing. A battle
 * sound lasts 1.5 s at most (owner 2026-12-15); the rocket's burn is its flight, not a hit.
 */
export const CUES = [
  ['gunLight', 'weapons--blaster.wav', 0.45],
  ['gunHeavy', 'weapons--energyweapon-heavy.wav', 0.8],
  ['beam', 'weapons--laser-pulse.wav', 0.6],
  ['zap', 'explosion-electrical.wav', 1.2],
  ['hitMetal', 'collisions--collision-metallic.wav', 0.5],
  ['crunch', 'collisions--collision-metallic2.wav', 0.9],
  ['blast', 'explosions--explosion-small.wav', 1.2],
  ['boomShip', 'explosions--explosion-medium.wav', 1.4],
  ['boomBig', 'explosions--explosion-large.wav', 1.5],
  ['rocketBurn', 'burn.wav', 3.2],
  // A chunk of loot landing in the rocket (owner 2026-12-06); one every 90 ms at most, so it stays short.
  ['loot', 'pickup.wav', 0.4],
  // A Repair ship's mend (review E2): a soft rising shimmer, picked over the kit's 3.5 s power-up hum.
  // A mend (owner 2026-12-17: the heal-burst's rising hiss and bell rang like a warning): the warm low swell of a heal
  // area's close, from its fullest part; no chime.
  ['mend', `${AOE}sergi--sfx-vefects-stylized-aoe-heal-area-end-01.wav`, 0.7, 0.55],
  // What became of a round (savaş okunabilirliği R1, 2026-12-17), picked by spectrogram of 5 each. A barrier stopping it:
  // Kenney forceField_002, the brightest hum of the five (over 000/001/003/004), its 0.14 s swell skipped so the hum meets
  // the round. A round glancing off: Kenney laserSmall_001, a falling ping in 0.24 s (over impactMetal_000–004, dull
  // thuds with nothing over 500 Hz, and laserSmall_002, a longer fall that reads as a shot).
  ['block', '../kenney-sci-fi-sounds/audio--forcefield-002.ogg', 0.45, 0.1],
  ['ping', '../kenney-sci-fi-sounds/audio--lasersmall-001.ogg', 0.3],
  // An Assassin's first strike (R8): Vefects slash-circle generic, one tight bright cut that dies fast (over slash dark,
  // electric and circle electric/dark, broad and 1.4–1.7 s long).
  ['strike', '../stylized-vfx-bundle/stylized-vfx--sounds--slashes-piercing--wav--sfx-slash-circle-generic.wav', 0.5, 0.04],
  // The capsules (Faz 5 step 5.8b): each lands with its own sound, swelling to the landing (DROP_S, 0.25 s). Picked of
  // 3 each by fit and by where the energy sits in the first 1.5 s: RAGE fire-burst (over buff-cast, bright and cute, and the
  // kit's 3.5 s power-up hum), MEND heal-burst-02 (over light-burst and the Repair ship's heal-burst-01), PLASMA
  // lightning-hit, a crack per bolt (over electric-burst, long, and magic electric-hit), BLIGHT poison-burst (over
  // poison-area-cast, late, and toxic smoke, 5 s), BREAKER earth-burst (over rocksfall and a generic explosion), SMOKE
  // air-burst (over classic smoke, 5 s, and air-area-cast, late).
  ['capRage', `${AOE}chinchi--sfx-vefects-stylized-aoe-fire-burst-01.wav`, 1.2, 0.4],
  ['capMend', `${AOE}sergi--sfx-vefects-stylized-aoe-heal-burst-02.wav`, 1.2, 0.2],
  ['capPlasma', '../stylized-vfx-bundle/anime-stylized-vfx--sounds--wav--sfx-lightning-hit.wav', 0.7],
  ['capBlight', `${AOE}sergi--sfx-vefects-stylized-aoe-poison-burst-01.wav`, 1.3, 0.1],
  ['capBreaker', `${AOE}chinchi--sfx-vefects-stylized-aoe-earth-burst-01.wav`, 1.3, 0.2],
  ['capSmoke', `${AOE}sergi--sfx-vefects-stylized-aoe-air-burst-01.wav`, 1.3, 0.4],
];
const KENNEY = '../kenney-sci-fi-sounds/audio--';
const IMPACT = '../../impact/kenney-impact-sounds/audio--';
const SFX50 = '../scifi-sfx-50/';
const LASER = '../laser-shots/';
/**
 * THE LAYERED TAKES (owner 2026-12-22; AU-02 vary what repeats, AU-03 layer an impact). The kit has one take of each
 * gun and blast, and 85–94 % of its energy lies under 150 Hz, which a phone's speaker barely plays. Each take keeps the
 * kit's own sound as its body and lays a crack or a crunch over it, higher up, where a phone is loud. A layer is
 * `[file, gain dB, { rate, from, at, hp }]`: its peak levelled first, played `rate` times as fast, from `from` s in,
 * starting `at` s into the take, high-passed at `hp` Hz. A take past the first of its cue is named `<cue>-<n>`.
 */
const four = (cue, keep, layers) => [0, 1, 2, 3].map((n) => [n === 0 ? cue : `${cue}-${n + 1}`, keep, layers(n)]);
const PITCH = [1, 0.94, 1.06, 0.97];
export const TAKES = [
  ...four('gunLight', 0.4, (n) => [['weapons--blaster.wav', 0, { rate: PITCH[n], hp: 140 }], [`${LASER}${['laser9', 'laser10', 'laser9', 'laser10'][n]}.wav`, -9, { rate: [1, 1, 1.12, 0.9][n] }]]),
  ...four('gunHeavy', 0.7, (n) => [['weapons--energyweapon-heavy.wav', 0, { rate: PITCH[n], hp: 90 }], ['weapons--energyweapon.wav', -5, { rate: PITCH[3 - n], hp: 200 }], [`${KENNEY}laserlarge-00${n}.ogg`, -8, { hp: 400 }]]),
  ...four('beam', 0.6, (n) => [['weapons--laser-pulse.wav', 0, { rate: PITCH[n], hp: 120 }], [`${LASER}laser12.wav`, -8, { rate: PITCH[3 - n] }]]).slice(0, 3),
  ...four('hitMetal', 0.4, (n) => [['collisions--collision-metallic.wav', -4, { rate: PITCH[n], hp: 120 }], [`${IMPACT}impactmetal-medium-00${n}.ogg`, 0, {}]]),
  // A heavy round landing on a ship: the plate buckles (a low plate thump) under the crack of the metal.
  ...four('hitHeavy', 0.5, (n) => [[`${IMPACT}impactplate-heavy-00${n}.ogg`, 0, { hp: 90 }], [`${IMPACT}impactmetal-medium-00${n}.ogg`, -4, { rate: 0.8 }], ['weapons--energyhit.wav', -4, { rate: PITCH[n], hp: 120 }]]),
  ...four('blast', 0.9, (n) => [['explosions--explosion-small.wav', 0, { rate: PITCH[n], hp: 90 }], [`${KENNEY}explosioncrunch-002.ogg`, -4, { from: 0.18, rate: PITCH[3 - n], hp: 200 }]]).slice(0, 3),
  // A ship lost, by its size: a small one pops, a middling one bursts, a big one goes down slow and low.
  ...four('boomLight', 0.7, (n) => [[`${SFX50}explosion-02.ogg`, 0, { rate: 1.15 * PITCH[n], hp: 150 }], ['explosions--explosion-small.wav', -3, { rate: 1.2 * PITCH[3 - n], hp: 90 }], [`${IMPACT}impactmetal-medium-00${n}.ogg`, -8, {}]]),
  ...four('boomShip', 1.3, (n) => [['explosions--explosion-medium.wav', 0, { rate: PITCH[n], hp: 70 }], [`${KENNEY}explosioncrunch-00${[2, 1, 2, 3][n]}.ogg`, -2, { ...(n % 2 === 0 ? { from: 0.18 } : {}), rate: PITCH[3 - n], hp: 200 }], [`${SFX50}explosion-02.ogg`, -7, { rate: PITCH[n], hp: 200 }]]),
  ...four('boomHeavy', 1.5, (n) => [['explosions--explosion-medium.wav', 0, { rate: 0.8 * PITCH[n], hp: 60 }], [`${KENNEY}explosioncrunch-002.ogg`, -2, { from: 0.14, rate: 0.72 * PITCH[n], hp: 150 }], ['collisions--collision-metallic2.wav', -5, { rate: 0.6 * PITCH[3 - n], at: 0.12, hp: 150 }], [`${IMPACT}impactplate-heavy-00${n}.ogg`, -6, { rate: 0.7, at: 0.34 }]]).slice(0, 3),
  ...four('boomBig', 1.5, (n) => [['explosions--explosion-large.wav', 0, { rate: PITCH[n], hp: 60 }], [`${KENNEY}explosioncrunch-002.ogg`, -1, { from: 0.14, rate: 0.62 * PITCH[n], hp: 150 }], [`${SFX50}explosion-02.ogg`, -5, { rate: 0.7 * PITCH[3 - n], at: 0.05, hp: 180 }]]).slice(0, 3),
  // A ship set down in the line-up: its braking jet, then its weight on the field's cushion as the dust rolls out. The small
  // one lands on a plate too (owner 2026-12-22: impactMetal rang on one note at 900 Hz, "like knocking on an empty figurine").
  ...four('landLight', 0.45, (n) => [[`${KENNEY}thrusterfire-00${n}.ogg`, -5, { from: 1.1, rate: 1.7 * PITCH[n], hp: 250 }], [`${IMPACT}impactplate-medium-00${n}.ogg`, 0, { at: 0.26, rate: 0.9, hp: 90 }], [`${IMPACT}impactpunch-medium-00${n}.ogg`, -2, { at: 0.26, hp: 90 }]]).slice(0, 3),
  ...four('landHeavy', 0.65, (n) => [[`${KENNEY}thrusterfire-00${n}.ogg`, -4, { from: 1.1, rate: 1.15 * PITCH[n], hp: 180 }], [`${IMPACT}impactplate-heavy-00${n}.ogg`, 0, { at: 0.28, rate: 0.85, hp: 80 }], [`${IMPACT}impactpunch-heavy-00${n}.ogg`, -3, { at: 0.28, hp: 80 }]]).slice(0, 3),
  // A star won: a plate stamped with a clean ring over it. One take: a reward is known by its sound (AU-02).
  ['starWon', 1.1, [[`${IMPACT}impactplate-heavy-002.ogg`, -3, { hp: 120 }], [`${IMPACT}impactbell-heavy-000.ogg`, 0, { rate: 1.5 }]]],
  // The field won: one deep struck toll under the last blast's roll.
  ['fieldWon', 1.5, [[`${IMPACT}impactbell-heavy-001.ogg`, 0, { rate: 0.8 }], [`${IMPACT}impactbell-heavy-000.ogg`, -6, { rate: 0.6 }], [`${KENNEY}lowfrequency-explosion-000.ogg`, -4, { from: 0.15, hp: 70 }], [`${KENNEY}explosioncrunch-002.ogg`, -9, { from: 0.18, rate: 0.7, hp: 200 }]]],
];

const FADE = 0.06;

/** The ffmpeg filter chain for a cue kept `keep` seconds, given the source's length in seconds. */
export function filterFor(keep, length, skip = 0) {
  const kept = Math.min(keep, length - skip);
  return [
    'silenceremove=start_periods=1:start_threshold=-50dB',
    `atrim=start=${skip.toFixed(3)}:end=${(skip + kept).toFixed(3)}`,
    'asetpts=PTS-STARTPTS',
    // Cut from the middle, it would start with a click.
    ...(skip > 0 ? ['afade=t=in:st=0:d=0.03'] : []),
    `afade=t=out:st=${Math.max(0, kept - FADE).toFixed(3)}:d=${FADE}`,
    'highpass=f=50',
    'loudnorm=I=-16:TP=-1.5:LRA=11',
  ].join(',');
}

/** A layer's own chain: cut, sped or slowed, high-passed, its peak brought to 0 dB and then to its gain, set in its place. */
export function layerFilter([, gain, { rate = 1, from = 0, at = 0, hp = 60 }], peak) {
  return [
    'aresample=44100', 'aformat=channel_layouts=mono',
    'silenceremove=start_periods=1:start_threshold=-50dB',
    ...(from > 0 ? [`atrim=start=${from.toFixed(3)}`, 'asetpts=PTS-STARTPTS', 'afade=t=in:st=0:d=0.01'] : []),
    ...(rate === 1 ? [] : [`asetrate=${String(Math.round(44100 * rate))}`, 'aresample=44100']),
    `highpass=f=${String(hp)}`,
    ...(peak === undefined ? [] : [`volume=${(gain - peak).toFixed(2)}dB`, ...(at > 0 ? [`adelay=${String(Math.round(at * 1000))}`] : [])]),
  ].join(',');
}

/** The mix of a take's layers: driven a little, which gives its low end overtones a phone can play, then cut and levelled. */
export const mixFilter = (count, keep) => [
  `amix=inputs=${String(count)}:normalize=0:duration=longest`, 'volume=-3dB', 'asoftclip=type=tanh:threshold=0.7',
  `atrim=end=${keep.toFixed(3)}`, `afade=t=out:st=${Math.max(0, keep - Math.max(FADE, keep * 0.25)).toFixed(3)}:d=${Math.max(FADE, keep * 0.25).toFixed(3)}`,
  'loudnorm=I=-16:TP=-1.5:LRA=11',
].join(',');

/**
 * THE BATTLE'S BED (owner 2026-12-22, AU-01): the same guns and blasts, far off. `period` seconds that repeat exactly: every
 * sound that runs past the end goes on at the start, the filters run round twice, and the file is the loop with a margin
 * at both ends (`BED` in `lib/sound.ts` loops inside it). Seeded: the same file every time.
 */
export const BED = {
  period: 8, margin: 0.2, rate: 22050, keep: ['explosions--explosion-medium.wav', 'explosions--explosion-small.wav', 'weapons--energyweapon-heavy.wav', 'weapons--blaster.wav', `${KENNEY}explosioncrunch-002.ogg`],
  events: 44, low: 170, high: 900,
};
export function bedOf(sources, { period, rate, events, low, high }) {
  const n = Math.round(period * rate);
  let seed = 7;
  const roll = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const dry = new Float32Array(n);
  for (let e = 0; e < events; e++) {
    const from = sources[Math.floor(roll() * sources.length)], start = Math.floor(((e + roll()) / events) * n), pace = 0.7 + roll() * 0.5, gain = 0.25 + roll() * 0.75;
    for (let i = 0; i * pace < from.length; i++) dry[(start + i) % n] += from[Math.floor(i * pace)] * gain;
  }
  // The air between: a breath of noise that swells and sinks once a loop.
  const wet = Float32Array.from(dry, (v, i) => v + (roll() * 2 - 1) * 0.5 * (1 + 0.35 * Math.sin((i / n) * Math.PI * 2)));
  for (const [seconds, gain] of [[0.13, 0.55], [0.23, 0.45], [0.41, 0.3], [0.67, 0.2]]) { const d = Math.round(seconds * rate); for (let i = 0; i < n; i++) wet[i] += dry[(i - d + n) % n] * gain; }
  const once = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  for (const [hz, pass] of [[high, 'LOW'], [high, 'LOW'], [low, 'HIGH'], [low, 'HIGH']]) {
    const k = once(hz);
    let state = 0;
    const was = wet.slice();
    for (let round = 0; round < 2; round++) for (let i = 0; i < n; i++) { state += k * (was[i] - state); wet[i] = pass === 'LOW' ? state : was[i] - state; }
  }
  const peak = wet.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return wet.map((v) => (v / peak) * 0.7);
}

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function main() {
  const given = process.argv[2];
  if (!given) throw new Error('usage: node tools/v2-battle-audio.mjs <space-combat-kit audio folder>');
  const source = resolve(given.replace(/^~(?=$|\/)/, homedir()));
  const out = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/web/public/assets/audio/battle');
  mkdirSync(out, { recursive: true });
  // Optional cue names after the folder: cut only those.
  const only = process.argv.slice(3);
  const ENCODE = ['-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '4'];
  const report = (cue, target) => {
    const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', target]).trim());
    console.log(`${cue.padEnd(12)} ${seconds.toFixed(2)} s  ${String(statSync(target).size).padStart(6)} B`);
  };
  for (const [cue, keep, layers] of TAKES) {
    if (only.length > 0 && !only.some((o) => cue === o || cue.startsWith(`${o}-`))) continue;
    const files = layers.map(([file]) => join(source, file.includes('/') ? file : PREFIX + file));
    const chains = layers.map((layer, i) => {
      const heard = spawnSync('ffmpeg', ['-hide_banner', '-i', files[i], '-af', `${layerFilter(layer)},volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
      const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(heard)?.[1]);
      if (!Number.isFinite(peak)) throw new Error(`no peak: ${files[i]}`);
      return `[${String(i)}:a]${layerFilter(layer, peak)}[l${String(i)}]`;
    });
    const target = join(out, `${cue}.mp3`);
    run('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex',
      `${chains.join(';')};${layers.map((_, i) => `[l${String(i)}]`).join('')}${mixFilter(layers.length, keep)}[o]`, '-map', '[o]', ...ENCODE, target]);
    report(cue, target);
  }
  if (only.length === 0 || only.includes('warBed')) {
    const sources = BED.keep.map((file) => {
      const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', join(source, file.includes('/') ? file : PREFIX + file), '-ac', '1', '-ar', String(BED.rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }).stdout;
      const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 4)));
      const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      return samples.map((v) => v / peak);
    });
    const loop = bedOf(sources, BED), edge = Math.round(BED.margin * BED.rate);
    const file = Float32Array.from({ length: loop.length + 2 * edge }, (_, i) => loop[(i - edge + loop.length) % loop.length]);
    const target = join(out, 'warBed.mp3');
    const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(BED.rate), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '4', target], { input: Buffer.from(file.buffer) });
    if (made.status !== 0) throw new Error(made.stderr.toString());
    report('warBed', target);
  }
  const layered = new Set(TAKES.map(([cue]) => cue));
  for (const [cue, file, keep, skip = 0] of CUES) {
    if (layered.has(cue) || (only.length > 0 && !only.includes(cue))) continue;
    const input = join(source, file.includes('/') ? file : PREFIX + file);
    const length = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', input]).trim());
    const target = join(out, `${cue}.mp3`);
    run('ffmpeg', ['-y', '-v', 'error', '-i', input, '-af', filterFor(keep, length, skip), ...ENCODE, target]);
    report(cue, target);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
