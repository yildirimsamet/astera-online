#!/usr/bin/env node
/**
 * The raid's own sounds (owner 2026-12-05): cuts the Space Combat Kit audio (VSX Games, from the owner's asset library)
 * into `apps/web/public/assets/audio/battle/<cue>.mp3`. Offline: needs `ffmpeg` and `ffprobe` on the PATH.
 *
 *   node tools/v2-battle-audio.mjs ~/Desktop/Coding/MyProjects/game-assets/library/audio/sfx/space-combat-kit
 *
 * Each source loses its leading silence, is cut to its length with a 60 ms fade-out, high-passed at 50 Hz, made mono at
 * 44.1 kHz, levelled to -16 LUFS and encoded as MP3 (VBR q4). It prints each cue's final length and size.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PREFIX = 'universalvehiclecombat--demoassets--audio--';
/**
 * cue, source file after the prefix (or a path from the kit's folder, with a `/`), seconds kept at most. A battle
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
  ['mend', '../stylized-vfx-bundle/stylized-aoe-vfx--audio--wav--sergi--sfx-vefects-stylized-aoe-heal-burst-01.wav', 1.0],
];
const FADE = 0.06;

/** The ffmpeg filter chain for a cue kept `keep` seconds, given the source's length in seconds. */
export function filterFor(keep, length) {
  const kept = Math.min(keep, length);
  return [
    'silenceremove=start_periods=1:start_threshold=-50dB',
    `atrim=end=${kept.toFixed(3)}`,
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
  for (const [cue, file, keep] of CUES) {
    const input = join(source, file.includes('/') ? file : PREFIX + file);
    const length = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', input]).trim());
    const target = join(out, `${cue}.mp3`);
    run('ffmpeg', ['-y', '-v', 'error', '-i', input, '-af', filterFor(keep, length), '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '4', target]);
    const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', target]).trim());
    console.log(`${cue.padEnd(11)} ${seconds.toFixed(2)} s  ${String(statSync(target).size).padStart(6)} B  (source ${length.toFixed(2)} s, kept at most ${keep} s)`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
