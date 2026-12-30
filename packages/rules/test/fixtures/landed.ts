import { stepSiege, type SiegeState } from '../../src/siege2d/index.js';

/** Steps a siege until a round of its guns lands, on a hull or a barrier (a blow flies first: siege2d-rounds). */
export function untilHit(s: SiegeState, seconds = 3): void {
  for (let i = 0; i < seconds * 30 && !s.finished; i++) {
    stepSiege(s);
    if (s.events.some((e) => e.kind === 'BLOCK' || (e.kind === 'HIT' && e.to.kind === 'UNIT'))) return;
  }
  throw new Error('no round landed');
}
