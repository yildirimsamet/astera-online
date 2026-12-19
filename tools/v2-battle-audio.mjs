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
import { execFileSync } from 'node:child_process';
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

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function main() {
  const given = process.argv[2];
  if (!given) throw new Error('usage: node tools/v2-battle-audio.mjs <space-combat-kit audio folder>');
  const source = resolve(given.replace(/^~(?=$|\/)/, homedir()));
  const out = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/web/public/assets/audio/battle');
  mkdirSync(out, { recursive: true });
  // Optional cue names after the folder: cut only those.
  const only = process.argv.slice(3);
  for (const [cue, file, keep, skip = 0] of CUES) {
    if (only.length > 0 && !only.includes(cue)) continue;
    const input = join(source, file.includes('/') ? file : PREFIX + file);
    const length = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', input]).trim());
    const target = join(out, `${cue}.mp3`);
    run('ffmpeg', ['-y', '-v', 'error', '-i', input, '-af', filterFor(keep, length, skip), '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '4', target]);
    const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', target]).trim());
    console.log(`${cue.padEnd(11)} ${seconds.toFixed(2)} s  ${String(statSync(target).size).padStart(6)} B  (source ${length.toFixed(2)} s, kept at most ${keep} s)`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
