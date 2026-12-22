import { neutralNumber } from '@astera/rules/base2d';
import i18n from './index.js';

/**
 * AN ABANDONED BASE'S NAME IN THE PLAYER'S LANGUAGE (owner 2026-12-22, D11-1). The server stores "Neutral T1-07"; every
 * answer passes here on its way in (`Api.sendRaw`), so the galaxy, the fleets, the battle log and the alerts all say
 * "Terk edilmiş üs 19". Only a whole string that is such a name changes. A new language refetches (`main.tsx`).
 */
export function nameNeutrals(body: unknown): unknown {
  if (typeof body === 'string') {
    const n = body.startsWith('Neutral T') ? neutralNumber(body) : null;
    return n === null ? body : i18n.t('base2.neutral.name', { n });
  }
  if (Array.isArray(body)) return body.map(nameNeutrals);
  if (typeof body !== 'object' || body === null) return body;
  return Object.fromEntries(Object.entries(body).map(([key, value]) => [key, nameNeutrals(value)]));
}
