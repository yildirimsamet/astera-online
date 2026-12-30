import { isPirateName, neutralNumber } from '@astera/rules/base2d';
import i18n from './index.js';

/**
 * AN ABANDONED BASE'S NAME IN THE PLAYER'S LANGUAGE (owner 2026-12-22, D11-1). The server stores "Neutral T1-07"; every
 * answer passes here on its way in (`Api.sendRaw`), so the galaxy, the fleets, the battle log and the alerts all say
 * "Terk edilmiş üs 19". Only a whole string that is such a name changes. A new language refetches (`main.tsx`). A pirate
 * fleet's "Pirates-7" is named the same way, without its number: three stand at a time, told apart by where they are.
 *
 * It has no owner either, and the server fills that field with an English word of its own ("Neutral T1" in the galaxy and
 * in probe reports, "someone" in notifications). Beside an abandoned base's name such a word becomes the base's name
 * (player test, 2026-12-26); a commander's own name stays.
 */
const WORLD = new Set(['name', 'targetName', 'targetPlanetName', 'opponentPlanet']);
const OWNER = new Set(['owner', 'ownerName', 'targetUsername', 'opponentName']);
const NO_OWNER = /^(?:someone|Neutral(?: T[1-3]| Neutral T[1-3]-\d+)?)$/;

const baseName = (text: string): string | null => {
  if (isPirateName(text)) return i18n.t('base2.pirate.name');
  const n = text.startsWith('Neutral T') ? neutralNumber(text) : null;
  return n === null ? null : i18n.t('base2.neutral.name', { n });
};

export function nameNeutrals(body: unknown): unknown {
  if (typeof body === 'string') return baseName(body) ?? body;
  if (Array.isArray(body)) return body.map(nameNeutrals);
  if (typeof body !== 'object' || body === null) return body;
  let base: string | null = null;
  for (const [key, value] of Object.entries(body)) if (WORLD.has(key) && typeof value === 'string') base ??= baseName(value);
  return Object.fromEntries(Object.entries(body).map(([key, value]) => [
    key, base !== null && OWNER.has(key) && typeof value === 'string' && NO_OWNER.test(value) ? base : nameNeutrals(value),
  ]));
}
