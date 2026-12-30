import { describe, expect, it, vi } from 'vitest';
import { CLAN } from '@astera/rules';
import { BATTLE_ENGINE, challengeOf, type PlanCommand } from '@astera/rules/siege2d';
import { Api, ApiError } from '../src/api/client.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { describeError, timedRefusal } from '../src/i18n/errors.js';
import { refusalKey } from '../src/v2base/names.js';

/** C3 item 1: every C2 route has its call and its shape, and every C2 refusal its words. */
const setup = challengeOf(1);
const skins = { ATTACK: {}, DEFENSE: {} };
const mock = { id: 'm1', kind: 'CHALLENGE', role: 'ATTACKER', status: 'ACTIVE', week: 1, result: null, fleet: [{ ship: 'SWARM', level: 3, hpLost: 0 }], skins };
const base = { layout: setup.layout, garrisons: setup.held, formation: setup.formation, loot: { perBuilding: {}, total: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } }, silenced: false };
const battle = { ...mock, seed: 7, base };
const scout = { ...mock, kind: 'FRIENDLY', status: 'SCOUTING', opponent: 'Mira', base: { layout: setup.layout, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, silenced: false, defence: { fleet: [], formation: 'STANDARD' } } };
const done = { ...mock, status: 'DONE', result: { survivors: [], commandCenterDestroyed: true, stars: 2, percent: 71, ticks: 3000 } };
const plan: PlanCommand = { tick: 0, side: 'S', places: [{ x: 4, y: 5 }] };
const view = {
  week: 1, startsAt: '2026-12-21T06:00:00.000Z', endsAt: '2026-12-28T06:00:00.000Z', setup, attacks: { used: 1, max: 3 }, open: null,
  mine: { stars: 2, percent: 71, ticks: 3000, rank: 4 }, top: [{ rank: 1, playerId: 'p1', name: 'Mira', stars: 3, percent: 100, ticks: 2400 }],
  champions: [{ rank: 1, playerId: 'p1', name: 'Mira' }], rewards: [{ week: 0, rank: 2, stars: 3, gems: 40 }],
};

function calling(body: unknown) {
  const fetch = vi.fn((..._: Parameters<typeof globalThis.fetch>) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })));
  const asked = () => {
    const [url, init] = fetch.mock.calls[0]!;
    const sent: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    return { path: typeof url === 'string' ? url : null, method: init?.method ?? 'GET', body: sent, engine: new Headers(init?.headers).get('x-astera-engine') };
  };
  return { api: new Api({ fetch }), asked };
}

describe('the calls of the weekly challenge and the friendly battle', () => {
  it('reads the challenge, whole base and all', async () => {
    const { api, asked } = calling(view);
    const got = await api.v2Challenge();
    expect(asked()).toMatchObject({ path: '/api/v2/challenge', method: 'GET' });
    expect(got.setup).toEqual(setup);
    expect(got.rewards[0]?.gems).toBe(40);
  });
  it('reads the list of a week that is over', async () => {
    const { api, asked } = calling({ week: 3, top: view.top, mine: view.mine });
    const got = await api.v2ChallengeTop(3);
    expect(got.top[0]?.name).toBe('Mira');
    expect(got.mine?.rank).toBe(4);
    expect(asked().path).toBe('/api/v2/challenge/3/top');
  });
  it('starts an attack with counts and a plan, in the engine this page fights with', async () => {
    const { api, asked } = calling(battle);
    expect((await api.v2StartChallenge({ week: 1, pick: { SWARM: 2 }, plan }, 'e1')).seed).toBe(7);
    expect(asked()).toEqual({ path: '/api/v2/challenge/start', method: 'POST', body: { week: 1, pick: { SWARM: 2 }, plan }, engine: 'e1' });
  });
  it('claims a week', async () => {
    const { api, asked } = calling({ applied: true, gems: 40 });
    expect(await api.v2ClaimChallenge(3)).toEqual({ applied: true, gems: 40 });
    expect(asked()).toMatchObject({ path: '/api/v2/challenge/rewards', method: 'POST', body: { week: 3 } });
    expect(await calling({ applied: false }).api.v2ClaimChallenge(3)).toEqual({ applied: false });
  });
  it('opens, starts, reports, ends, comes back to and watches a mock battle', async () => {
    const opened = calling(scout);
    expect((await opened.api.v2OpenFriendly({ playerId: 'p1', capsules: { RAGE: 1 } }, 'e1')).opponent).toBe('Mira');
    expect(opened.asked()).toEqual({ path: '/api/v2/friendly', method: 'POST', body: { playerId: 'p1', capsules: { RAGE: 1 } }, engine: 'e1' });
    const started = calling(battle);
    await started.api.v2StartMock('m1', plan, 'e1');
    expect(started.asked()).toEqual({ path: '/api/v2/mock/m1/start', method: 'POST', body: { plan }, engine: 'e1' });
    const told = calling(mock);
    await told.api.v2CheckpointMock('m1', []);
    expect(told.asked()).toMatchObject({ path: '/api/v2/mock/m1/checkpoint', body: { commands: [] } });
    const ended = calling(done);
    expect((await ended.api.v2FinishMock('m1', { commands: [], endTick: 90 })).result?.percent).toBe(71);
    expect(ended.asked()).toMatchObject({ path: '/api/v2/mock/m1/finish', body: { commands: [], endTick: 90 } });
    const back = calling({ ...battle, battleMs: 4000, commands: [plan] });
    expect(await back.api.v2ResumeMock('m1', 'e1')).toMatchObject({ status: 'ACTIVE', battleMs: 4000 });
    expect(back.asked()).toMatchObject({ path: '/api/v2/mock/m1/resume', method: 'POST', engine: 'e1' });
    expect(await calling({ ...scout, scoutMs: 900 }).api.v2ResumeMock('m1', 'e1')).toMatchObject({ status: 'SCOUTING', scoutMs: 900 });
    const seen = calling({ engineVersion: 'e1', replayable: true, status: 'DONE', result: done.result, seed: 7, layout: setup.layout, garrisons: setup.held, formation: setup.formation, fleet: mock.fleet, commands: [plan], skins });
    expect((await seen.api.v2MockReplay('m1')).result?.stars).toBe(2);
    expect(seen.asked(), 'a replay names the engine this page fights it with').toMatchObject({ path: '/api/v2/mock/m1/replay', method: 'GET', engine: BATTLE_ENGINE });
    const raid = calling({ engineVersion: 'e1', replayable: false, status: 'RESOLVED', result: null });
    await raid.api.v2Replay('r1');
    expect(raid.asked()).toMatchObject({ path: '/api/v2/raids/r1/replay', method: 'GET', engine: BATTLE_ENGINE });
  });
  it('reads the friendly battles of both sides', async () => {
    const { api, asked } = calling([{ id: 'f1', role: 'DEFENDER', opponent: 'Mira', playerId: 'p1', stars: 1, percent: 52, ticks: 4000, at: '2026-12-24T09:00:00.000Z' }]);
    expect((await api.v2FriendlyLog())[0]?.role).toBe('DEFENDER');
    expect(asked().path).toBe('/api/v2/friendly/log');
  });
});

describe('what the server refuses', () => {
  const CODES = ['NO_ATTACKS', 'WEEK_OVER', 'TUTORIAL', 'NOT_FINAL', 'NO_REWARD', 'BATTLE_OPEN', 'NOT_CLANMATE', 'NO_SHIPS'];
  it('has its own words in every language', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      for (const code of CODES) {
        expect(refusalKey(code), code).toBe(code);
        const said = describeError(new ApiError(code, '', 409));
        expect(said, `${language} ${code}`).not.toBe(i18n.t('errors.unknown'));
        expect(said).not.toContain('base2.');
      }
    }
    await i18n.changeLanguage('en');
  });
  it('the clan says how long former mates may not raid each other, in the rule’s own hours', () => {
    const hours = String(CLAN.ceasefireMinutes / 60);
    expect(hours).toBe('12');
    for (const language of LANGUAGES) {
      const say = i18n.getFixedT(language);
      expect(say('clan.danger.memberBody'), language).toContain(hours);
      expect(say('clan.danger.memberBody'), language).not.toContain('24');
      // The other clock in the same sentence, a day without a clan, stays.
      expect(say('clan.members.removeConfirmBody'), language).toMatch(new RegExp(`${hours}.*24`));
    }
  });
  it('says when a friendly battle, a raid after one, or a raid on a former clan mate opens again', async () => {
    const until = '2026-12-24T18:30:00.000Z';
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      const at = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'medium' }).format(Date.parse(until));
      for (const code of ['FRIENDLY_LIMIT', 'TARGET_FRIENDLY', 'CLAN_CEASEFIRE']) {
        expect(describeError(new ApiError(code, '', 409, { until }))).toContain(at);
        expect(timedRefusal(code, { until })).toContain(at);
      }
    }
    await i18n.changeLanguage('en');
    expect(timedRefusal('TARGET_FRIENDLY', {})).toBeNull();
    expect(timedRefusal('NO_ATTACKS', { until })).toBeNull();
  });
});
