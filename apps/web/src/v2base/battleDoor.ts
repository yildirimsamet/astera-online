import { BATTLE_ENGINE, challengeFleet, type BattleCommand, type PlanCommand } from '@astera/rules/siege2d';
import { capsulesCount } from '@astera/rules/base2d';
import { ApiError, type Api } from '../api/client.js';
import { keys } from '../api/keys.js';
import type { ChallengeView, MockBattleView, MockScoutView, MockView, RaidSkins, RaidView, ResumeView } from '../api/v2Schemas.js';
import { markAutoRaid } from './autoRaid.js';
import type { MockFight } from './baseGame.js';
import { beginBattle, scoutSession, type LiveRaid } from './liveRaid.js';
import { RAID_READS } from './raidModel.js';
import { replaySession } from './replay.js';

/**
 * WHAT THE BATTLE'S SCREEN TALKS TO (C3). One screen, three ways in: a raid, an attack on the week's challenge base and a
 * friendly battle over a clan mate's. The door knows the server's calls; the screen knows only the battle.
 */
export interface BattleDoor {
  /** The raid whose stakes the screen shows; null: nothing is won or lost here. */
  raid: RaidView | null;
  /** Whose base it is. */
  target: string;
  /** The ships' looks, when they are known before the base is. */
  skins?: RaidSkins | undefined;
  /** The scout runs on a clock and the battle starts by itself at its end. */
  timed: boolean;
  /** What the end of the battle changes. */
  reads: readonly (readonly string[])[];
  /** Which of the week's attacks "Attack" spends; null: none. */
  spends: () => { nth: number; max: number } | null;
  /** An attack that counts for the week's list, once the battle is known. */
  ranked: () => boolean;
  open: () => Promise<Opened>;
  /** "Attack": the session to go on with, the one lined up or a battle found already running. */
  commit: (s: LiveRaid, plan: PlanCommand) => Promise<LiveRaid>;
  /** The scout's time is up: the battle the fleet has begun on its own (owner 2026-12-26). Absent: nothing is fought then. */
  rejoin?: () => Promise<Running>;
  checkpoint: (commands: BattleCommand[]) => Promise<unknown>;
  finish: (end: { commands: BattleCommand[]; endTick?: number }) => Promise<RaidView['result']>;
  /** The result the server has already settled. */
  settled: () => Promise<RaidView['result']>;
  /** Out of the scout, nothing fought. */
  leave: () => Promise<unknown>;
}
/** A battle already on; `alone`: the fleet began it, not its commander. */
export interface Running { at: 'LIVE'; live: LiveRaid; skins?: RaidSkins | undefined; alone?: boolean }
/** The base to line up over (`ranMs`, how long its scout has run), a battle already on, or no base any more. */
export type Opened =
  | { at: 'LINE_UP'; live: LiveRaid; ranMs: number; skins?: RaidSkins | undefined }
  | Running
  | { at: 'GONE'; why: 'shielded' | 'resting' | 'expired' };

const over = () => new ApiError('NOT_ACTIVE', 'This battle is over', 409);
/** The line dropped or nobody answered for the server: what was sent may have been taken all the same. */
const lineLost = (error: unknown): boolean => !(error instanceof ApiError) || error.code === 'UNREACHABLE' || error.status >= 500;
/** How often, and how long apart, the battle after a scout is asked for: the server's clock may be a moment behind the phone's. */
const REJOIN = { tries: 8, everyMs: 1_000 };

export function raidDoor(api: Api, raid: RaidView): BattleDoor {
  const asked = { raidId: raid.id, fleet: raid.fleet ?? [], ...(raid.capsules ? { capsules: raid.capsules } : {}) };
  const running = (back: Extract<ResumeView, { status: 'ACTIVE' }>): Running => {
    const { layout, garrisons, formation, silenced, fieldOnly, boosts, loot, hold, attackerCommander, defenderCommander } = back.base;
    if (back.auto) markAutoRaid(raid.id);
    return {
      at: 'LIVE', skins: back.skins, alone: back.auto === true,
      live: replaySession({ ...asked, seed: back.seed, layout, garrisons, formation, commands: back.commands, silenced, ...(fieldOnly ? { fieldOnly } : {}), ...(boosts ? { boosts } : {}), loot, ...(hold ? { hold } : {}), ...(attackerCommander ? { attackerCommander } : {}), ...(defenderCommander ? { defenderCommander } : {}), startedAt: Date.now() - back.battleMs }),
    };
  };
  return {
    raid, target: raid.opponent, skins: raid.skins, timed: true, reads: RAID_READS, spends: () => null, ranked: () => false,
    open: async () => {
      // A raid already scouted or fought: the page dropped or was refreshed, so it comes back to where it stands (A).
      const back = raid.status === 'SCOUTING' || raid.status === 'ACTIVE' ? await api.v2ResumeRaid(raid.id, BATTLE_ENGINE) : null;
      if (back?.status === 'ACTIVE') return running(back);
      const view = back ?? await api.v2ScoutRaid(raid.id, BATTLE_ENGINE);
      if (!view.base) {
        if (back) throw over();
        return { at: 'GONE', why: view.aborted === 'SHIELDED' ? 'shielded' : view.aborted === 'RESTING' ? 'resting' : 'expired' };
      }
      const { layout, loot, hold, silenced, fieldOnly, defence } = view.base;
      return { at: 'LINE_UP', ranMs: back?.scoutMs ?? 0, skins: view.skins, live: scoutSession({ ...asked, layout, offer: loot, ...(hold ? { hold } : {}), silenced, ...(fieldOnly ? { fieldOnly } : {}), ...(raid.commander ? { commander: raid.commander } : {}), ...(defence ? { defence } : {}) }) };
    },
    commit: async (s, plan) => {
      const { seed, base } = await api.v2CommitRaid(raid.id, plan, BATTLE_ENGINE);
      beginBattle(s, { seed, layout: base.layout, garrisons: base.garrisons, formation: base.formation, loot: base.loot, ...(base.hold ? { hold: base.hold } : {}), silenced: base.silenced, ...(base.fieldOnly ? { fieldOnly: true } : {}), ...(base.boosts ? { boosts: base.boosts } : {}), ...(base.attackerCommander ? { attackerCommander: base.attackerCommander } : {}), ...(base.defenderCommander ? { defenderCommander: base.defenderCommander } : {}), startedAt: Date.now() });
      return s;
    },
    rejoin: async () => {
      for (let left = REJOIN.tries; ; left--) {
        try {
          const back = await api.v2ResumeRaid(raid.id, BATTLE_ENGINE);
          if (back.status === 'ACTIVE') return running(back);
          if (left <= 1) throw over();
        } catch (error) {
          if (left <= 1 || !lineLost(error)) throw error;
        }
        await new Promise((done) => { window.setTimeout(done, REJOIN.everyMs); });
      }
    },
    checkpoint: (commands) => api.v2CheckpointRaid(raid.id, commands),
    finish: async (end) => (await api.v2FinishRaid(raid.id, end)).result,
    // A settled raid is read from the log: the open-raid list no longer holds it.
    settled: async () => (await api.v2RaidLog()).find((r) => r.id === raid.id)?.result ?? null,
    leave: () => api.v2AbortRaid(raid.id),
  };
}

/** What the server says to a start it has already taken. */
const TAKEN: readonly string[] = ['BATTLE_OPEN', 'NOT_SCOUTING'];

/**
 * A battle with nothing at stake. `look` reads the challenge anew. An attack is spent where the server takes the start, so
 * a start whose answer was lost is looked up before another is sent: one press never spends two.
 */
export function mockDoor(api: Api, fight: Exclude<MockFight, { kind: 'PRACTICE' | 'LESSON' }>, look: () => Promise<ChallengeView>): BattleDoor {
  /** The battle on the server, once there is one. */
  let table: Pick<MockView, 'id' | 'kind'> | null = null;
  let attacks = fight.kind === 'CHALLENGE' ? fight.view.attacks : null;
  /** A start went out and its answer never came; `owed` until the server has said what became of it. */
  let lost = false, owed = false;
  const id = (): string => {
    if (!table) throw over();
    return table.id;
  };

  const lineUp = (view: MockScoutView, ranMs: number): Opened => {
    table = view;
    const { layout, silenced, defence } = view.base;
    return { at: 'LINE_UP', ranMs, skins: view.skins, live: scoutSession({ raidId: view.id, layout, fleet: view.fleet, ...(view.capsules ? { capsules: view.capsules } : {}), silenced, ...(defence ? { defence } : {}) }) };
  };
  const back = async (battleId: string): Promise<Opened> => {
    const view = await api.v2ResumeMock(battleId, BATTLE_ENGINE);
    if (view.status === 'SCOUTING') return lineUp(view, view.scoutMs);
    table = view;
    const { layout, garrisons, formation, silenced, boosts } = view.base;
    return {
      at: 'LIVE', skins: view.skins,
      live: replaySession({ raidId: view.id, seed: view.seed, layout, garrisons, formation, fleet: view.fleet, ...(view.capsules ? { capsules: view.capsules } : {}), commands: view.commands, silenced, ...(boosts ? { boosts } : {}), startedAt: Date.now() - view.battleMs }),
    };
  };
  const start = (plan: PlanCommand): Promise<MockBattleView> => (fight.kind === 'CHALLENGE'
    ? api.v2StartChallenge({ week: fight.view.week, pick: fight.pick, plan }, BATTLE_ENGINE)
    : api.v2StartMock(id(), plan, BATTLE_ENGINE));
  /** What became of the start whose answer was lost: the battle it opened, or null, it never arrived. */
  const found = async (): Promise<LiveRaid | null> => {
    let open: string | null;
    if (fight.kind === 'CHALLENGE') {
      const now = await look();
      const spent = now.attacks.used > (attacks?.used ?? 0);
      attacks = now.attacks;
      owed = false;
      // The server fought it to its end meanwhile: another is the player's to start, knowing it.
      if (now.open === null && spent) throw over();
      open = now.open;
    } else open = id();
    if (open === null) return null;
    const on = await back(open);
    owed = false;
    return on.at === 'LIVE' ? on.live : null;
  };

  return {
    raid: null, target: fight.kind === 'FRIENDLY' ? fight.name : '', timed: fight.kind !== 'CHALLENGE', reads: [keys.v2Challenge, keys.v2FriendlyLog],
    spends: () => attacks && { nth: attacks.used + 1, max: attacks.max },
    ranked: () => table?.kind === 'CHALLENGE',
    open: async () => {
      if (fight.kind === 'RESUME') return back(fight.id);
      if (fight.kind === 'FRIENDLY') {
        return lineUp(await api.v2OpenFriendly({ playerId: fight.playerId, ...(capsulesCount(fight.capsules) > 0 ? { capsules: fight.capsules } : {}) }, BATTLE_ENGINE), 0);
      }
      return { at: 'LINE_UP', ranMs: 0, live: challengeSession(fight.view.setup, fight.pick) };
    },
    commit: async (s, plan) => {
      if (owed) {
        const on = await found();
        if (on) return on;
      }
      try {
        const view = await start(plan);
        table = view;
        const { layout, garrisons, formation, silenced, boosts } = view.base;
        beginBattle(s, { seed: view.seed, layout, garrisons, formation, silenced, ...(boosts ? { boosts } : {}), startedAt: Date.now() });
        return s;
      } catch (error) {
        if (lineLost(error)) lost = owed = true;
        else if (!lost || !(error instanceof ApiError) || !TAKEN.includes(error.code)) throw error;
        const on = await found();
        if (on) return on;
        throw error;
      }
    },
    checkpoint: (commands) => api.v2CheckpointMock(id(), commands),
    finish: async (end) => (await api.v2FinishMock(id(), end)).result,
    settled: async () => (await api.v2MockReplay(id())).result,
    // A scout nobody fights is dropped by the server's own clock.
    leave: () => Promise.resolve(),
  };
}

/** The week's base with this fleet over it, whole and open: its battle is the same for everyone, in practice too. */
export function challengeSession(setup: ChallengeView['setup'], pick: Extract<MockFight, { kind: 'CHALLENGE' }>['pick']): LiveRaid {
  const made = challengeFleet(setup, pick);
  if (!made.ok) throw new ApiError(made.code, 'That fleet cannot attack', 409);
  return scoutSession({
    raidId: 'challenge', layout: [...setup.layout], fleet: made.fleet, capsules: setup.capsules,
    defence: { fleet: setup.held.flatMap((h) => h.ships), formation: setup.formation },
  });
}
