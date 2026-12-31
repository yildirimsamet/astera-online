import { describe, expect, it, vi } from 'vitest';
import { BATTLE_ENGINE, challengeFleet, challengeOf, type ChallengePick, type PlanCommand } from '@astera/rules/siege2d';
import { ApiError, type Api } from '../src/api/client.js';
import type { ChallengeView, MockBattleView, MockResumeView, MockScoutView, MockView, RaidView } from '../src/api/v2Schemas.js';
import { mockDoor, raidDoor, type BattleDoor } from '../src/v2base/battleDoor.js';
import { chooseFormation, confirmSide, type LiveRaid } from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

/**
 * ONE BATTLE SCREEN, THREE DOORS (C3 item 2). The door is what the screen talks to: the raid's makes the calls it always
 * made; the challenge's asks nothing before "Attack" and never spends a second attack for one press; the friendly
 * battle's scouts a clan mate's base.
 */
const setup = challengeOf(1);
const offered = setup.ships[0]!.ship;
const pick: ChallengePick = { [offered]: 2 };
const made = challengeFleet(setup, pick);
const fleet = (made.ok ? made.fleet : []).map(({ modules, ...ship }) => ({ ...ship, ...(modules ? { modules: [...modules] } : {}) }));
const nothing = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const base = { layout: [...setup.layout], garrisons: setup.held.map((h) => ({ buildingId: h.buildingId, ships: h.ships.map(({ ship, level, hpLost }) => ({ ship, level, hpLost })) })), formation: setup.formation, loot: { perBuilding: {}, total: nothing, cap: nothing }, silenced: false };
const seen = { layout: [...setup.layout], loot: nothing, silenced: false, defence: { fleet, formation: 'STANDARD' as const } };
const skins = { ATTACK: {}, DEFENSE: {} };
const places = fleet.map((_, i) => ({ x: 6 + 3 * i, y: 8 }));
const plan: PlanCommand = { tick: 0, side: 'S', places };
const mock: MockView = { id: 'm1', kind: 'CHALLENGE', status: 'ACTIVE', week: 1, result: null, fleet, skins };
const battle: MockBattleView = { ...mock, seed: setup.seed, base };
const running: MockResumeView = { ...battle, status: 'ACTIVE', battleMs: 5000, commands: [{ tick: 0, side: 'S', places }] };
const scouted: MockScoutView = { ...mock, id: 'f1', kind: 'FRIENDLY', status: 'SCOUTING', opponent: 'Mira', base: seen };
const view = (over: Partial<ChallengeView> = {}): ChallengeView => ({
  week: 1, startsAt: '2026-12-21T06:00:00.000Z', endsAt: '2026-12-28T06:00:00.000Z', setup, attacks: { used: 1, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [], ...over,
});
const lost = () => new TypeError('fetch failed');

/** Every call a door can make, each recorded; a call the test did not expect fails it. */
function server(answers: Partial<Record<keyof Api, (...args: never[]) => unknown>>) {
  const calls: [string, ...unknown[]][] = [];
  const api = new Proxy({}, {
    get: (_, name: string) => (...args: unknown[]) => {
      calls.push([name, ...args]);
      const answer = answers[name as keyof Api];
      if (!answer) return Promise.reject(new Error(`unexpected ${name}`));
      return Promise.resolve().then(() => Reflect.apply(answer, null, args) as unknown);
    },
  });
  return { api: api as Api, calls, names: () => calls.map(([name]) => name) };
}
const inOrder = (...answers: (() => unknown)[]) => { let n = 0; return () => (answers[Math.min(n++, answers.length - 1)]!)(); };
const refused = (code: string, params?: Record<string, string>) => () => { throw new ApiError(code, code, 409, params); };
const drop = () => { throw lost(); };

/** The line-up done, ready for "Attack". */
async function lineUp(door: BattleDoor): Promise<LiveRaid> {
  const opened = await door.open();
  if (opened.at !== 'LINE_UP') throw new Error(`not at the line-up: ${opened.at}`);
  confirmSide(opened.live);
  chooseFormation(opened.live, 'STANDARD');
  return opened.live;
}
const press = (door: BattleDoor, live: LiveRaid) => {
  const at = commitWhole(live);
  if (!at) throw new Error('no plan');
  return door.commit(live, at);
};

describe('the raid door', () => {
  const raid: RaidView = { id: 'r1', missionId: 'x', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null, result: null, fleet };
  it('scouts, commits, reports, ends, reads the log and turns home with the calls it always made', async () => {
    const s = server({
      v2ScoutRaid: () => ({ ...raid, status: 'SCOUTING', base: seen }), v2CommitRaid: () => ({ ...raid, status: 'ACTIVE', seed: 3, base }),
      v2CheckpointRaid: () => raid, v2FinishRaid: () => ({ ...raid, status: 'RESOLVED', result: { stars: 1, percent: 50 } }), v2RaidLog: () => [{ ...raid, resolvedAt: '', result: { stars: 2 } }], v2AbortRaid: () => raid,
    });
    const door = raidDoor(s.api, raid);
    const live = await lineUp(door);
    expect(await press(door, live)).toBe(live);
    expect(live.phase).toBe('LIVE');
    await door.checkpoint([]);
    expect(await door.finish({ commands: [], endTick: 9 })).toEqual({ stars: 1, percent: 50 });
    expect(await door.settled()).toEqual({ stars: 2 });
    await door.leave();
    expect(s.calls).toEqual([
      ['v2ScoutRaid', 'r1', BATTLE_ENGINE], ['v2CommitRaid', 'r1', live.commands[0], BATTLE_ENGINE], ['v2CheckpointRaid', 'r1', []],
      ['v2FinishRaid', 'r1', { commands: [], endTick: 9 }], ['v2RaidLog'], ['v2AbortRaid', 'r1'],
    ]);
    expect(door.raid).toBe(raid);
  });
  it('comes back to a scout and to a battle, and knows a target that closed', async () => {
    const back = server({ v2ResumeRaid: () => ({ ...raid, status: 'SCOUTING', scoutMs: 700, base: seen }) });
    expect(await raidDoor(back.api, { ...raid, status: 'SCOUTING' }).open()).toMatchObject({ at: 'LINE_UP', ranMs: 700 });
    expect(back.calls).toEqual([['v2ResumeRaid', 'r1', BATTLE_ENGINE]]);
    const on = server({ v2ResumeRaid: () => ({ ...raid, status: 'ACTIVE', battleMs: 900, seed: 3, commands: [plan], base }) });
    expect(await raidDoor(on.api, { ...raid, status: 'ACTIVE' }).open()).toMatchObject({ at: 'LIVE' });
    const shut = server({ v2ScoutRaid: () => ({ ...raid, status: 'TURNED', aborted: 'SHIELDED' }) });
    expect(await raidDoor(shut.api, raid).open()).toEqual({ at: 'GONE', why: 'shielded' });
  });
});

describe('the challenge door', () => {
  const open = (s: ReturnType<typeof server>, over: Partial<ChallengeView> = {}) => mockDoor(s.api, { kind: 'CHALLENGE', view: view(over), pick }, () => s.api.v2Challenge());
  it('opens on the whole base at once: no scout, no clock, nothing at stake', async () => {
    const s = server({});
    const door = open(s);
    const opened = await door.open();
    expect(opened).toMatchObject({ at: 'LINE_UP', live: { layout: setup.layout, fleet, offer: null, hold: null, step: 'SIDE' } });
    expect(s.calls).toEqual([]);
    expect(door.timed).toBe(false);
    expect(door.raid).toBeNull();
    expect(door.spends()).toEqual({ nth: 2, max: 3 });
  });
  it('spends the attack at the press, then reports and ends that battle', async () => {
    const s = server({ v2StartChallenge: () => battle, v2CheckpointMock: () => mock, v2FinishMock: () => ({ ...mock, status: 'DONE', result: { survivors: [], commandCenterDestroyed: true, stars: 2, percent: 80, ticks: 900 } }) });
    const door = open(s);
    const live = await lineUp(door);
    expect(await press(door, live)).toBe(live);
    expect(live.loot).toBeNull();
    await door.checkpoint([]);
    expect(await door.finish({ commands: [] })).toMatchObject({ stars: 2, percent: 80 });
    await door.leave();
    expect(s.calls).toEqual([
      ['v2StartChallenge', { week: 1, pick, plan: live.commands[0] }, BATTLE_ENGINE], ['v2CheckpointMock', 'm1', []], ['v2FinishMock', 'm1', { commands: [] }],
    ]);
    expect(door.ranked()).toBe(true);
  });
  it('a refusal is the server\'s word: nothing is asked again', async () => {
    const s = server({ v2StartChallenge: refused('NO_ATTACKS') });
    const door = open(s);
    await expect(press(door, await lineUp(door))).rejects.toMatchObject({ code: 'NO_ATTACKS' });
    expect(s.names()).toEqual(['v2StartChallenge']);
  });
  it('a lost answer: the battle the server holds open is gone on with, one attack spent', async () => {
    const s = server({ v2StartChallenge: drop, v2Challenge: () => view({ open: 'm1', attacks: { used: 2, max: 3 } }), v2ResumeMock: () => running });
    const door = open(s);
    const live = await lineUp(door);
    const on = await press(door, live);
    expect(on).not.toBe(live);
    expect(on.phase).toBe('LIVE');
    expect(s.names()).toEqual(['v2StartChallenge', 'v2Challenge', 'v2ResumeMock']);
    expect(door.ranked()).toBe(true);
  });
  it('a lost start that never arrived leaves the line-up; the next press starts it', async () => {
    const s = server({ v2StartChallenge: inOrder(drop, () => battle), v2Challenge: () => view() });
    const door = open(s);
    const live = await lineUp(door);
    await expect(press(door, live)).rejects.toThrow('fetch failed');
    live.phase = 'SCOUT';
    expect(await press(door, live)).toBe(live);
    expect(s.names()).toEqual(['v2StartChallenge', 'v2Challenge', 'v2StartChallenge']);
  });
  it('while the line stays down the next press looks before it starts anything', async () => {
    const s = server({ v2StartChallenge: inOrder(drop, () => { throw new Error('a second attack'); }), v2Challenge: inOrder(drop, () => view({ open: 'm1', attacks: { used: 2, max: 3 } })), v2ResumeMock: () => running });
    const door = open(s);
    const live = await lineUp(door);
    await expect(press(door, live)).rejects.toThrow('fetch failed');
    live.phase = 'SCOUT';
    expect((await press(door, live)).phase).toBe('LIVE');
    expect(s.names()).toEqual(['v2StartChallenge', 'v2Challenge', 'v2Challenge', 'v2ResumeMock']);
  });
  it('a start that arrived late, after the look, is the battle the server then names', async () => {
    const s = server({ v2StartChallenge: inOrder(drop, refused('BATTLE_OPEN', { id: 'm1' })), v2Challenge: inOrder(() => view(), () => view({ open: 'm1', attacks: { used: 2, max: 3 } })), v2ResumeMock: () => running });
    const door = open(s);
    const live = await lineUp(door);
    await expect(press(door, live)).rejects.toThrow('fetch failed');
    live.phase = 'SCOUT';
    expect((await press(door, live)).phase).toBe('LIVE');
  });
  it('a lost attack the server has fought to its end by itself is not started again unasked', async () => {
    const s = server({ v2StartChallenge: drop, v2Challenge: inOrder(drop, () => view({ attacks: { used: 2, max: 3 } })) });
    const door = open(s);
    const live = await lineUp(door);
    await expect(press(door, live)).rejects.toThrow('fetch failed');
    live.phase = 'SCOUT';
    await expect(press(door, live)).rejects.toMatchObject({ code: 'NOT_ACTIVE' });
    expect(s.names()).toEqual(['v2StartChallenge', 'v2Challenge', 'v2Challenge']);
    expect(door.spends()).toEqual({ nth: 3, max: 3 });
  });
  it('comes back to an open battle of either kind', async () => {
    const s = server({ v2ResumeMock: () => ({ ...running, kind: 'FRIENDLY' }), v2MockReplay: () => ({ result: { stars: 1, percent: 40 } }) });
    const door = mockDoor(s.api, { kind: 'RESUME', id: 'm1' }, () => s.api.v2Challenge());
    expect(await door.open()).toMatchObject({ at: 'LIVE' });
    expect(door.ranked()).toBe(false);
    expect(await door.settled()).toEqual({ stars: 1, percent: 40 });
    expect(s.calls).toEqual([['v2ResumeMock', 'm1', BATTLE_ENGINE], ['v2MockReplay', 'm1']]);
  });
});

describe('the friendly door', () => {
  const host = { kind: 'FRIENDLY', playerId: 'p9', name: 'Mira', capsules: { RAGE: 1 } } as const;
  it('scouts the mate\'s base on the scout\'s clock, starts that battle, and walks away without a word', async () => {
    const s = server({ v2OpenFriendly: () => scouted, v2StartMock: () => ({ ...battle, id: 'f1', kind: 'FRIENDLY' }) });
    const door = mockDoor(s.api, host, () => s.api.v2Challenge());
    expect(door.timed).toBe(true);
    expect(door.target).toBe('Mira');
    const live = await lineUp(door);
    expect(live.offer).toBeNull();
    expect(await press(door, live)).toBe(live);
    await door.leave();
    expect(s.calls).toEqual([['v2OpenFriendly', { playerId: 'p9', capsules: { RAGE: 1 } }, BATTLE_ENGINE], ['v2StartMock', 'f1', live.commands[0], BATTLE_ENGINE]]);
    expect(door.spends()).toBeNull();
    expect(door.ranked()).toBe(false);
  });
  it('a lost start is looked up by its own battle', async () => {
    const s = server({ v2OpenFriendly: () => scouted, v2StartMock: drop, v2ResumeMock: () => ({ ...running, id: 'f1', kind: 'FRIENDLY' }) });
    const door = mockDoor(s.api, host, vi.fn());
    expect((await press(door, await lineUp(door))).phase).toBe('LIVE');
    expect(s.names()).toEqual(['v2OpenFriendly', 'v2StartMock', 'v2ResumeMock']);
  });
});
