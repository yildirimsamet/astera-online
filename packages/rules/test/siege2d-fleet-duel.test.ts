import { describe, expect, it } from 'vitest';
import { runSuite } from './fixtures/fleetDuel.js';

/** G9 open-space duel acceptance suite with a small seed count (fast). */
describe('siege2d open-space fleet duel acceptance (G9)', () => {
  it('satisfies every counter, synergy, and anti-dominance acceptance threshold', () => {
    const summary = runSuite([1, 2]);
    expect(summary.failures).toEqual([]);
    expect(summary.passed).toBe(true);
    for (const row of summary.counterRows) {
      expect(row.aWinRate, row.a).toBeGreaterThanOrEqual(0.7);
    }
    for (const row of summary.synergyDirect) {
      expect(row.aWinRate, `${row.a} vs ${row.b}`).toBeGreaterThanOrEqual(0.6);
    }
    // Warden+Sniper degrades enemy survivors more than Shield+Sniper and pure Sniper against Swarm.
    expect(summary.synergyVsSwarm[0]!.avgSurvB).toBeLessThan(summary.synergyVsSwarm[1]!.avgSurvB);
    expect(summary.synergyVsSwarm[1]!.avgSurvB).toBeLessThan(summary.synergyVsSwarm[2]!.avgSurvB);
    expect(summary.lancerScreenVsShieldBomber.aWinRate).toBeGreaterThanOrEqual(0.7);
    for (const row of summary.singleDominationCheck) {
      expect(row.minWinRate, row.ship).toBeLessThan(0.7);
    }
    expect(summary.oldMixWorst.minWinRate).toBeLessThan(0.7);
  });
});
