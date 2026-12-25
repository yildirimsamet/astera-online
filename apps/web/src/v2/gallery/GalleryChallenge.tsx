import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import { challengeSetup } from '@astera/rules/siege2d';
import { Api } from '../../api/client.js';
import { ApiProvider } from '../../api/context.js';
import type { ChallengeLine, ChallengeView, FriendlyLogEntry, RaidLogEntry } from '../../api/v2Schemas.js';
import { BaseGameContext, type BaseGame, type ChallengePage, type MockFight } from '../../v2base/baseGame.js';
import { BattleLogSheet } from '../../v2base/BattleLogSheet.js';
import { writePick } from '../../v2base/challengeModel.js';
import { ChallengeSheet } from '../../v2base/ChallengeSheet.js';
import { FriendlySheet } from '../../v2base/FriendlySheet.js';
import { MockBattle } from '../../v2base/MockBattle.js';

/**
 * THE WEEKLY CHALLENGE AND THE FRIENDLY BATTLE IN THE GALLERY (C3): `?view=challenge&state=attack|fresh|spent|reward|
 * ranking|podium|first-ranking|last-week|empty-ranking|practice` and `?view=friendly&state=sheet|no-ships|log`. Fixed data, no server.
 */
const noop = (): void => undefined;
const NOW = Date.now(), HOUR = 3_600_000;
const iso = (at: number): string => new Date(at).toISOString();
const WEEK = 2;
const setup = challengeSetup('GUN_LINE');

const NAMES = ['NovaKaptan', 'Samet_The_Long_Commander_Name', 'KızılŞafak', 'BozkurtFilosu_1923', 'Vega_7', 'Königin der Sternenflotte', 'Orion', '星の守護者アステラ', 'CapitánMedianoche', 'KayaReis'];
/** The looks some of them wear. */
const SKINS: Readonly<Record<number, string>> = { 1: 'planet-lava', 3: 'planet-ice', 6: 'planet-germany' };
const line = (rank: number, watch: boolean): ChallengeLine => ({
  rank, playerId: `p${String(rank)}`, name: NAMES[(rank - 1) % NAMES.length] ?? 'Vela',
  stars: rank < 12 ? 3 : rank < 34 ? 2 : 1, percent: rank < 12 ? 100 : 100 - rank, ticks: 2_100 + rank * 53, skinId: SKINS[rank] ?? null, ...(watch ? { battleId: `b${String(rank)}` } : {}),
});
const lines = (watch: boolean): ChallengeLine[] => Array.from({ length: 50 }, (_, i) => line(i + 1, watch));

const VIEW: ChallengeView = {
  week: WEEK, startsAt: iso(NOW - 68 * HOUR), endsAt: iso(NOW + 100 * HOUR), setup, attacks: { used: 1, max: 3 }, open: null,
  mine: { rank: 7, stars: 2, percent: 64, ticks: 3_900 }, top: lines(false),
  champions: [{ rank: 1, playerId: 'p2', name: 'Samet_The_Long_Commander_Name' }, { rank: 2, playerId: 'p5', name: 'Vega_7' }, { rank: 3, playerId: 'p8', name: '星の守護者アステラ' }], rewards: [],
};
const STATES: Record<string, { view?: Partial<ChallengeView>; page?: ChallengePage }> = {
  attack: {},
  fresh: { view: { attacks: { used: 0, max: 3 }, mine: null } },
  spent: { view: { attacks: { used: 3, max: 3 } } },
  reward: { view: { rewards: [{ week: WEEK - 1, rank: 2, stars: 3, gems: 40 }] } },
  ranking: { view: { mine: { rank: 73, stars: 1, percent: 52, ticks: 5_310, skinId: null, planetId: 'mine' } }, page: 'THIS' },
  'last-week': { page: 'LAST' },
  podium: { view: { mine: { rank: 2, stars: 3, percent: 100, ticks: 2_206, skinId: null, planetId: 'mine' } }, page: 'THIS' },
  'first-ranking': { view: { mine: null, top: lines(false).slice(0, 1), attacks: { used: 0, max: 3 } }, page: 'THIS' },
  'empty-ranking': { view: { mine: null, top: [], attacks: { used: 0, max: 3 } }, page: 'THIS' },
  practice: {},
};

const game: BaseGame = {
  raids: [], attack: noop, abort: noop, aborting: null, watch: noop, openBase: noop, toGalaxy: noop, onBase: true, openStore: noop, openShop: noop,
  handsOn: false, ordersFor: null, openOrders: noop, closeOrders: noop,
};
/** Every read the two surfaces make, answered here; any other call waits for good. */
function Server({ answers, children }: { answers: Partial<Api>; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  const [api] = useState(() => Object.assign(new Api({ fetch: () => new Promise<Response>(noop) }), answers));
  return <QueryClientProvider client={client}><ApiProvider api={api}><BaseGameContext.Provider value={game}>{children}</BaseGameContext.Provider></ApiProvider></QueryClientProvider>;
}

export function GalleryChallenge({ state }: { state: string }) {
  const { view: over = {}, page: start = 'ATTACK' } = STATES[state] ?? {};
  const [view] = useState((): ChallengeView => {
    const [first, second, third] = setup.ships;
    writePick(WEEK, state === 'fresh' || !first || !second || !third ? {} : { [first.ship]: 4, [second.ship]: 3, [third.ship]: 2 });
    return { ...VIEW, ...over };
  });
  const [page, setPage] = useState(start);
  const [fight, setFight] = useState<MockFight | null>(() => (state === 'practice' ? { kind: 'PRACTICE', view, pick: { [setup.ships[0]?.ship ?? 'SHIELD']: 6, [setup.ships[2]?.ship ?? 'SNIPER']: 6 } } : null));
  return (
    <Server answers={{
      v2Challenge: () => Promise.resolve(view), v2ChallengeTop: (week) => Promise.resolve({ week, top: lines(true), mine: { rank: 64, stars: 1, percent: 51, ticks: 4_700, skinId: null, planetId: 'mine' } }), v2ClaimChallenge: () => Promise.resolve({ applied: true, gems: 40 }),
    }}>
      {fight ? <MockBattle fight={fight} onRefused={noop} onDone={() => { setFight(null); }} />
        : <ChallengeSheet now={NOW} page={page} onPage={setPage} onFight={(chosen) => { if (chosen.kind === 'PRACTICE') setFight(chosen); }} onWatch={noop} onClose={noop} />}
    </Server>
  );
}

const fleet: BaseDoc['army'] = (['SWARM', 'SWARM', 'SWARM', 'SHIELD', 'SHIELD', 'SNIPER', 'SNIPER', 'SNIPER', 'SNIPER', 'REPAIR', 'BOMBER', 'BOMBER', 'HUNTER', 'LANCER'] as const).map((ship, i) => ({ ship, level: 1 + (i % 3), hpLost: 0 }));
const friendly = (id: string, role: 'ATTACKER' | 'DEFENDER', opponent: string, ago: number, stars: number, percent: number): FriendlyLogEntry =>
  ({ id, role, opponent, playerId: `p-${id}`, stars, percent, ticks: 3_600, at: iso(NOW - ago) });
const raid = (id: string, role: 'ATTACKER' | 'DEFENDER', opponent: string, ago: number, result: RaidLogEntry['result']): RaidLogEntry => ({
  id, missionId: `m-${id}`, role, status: 'RESOLVED', planetId: `p-${id}`, opponent, arrivesAt: iso(NOW - ago), orbitExpiresAt: iso(NOW - ago), busy: false, aborted: null, result, resolvedAt: iso(NOW - ago),
});

export function GalleryFriendly({ state }: { state: string }) {
  const [doc] = useState((): BaseDoc => ({ ...starterBase(NOW), army: state === 'no-ships' ? [] : fleet, capsules: { RAGE: 2, MEND: 1 } }));
  return (
    <Server answers={{
      v2Base: () => Promise.resolve({ km: 4, planetId: 'home', version: 1, serverNow: NOW, trophies: 420, shieldUntil: null, guardUntil: null, empUntil: null, doc }),
      v2FriendlyLog: () => Promise.resolve([friendly('f1', 'ATTACKER', 'Samet_The_Long_Commander_Name', 12 * 60_000, 2, 71), friendly('f2', 'DEFENDER', 'Vega_7', 6 * HOUR, 1, 48)]),
      v2RaidLog: () => Promise.resolve([
        raid('r1', 'ATTACKER', 'Orion', 2 * HOUR, { stars: 3, percent: 100, trophies: 24, defenderTrophies: -24, loot: { ALLOY: 12_400, CRYSTAL: 8_150, DEUTERIUM: 0 } }),
        raid('r2', 'DEFENDER', 'Sable', 9 * HOUR, { stars: 0, percent: 18, trophies: -12, defenderTrophies: 12 }),
      ]),
    }}>
      {state === 'log' ? <BattleLogSheet now={NOW} onWatch={noop} onWatchMock={noop} onClose={noop} />
        : <FriendlySheet mate={{ playerId: 'mira', name: 'Samet_The_Long_Commander_Name' }} onClose={noop} />}
    </Server>
  );
}
