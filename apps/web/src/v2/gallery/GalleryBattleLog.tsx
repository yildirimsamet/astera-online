import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { keys } from '../../api/keys.js';
import type { RaidLogEntry } from '../../api/v2Schemas.js';
import { BattleLogSheet } from '../../v2base/BattleLogSheet.js';

/**
 * The battle log for the camera (Faz 5 G8): a defence that cost ships and loot and granted a shield, a defence that
 * cost nothing, and an attack — so the defence report is photographed in its full and its bare shape at 350 px.
 */
const NOW = Date.now();
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const row = (id: string, role: 'ATTACKER' | 'DEFENDER', opponent: string, ago: number, result: RaidLogEntry['result']): RaidLogEntry => ({
  id, missionId: `m-${id}`, role, status: 'RESOLVED', planetId: `p-${id}`, opponent,
  arrivesAt: iso(NOW - ago - 600_000), orbitExpiresAt: iso(NOW - ago - 300_000), busy: false, aborted: null, result, resolvedAt: iso(NOW - ago),
});
const ENTRIES: RaidLogEntry[] = [
  row('d1', 'DEFENDER', 'Sable', 4 * 60_000, {
    stars: 2, percent: 62, trophies: 18, defenderTrophies: -18,
    defence: {
      shieldUntil: iso(NOW + 8 * H - 4 * 60_000), guardUntil: iso(NOW + 9 * H - 4 * 60_000), boostUntil: iso(NOW + 6 * H - 4 * 60_000),
      wrecks: { SNIPER: 3, SHIELD: 1 },
      rebuild: { cost: { ALLOY: 0, CRYSTAL: 2_380, DEUTERIUM: 12 }, seconds: 290 },
      lootLost: { ALLOY: 12_400, CRYSTAL: 8_150, DEUTERIUM: 0 },
      lootCap: { ALLOY: 40_000, CRYSTAL: 40_000, DEUTERIUM: 5_000 },
    },
  }),
  row('d2', 'DEFENDER', 'Kestrel', 3 * H, {
    stars: 0, percent: 18, trophies: -12, defenderTrophies: 12,
    defence: {
      wrecks: {}, rebuild: { cost: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, seconds: 0 },
      lootLost: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, lootCap: { ALLOY: 30_000, CRYSTAL: 30_000, DEUTERIUM: 3_000 },
    },
  }),
  row('a1', 'ATTACKER', 'Vela', 5 * H, { stars: 3, percent: 100, trophies: 24, defenderTrophies: -24 }),
];

export function GalleryBattleLog() {
  const client = useQueryClient();
  useState(() => { client.setQueryData(keys.v2RaidLog, ENTRIES); });
  return <BattleLogSheet now={NOW} onWatch={() => undefined} onClose={() => undefined} />;
}
