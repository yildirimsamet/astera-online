import { beforeEach, describe, expect, it, vi } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { challengeFleet, challengeOf } from '@astera/rules/siege2d';
import { ApiError, type Api } from '../src/api/client.js';
import { commandRequest } from '../src/api/v2Commands.js';
import { baseViewSchema, raidListSchema, raidLogSchema, type RaidLogEntry, type RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { describeNow, nowEntries } from '../src/lib/nowLine.js';
import { fightsAlone, knownAutoRaids, markAutoRaid, unseenAlone } from '../src/v2base/autoRaid.js';
import { raidDoor } from '../src/v2base/battleDoor.js';
import { loggedFleet } from '../src/v2base/outcome.js';
import { orbitCall } from '../src/v2base/OrbitCall.js';
import { raidStatus, unfinishedRaid } from '../src/v2base/raidModel.js';

/**
 * THE FLEET ATTACKS ON ITS OWN (owner 2026-12-26, docs/v2-buyume/faz-04-otomatik-saldiri.md), as the phone reads it: a battle
 * nobody leads never opens by itself, may be joined, and its result is told once.
 */
const T0 = Date.UTC(2026, 11, 26, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const raid = (over: Partial<RaidView> = {}): RaidView => ({ id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ACTIVE', planetId: 'p1', opponent: 'Vega',
  arrivesAt: iso(T0), orbitExpiresAt: iso(T0 + 600_000), busy: false, aborted: null, result: null, ...over });
const alone = (over: Partial<RaidView> = {}) => raid({ auto: true, ...over });
const logged = (over: Partial<RaidLogEntry> = {}): RaidLogEntry => ({ ...alone({ status: 'RESOLVED' }), result: { stars: 2, percent: 64 }, resolvedAt: iso(T0 + 700_000), ...over });

beforeEach(() => { localStorage.clear(); });

describe('what the server sends', () => {
  it('the mark is read when it is there, and an older server\'s answer without it still reads', () => {
    expect(raidListSchema.parse([alone()])[0]!.auto).toBe(true);
    expect(raidListSchema.parse([raid()])[0]!.auto).toBeUndefined();
    expect(raidLogSchema.parse([logged()])[0]!.auto).toBe(true);
  });
  it('the switch is read from the base; absent it stays absent', () => {
    const base = JSON.parse(JSON.stringify({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version: 1, serverNow: T0, doc: starterBase(T0) })) as { doc: object };
    expect(baseViewSchema.parse(base).doc.autoAttack).toBeUndefined();
    expect(baseViewSchema.parse({ ...base, doc: { ...base.doc, autoAttack: false } }).doc.autoAttack).toBe(false);
  });
  it('the switch is sent to its own address', () => {
    expect(commandRequest({ kind: 'AUTO_ATTACK', on: false })).toMatchObject({ method: 'POST', path: '/api/v2/army/auto-attack', body: { on: false } });
  });
});

describe('a battle nobody leads', () => {
  it('never opens by itself; one joined here is come back to after a reload', () => {
    expect(unfinishedRaid([alone()], new Set())).toBeNull();
    markAutoRaid('r1');
    expect(unfinishedRaid([alone()], new Set())?.id).toBe('r1');
  });
  it('one led by hand still opens, and so does an older server\'s', () => {
    expect(unfinishedRaid([alone({ id: 'r0' }), raid()], new Set())?.id).toBe('r1');
    expect(unfinishedRaid([raid({ status: 'SCOUTING' })], new Set())?.id).toBe('r1');
  });
  it('may be joined, not attacked or called home', () => {
    expect(raidStatus(alone(), T0)).toMatchObject({ canJoin: true, canAttack: false, canAbort: false });
    expect(raidStatus(raid(), T0).canJoin).toBe(false);
    expect(raidStatus(alone({ role: 'DEFENDER' }), T0).canJoin).toBe(false);
  });
  it('takes the fleet\'s card, before a fleet that still waits; not once it is joined', () => {
    const waiting = raid({ id: 'r2', status: 'ORBIT_READY' });
    expect(orbitCall([waiting, alone()])?.id).toBe('r1');
    markAutoRaid('r1');
    expect(orbitCall([waiting, alone()])?.id).toBe('r2');
    expect(orbitCall([alone()])).toBeNull();
    expect(fightsAlone(raid(), new Set())).toBe(false);
  });
  it('the timer line says whose battle it is', async () => {
    await i18n.changeLanguage('tr');
    const said = (view: RaidView) => describeNow(nowEntries({ now: T0, threads: [], runs: [], builds: [], research: [], events: [], shieldUntil: null, raids: [view] })[0]!).detail;
    expect(said(alone())).toBe('Filon savaşıyor');
    expect(said(raid())).toBe('Savaş sürüyor');
    await i18n.changeLanguage('en');
  });
});

describe('its result, until it is seen', () => {
  it('is news until it was opened or put away on this phone, or the log was read since', () => {
    const [newer, older] = [logged({ id: 'r9', resolvedAt: iso(T0 + 900_000) }), logged()];
    const ids = (seenAt: number | null) => unseenAlone([newer, older], knownAutoRaids(), seenAt).map((e) => e.id);
    expect(ids(null)).toEqual(['r9', 'r1']);
    markAutoRaid('r9');
    expect(ids(null)).toEqual(['r1']);
    expect(ids(T0 + 700_000)).toEqual([]);
  });
  it('not one led by hand, turned home, or fought over the reader\'s own base', () => {
    const rows = [logged({ auto: undefined }), logged({ status: 'TURNED', aborted: 'RESTING' }), logged({ role: 'DEFENDER' })];
    expect(unseenAlone(rows, new Set(), null)).toEqual([]);
  });
  it('a broken or blocked store forgets nothing worse than a card', () => {
    localStorage.setItem('astera.v2.autoRaids', '{"no":1}');
    expect(knownAutoRaids().size).toBe(0);
    for (let i = 0; i < 80; i++) markAutoRaid(`x${String(i)}`);
    expect(knownAutoRaids().size).toBe(60);
    expect(knownAutoRaids().has('x79')).toBe(true);
  });
  it('the ships that went are those that came back and those that fell', () => {
    const ship = (kind: 'SHIELD' | 'SNIPER') => ({ ship: kind, level: 1, hpLost: 0 });
    expect(loggedFleet([ship('SHIELD'), ship('SHIELD'), ship('SNIPER')], { SHIELD: 1, BOMBER: 2 })).toEqual(expect.arrayContaining([
      { ship: 'SHIELD', used: 3, lost: 1 }, { ship: 'SNIPER', used: 1, lost: 0 }, { ship: 'BOMBER', used: 2, lost: 2 },
    ]));
    expect(loggedFleet([], {})).toEqual([]);
  });
});

describe('the look that ran out', () => {
  const setup = challengeOf(1);
  const made = challengeFleet(setup, { [setup.ships[0]!.ship]: 2 });
  const fleet = (made.ok ? made.fleet : []).map(({ modules: _modules, ...ship }) => ship);
  const nothing = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  const scouted = { ...raid({ status: 'SCOUTING', fleet }), scoutMs: 165_000, base: { layout: [...setup.layout], loot: nothing, silenced: false } };
  const places = fleet.map((_, i) => ({ x: 6 + 3 * i, y: 8 }));
  const fought = (over: object = {}) => ({ ...alone({ fleet }), seed: 3, battleMs: 400, commands: [{ tick: 0, side: 'S', places }],
    base: { layout: [...setup.layout], garrisons: setup.held, formation: setup.formation, loot: { perBuilding: {}, total: nothing, cap: nothing }, silenced: false }, ...over });
  const door = (...answers: (() => unknown)[]) => {
    const resume = vi.fn(() => Promise.resolve().then(answers[Math.min(resume.mock.calls.length - 1, answers.length - 1)]));
    return { resume, door: raidDoor({ v2ResumeRaid: resume } as unknown as Api, raid({ status: 'ORBIT_READY', fleet })) };
  };
  const refused = (code: string, status = 409) => () => { throw new ApiError(code, code, status); };
  beforeEach(() => { vi.useFakeTimers(); });

  it('goes on in the battle the fleet began, asking again while the server is still looking or out of reach', async () => {
    const d = door(() => scouted, refused('UNREACHABLE', 0), () => fought());
    const on = d.door.rejoin!();
    await vi.runAllTimersAsync();
    expect(await on).toMatchObject({ at: 'LIVE', alone: true, live: { phase: 'LIVE', side: 'S' } });
    expect(d.resume).toHaveBeenCalledTimes(3);
    expect(knownAutoRaids().has('r1'), 'joined: it opens again after a reload').toBe(true);
    vi.useRealTimers();
  });
  it('a battle of its own hand, whose start\'s answer was lost, is not called the fleet\'s', async () => {
    const d = door(() => fought({ auto: undefined }));
    expect(await d.door.rejoin!()).toMatchObject({ at: 'LIVE', alone: false });
    expect(knownAutoRaids().size).toBe(0);
    vi.useRealTimers();
  });
  it('says so when the raid is over, and gives up on a line that stays dead', async () => {
    await expect(door(refused('NOT_ACTIVE')).door.rejoin!()).rejects.toMatchObject({ code: 'NOT_ACTIVE' });
    const dead = door(refused('UNREACHABLE', 0));
    const on = expect(dead.door.rejoin!()).rejects.toMatchObject({ code: 'UNREACHABLE' });
    await vi.runAllTimersAsync();
    await on;
    expect(dead.resume.mock.calls.length).toBeLessThanOrEqual(10);
    vi.useRealTimers();
  });
});

describe('the words', () => {
  it('are there in every language, and Turkish says neither "akın" nor a bare unit', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      const says = (['title', 'on', 'off', 'willAttack', 'willReturn', 'fighting', 'join', 'began', 'fought', 'result', 'mark'] as const).map((k) => i18n.t(`base2.auto.${k}`, { minutes: 10 }));
      for (const line of says) expect(line, language).not.toMatch(/base2\.|\{\{|akın/i);
      for (const key of ['launchOn', 'launchOff'] as const) {
        const line = i18n.t(`base2.auto.${key}`, { minutes: 10, time: '7 min' });
        expect(line, language).toMatch(/7 min.*10/s);
        expect(line, language).not.toMatch(/base2\.|\{\{|akın/i);
      }
      expect(says[1]).toContain('10');
      expect(says[2]).toContain('10');
      // On one row with the title and the time at 350 px.
      for (const key of ['join', 'result'] as const) expect(i18n.t(`base2.auto.${key}`).length, `${language} ${key}`).toBeLessThanOrEqual(16);
    }
    // The question after a launch once promised a flight home, which is only what an unset switch does.
    for (const [language, home] of [['tr', 'eve döner'], ['en', 'flies home'], ['de', 'heim'], ['fr', 'rentre'], ['es', 'a casa'], ['ja', '帰還']] as const) {
      await i18n.changeLanguage(language);
      expect(i18n.t('base2.ask.fleet.body', { minutes: 10 }), language).not.toContain(home);
      expect(i18n.t('base2.ask.fleet.body', { minutes: 10 }), language).toContain('10');
    }
    await i18n.changeLanguage('de');
    expect(i18n.t('focus.planet.probeShort')).toBe('Sonde');
    await i18n.changeLanguage('en');
  });
});
