/**
 * G9 — Open-space fleet-vs-fleet duel simulator (`npx tsx tools/fleet-duel-v2.ts`).
 * Runs deterministic 42×42 open-space battles (no buildings, no walls) across 8 seeds × mirrored sides
 * at level 3 and equal housing, checks all G9 counter & synergy acceptance criteria, and writes
 * `reports/fleet-duel-v2-2026-12-04.md`.
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  DUEL_LEVEL,
  DUEL_SEEDS,
  runSuite,
  type AcceptanceSummary,
  type MatchResult,
} from '../packages/rules/test/fixtures/fleetDuel.js';

export * from '../packages/rules/test/fixtures/fleetDuel.js';

const pct = (v: number): string => `${(v * 100).toFixed(1)}%`;
const f1 = (v: number): string => v.toFixed(1);

function renderTable(rows: readonly MatchResult[]): string {
  const lines = [
    '| Fleet A | Fleet B | Housing (A/B) | A Win % | A-B-D | Avg Surv A | Avg Surv B |',
    '| --- | --- | --- | ---: | --- | ---: | ---: |',
  ];
  for (const r of rows) {
    lines.push(`| ${r.a} | ${r.b} | ${String(r.aHousing)}/${String(r.bHousing)} | ${pct(r.aWinRate)} | ${String(r.aWins)}-${String(r.bWins)}-${String(r.draws)} | ${f1(r.avgSurvA)} | ${f1(r.avgSurvB)} |`);
  }
  return lines.join('\n');
}

function renderReport(summary: AcceptanceSummary): string {
  const lines: string[] = [
    '# Fleet Duel v2 — Open-Space Balance Report (2026-12-04)',
    '',
    `Open 42×42 space (\`openSpace: true\`, no buildings/walls), equal ~100 housing, level ${String(DUEL_LEVEL)}, ${String(DUEL_SEEDS.length)} seeds × mirrored sides (${String(DUEL_SEEDS.length * 2)} fights/matchup).`,
    '',
    `## Acceptance Verdict: ${summary.passed ? 'PASS' : 'FAIL'}`,
    ...(summary.failures.length === 0
      ? ['- All counter claims ≥ 70%, Guardian combos beat Shield combos ≥ 60%, no single ship or old 35/25/20/rest mix dominates all others.']
      : summary.failures.map((f) => `- FAIL: ${f}`)),
    '',
    '## 1. Counter Claims (target ≥ 70%)',
    renderTable(summary.counterRows),
    '',
    '## 2. New Ships vs Old Ships (equal housing)',
    renderTable(summary.newVsOldRows),
    '',
    '## 3. Synergy — Guardian vs Shield vs Pure Sniper',
    '### Direct Combo Duels (target ≥ 60%)',
    renderTable(summary.synergyDirect),
    '',
    '### Against 100 SWARM',
    renderTable(summary.synergyVsSwarm),
    '',
    '### Against 100 HUNTER',
    renderTable(summary.synergyVsHunter),
    '',
    '## 4. Screen & Pierce — (LANCER + SWARM) vs (SHIELD + BOMBER)',
    renderTable([summary.lancerScreenVsShieldBomber]),
    '',
    '## 5. Six Typical Mixed Fleets — Round-Robin (A Win %)',
    `| Fleet | ${summary.roundRobinFleets.map((f) => f.name).join(' | ')} | Avg Win % |`,
    `| --- | ${summary.roundRobinFleets.map(() => '---:').join(' | ')} | ---: |`,
    ...summary.roundRobinFleets.map((f, i) => {
      const cells = summary.roundRobinMatrix[i]!.map((r, j) => (i === j ? '—' : pct(r.aWinRate)));
      const avg = summary.roundRobinMatrix[i]!.filter((_, j) => i !== j).reduce((acc, r) => acc + r.aWinRate, 0) / (summary.roundRobinFleets.length - 1);
      return `| ${f.name} | ${cells.join(' | ')} | ${pct(avg)} |`;
    }),
    '',
    '## 6. Anti-Dominance Check (worst matchup per pure ship)',
    '| Ship | Worst Matchup | Win % vs Worst |',
    '| --- | --- | ---: |',
    ...summary.singleDominationCheck.map((c) => `| ${c.ship} | ${c.worstOpponent} | ${pct(c.minWinRate)} |`),
    `| Old 35/25/20/rest | ${summary.oldMixWorst.worstOpponent} | ${pct(summary.oldMixWorst.minWinRate)} |`,
    '',
  ];
  return lines.join('\n');
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const summary = runSuite(DUEL_SEEDS);
  const md = renderReport(summary);
  const outPath = 'reports/fleet-duel-v2-2026-12-04.md';
  writeFileSync(outPath, md, 'utf8');
  console.log(md);
  console.log(`Wrote ${outPath}`);
  process.exit(summary.passed ? 0 : 1);
}
