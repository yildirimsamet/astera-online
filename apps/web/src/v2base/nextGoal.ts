import { distance, missionFuel, probeCostFor, type Fleet, type Vec3 } from '@astera/rules';
import {
  KM1_GUARDS, QUICK_RAIDS, SHIPS, applyCommand, ccBlockers, commandCenterLevel, idleBuilders, isDailyJob, km1Guard, levelsOf, limitAt, neutralSeed, raidFuelCost, repairQuote, shipCanFight, shipMaxHp, shipPrice,
  type ArmyShip, type BaseDoc, type BaseItemType, type DailyJobId, type StoredResource,
} from '@astera/rules/base2d';
import type { LessonId } from '@astera/rules/siege2d';
import type { AsteroidView, DailyQuests, RewardsView } from '../api/schemas.js';
import type { LessonsView } from '../api/v2Schemas.js';
import { rockReachMinutes } from '../lib/rockReach.js';
import { jobsOf } from './buildersModel.js';
import { wonBefore } from './lessonModel.js';
import { neutralBaseState } from './raidModel.js';

/**
 * THE NEXT GOAL (owner 2026-12-26, v2 growth phase 2). After the tutorial 28 of 41 commanders had no Launch Pad and nobody
 * told them. One pure answer to "what now?": the first goal of the road that is not met and can be done now (DF-03, DF-10).
 * It says facts and the way there; never how hard a target is, or what to do in the fight.
 */
export interface GoalWorld { id: string; position: Vec3; neutralBase?: { km: number; restUntil: Date | null } | undefined }
export interface GoalFacts {
  /** Settled to `now`. */
  doc: BaseDoc;
  now: number;
  rewards: RewardsView;
  rulesetVersion: number;
  /** Where the commander's world is. */
  home: Vec3 | null;
  /** A raid is on its way, over its target or riding home: its rocket is out, and no other raid leaves without it. */
  fleetOut: boolean;
  /** It rides home without a ship: every one was lost, and none is on its way back (owner 2026-12-29). */
  rocketAlone: boolean;
  /** The fleet will not fly for a while after an early quit. */
  upset: boolean;
  /** One-minute flights left to KM 1 abandoned bases. */
  quickRaids: number;
  worlds: readonly GoalWorld[];
  /** Worlds somebody is already attacking: a launch there is refused. */
  underAttack: readonly string[];
  /** The rock to mine (`nearestRock`), or null when none can be caught. */
  rock: string | null;
  /** The Prospector is out, or resting after a short trip. */
  mineOut: boolean;
  /** Worlds the commander has a look at: a probe's report, or what a raid saw. */
  looked: ReadonlySet<string>;
  /** Whether a new building of this type fits anywhere on the base. */
  hasRoom: (type: BaseItemType) => boolean;
  /** Rewards the server refused on this visit: tiers, and the day's jobs. */
  refused: ReadonlySet<string>;
  /** The day's three jobs; null where the server lists none. */
  daily: DailyQuests | null;
  /** The teaching battles; null where there are none to offer. */
  lessons: LessonsView | null;
  /** A probe came home and nobody has read its report. */
  report: boolean;
}
interface JobReward { alloy: number; crystal: number; deuterium: number }
export type GoalTask =
  | { kind: 'REWARD'; id: string; reward: { alloy: number; crystal: number; deuterium: number; gems: number } }
  /** `standing`: how many there are, those going up counted. */
  | { kind: 'BUILD'; type: BaseItemType; standing: number }
  /** `ships`: how many at home can fight. */
  | { kind: 'FLEET'; tab: 'SHIPYARD' | 'REPAIR'; ships: number }
  /** `quick`: it is a one-minute flight, and `left` of those remain. `won`: the raids won before this one. */
  | { kind: 'RAID'; planetId: string; quick: boolean; left: number; won: number }
  | { kind: 'MINE'; asteroidId: string }
  | { kind: 'PROBE'; planetId: string }
  /** The report a probe brought home. */
  | { kind: 'LOOK' }
  | { kind: 'CORE'; id: string; level: number }
  /** One of the day's jobs (owner 2026-12-26). `asteroidId`: the rock for a mining flight; a raid or a probe names no target. */
  | { kind: 'JOB'; id: DailyJobId; goal: number; progress: number; reward: JobReward; asteroidId: string | null }
  /** A finished job's reward. */
  | { kind: 'PURSE'; id: DailyJobId; reward: JobReward }
  /** The next teaching battle to win, and its number in the row. */
  | { kind: 'LESSON'; id: LessonId; nth: number; gems: number }
  | { kind: 'RUNNING'; id: string; type: BaseItemType; toLevel: number };
export type GoalState =
  | { kind: 'READY' }
  | { kind: 'SHORT'; resource: StoredResource; have: number; need: number }
  | { kind: 'DRONES'; endsAt: number }
  | { kind: 'RUNNING'; endsAt: number; totalMs: number };
export type Goal = GoalTask & { state: GoalState };

type Price = Partial<Record<StoredResource, number>>;
interface Step { task: GoalTask; price?: Price; drone?: boolean }

/** From this Command Center on the commander needs no road: the day's jobs take its place. */
export const GOALS_END_KM = 3;
/** Swarms a fleet must be worth: three ships lost the first raid of the player test; five and six won it (2026-12-26). */
const FLEET_MIN = 5;
const REWARDS = ['RAID:1', 'MINE:1', 'PROBE:1', 'CORE:2'] as const;
/** Both stores stand before the first raid: a reward may go over a store's cap, the loot that comes home after it may not. */
const BASICS = ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'SHIPYARD', 'FLEET_HANGAR', 'LAUNCH_PAD', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE'] as const;

/** The buildings with a reason of their own (`base2.goal.why`): every one the road can ask for below `GOALS_END_KM`, and the runway. */
const REASONS = ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'SHIPYARD', 'FLEET_HANGAR', 'REPAIR_YARD',
  'BASTION', 'HARPOON', 'RADAR_STATION', 'MINING_DOCK', 'LAUNCH_PAD', 'COMMAND_PAD'] as const;
export const reasonOf = (type: BaseItemType) => REASONS.find((r) => r === type) ?? 'other';

const stored = (r: string): r is StoredResource => r === 'ALLOY' || r === 'CRYSTAL' || r === 'DEUTERIUM';
const standing = (doc: BaseDoc, type: BaseItemType): number => doc.econ.buildings.filter((b) => b.type === type).length;
const built = (doc: BaseDoc, type: BaseItemType): boolean => doc.econ.buildings.some((b) => b.type === type && b.level > 0);
const fit = (doc: BaseDoc) => doc.army.filter(shipCanFight);
const tierOf = (rewards: RewardsView, id: string) => rewards.chains.flatMap((c) => c.tiers).find((t) => t.id === id);
const progressOf = (rewards: RewardsView, chain: string): number => rewards.chains.find((c) => c.id === chain)?.progress ?? 0;
const levelPrice = (type: BaseItemType, level: number): Price => {
  const next = levelsOf(type)[level - 1];
  return next && stored(next.resource) ? { [next.resource]: next.cost } : {};
};

/** The nearest abandoned base of the lowest level that can be raided now (KM 1 while one is open). */
function openBase(f: GoalFacts, worlds = f.worlds): (GoalWorld & { km: number }) | null {
  const { home } = f;
  if (!home) return null;
  const open = worlds.flatMap((w) => {
    const state = neutralBaseState(w.neutralBase, f.now);
    return state && !state.resting && !f.underAttack.includes(w.id) ? [{ ...w, km: state.km, away: distance(home, w.position) }] : [];
  });
  return open.sort((a, b) => a.km - b.km || a.away - b.away)[0] ?? null;
}

/** The abandoned bases whose guard the first quick raids have not met yet (owner 2026-12-31): a Swarm, then a Shield, then a Sniper. */
function newGuard(f: GoalFacts): GoalWorld[] {
  const guard = f.quickRaids > 0 ? KM1_GUARDS[QUICK_RAIDS.count - f.quickRaids] : undefined;
  return f.worlds.filter((w) => w.neutralBase?.km === 1 && km1Guard(neutralSeed(w.id)) === guard);
}

/** Where the fleet at home could raid now; null when it cannot leave: no pad, too weak (`fleetNeed`), out, upset or short of fuel. */
export function raidTarget(f: GoalFacts): (GoalWorld & { km: number }) | null {
  const { home } = f;
  const ready = fit(f.doc);
  if (!built(f.doc, 'LAUNCH_PAD') || ready.length === 0 || f.fleetOut || f.upset || !home || fleetNeed(f) !== null) return null;
  const fleet: Fleet = {};
  for (const { ship } of ready) fleet[ship] = (fleet[ship] ?? 0) + 1;
  const fuelTo = (to: Vec3): number => raidFuelCost(missionFuel(fleet, distance(home, to), 2, 'HOSTILE', 1), f.doc.tree);
  return [openBase(f, newGuard(f)), openBase(f)].find((target) => target !== null && fuelTo(target.position) <= f.doc.econ.resources.DEUTERIUM) ?? null;
}

/** The nearest rock a Prospector reaches before it leaves the disc. */
export function nearestRock(rocks: readonly AsteroidView[], home: Vec3 | null, speed: number, minutesNow: number): string | null {
  if (!home) return null;
  const caught = rocks.flatMap((rock) => {
    if (!rock.active || rock.oreRemaining <= 0) return [];
    const reach = rockReachMinutes(home, speed, rock, minutesNow);
    return reach !== null && reach < rock.expiresAt - minutesNow ? [{ id: rock.id, reach }] : [];
  });
  return caught.sort((a, b) => a.reach - b.reach)[0]?.id ?? null;
}

/** The jobs of the day that is still running, as far as this build knows them; none once it is over, until the new day is read. */
export function dayJobs(daily: DailyQuests | null, now: number): (DailyQuests['quests'][number] & { id: DailyJobId })[] {
  return daily && daily.resetsAt.getTime() > now ? daily.quests.flatMap((job) => (isDailyJob(job.id) ? [{ ...job, id: job.id }] : [])) : [];
}
const jobReward = ({ alloy, crystal, deuterium }: JobReward): JobReward => ({ alloy, crystal, deuterium });

/** The first of the day's jobs that can be done now, or the first one left. */
function jobStep(f: GoalFacts): Step[] {
  const left = dayJobs(f.daily, f.now).filter((job) => job.state === 'locked');
  const can: Record<DailyJobId, boolean> = {
    RAID: built(f.doc, 'LAUNCH_PAD') && fit(f.doc).length > 0 && !f.fleetOut && !f.upset,
    MINE: built(f.doc, 'MINING_DOCK') && !f.mineOut && f.rock !== null,
    PROBE: true,
  };
  const job = left.find(({ id }) => can[id]) ?? left[0];
  return job ? [{ task: { kind: 'JOB', id: job.id, goal: job.goal, progress: job.progress, reward: jobReward(job), asteroidId: job.id === 'MINE' ? f.rock : null } }] : [];
}
const purses = (f: GoalFacts): Step[] => dayJobs(f.daily, f.now).filter((job) => job.state === 'claimable' && !f.refused.has(job.id))
  .map((job) => ({ task: { kind: 'PURSE', id: job.id, reward: jobReward(job) } }));

/** Ships are in training, or on their way back from the Repair Yard. */
const shipsComing = (doc: BaseDoc): boolean => doc.training.length > 0 || doc.repair !== null || (doc.rebuild ?? []).length > 0;

/** Whether these ships are as strong as `FLEET_MIN` Swarms, the fifth at least in part: each counts by its room in the hangar and what is left of its hull. */
const strong = (ships: readonly ArmyShip[]): boolean =>
  ships.reduce((n, s) => n + SHIPS[s.ship].housing * (1 - Math.min(1, s.hpLost / shipMaxHp(s.ship, s.level))), 0) > (FLEET_MIN - 1) * SHIPS.SWARM.housing;

/**
 * What the ships at home need before a raid (owner 2026-12-31: a second raid was offered to a fleet that had just come home
 * in pieces): the yard when mending makes them strong enough, else more ships. `WAIT`: it is under way. Null: they can go,
 * strong enough or all the hangar holds.
 */
function fleetNeed({ doc, now, hasRoom }: GoalFacts): 'TRAIN' | 'REPAIR' | 'YARD' | 'WAIT' | null {
  if (strong(fit(doc))) return null;
  if (shipsComing(doc)) return 'WAIT';
  const train = applyCommand(doc, { kind: 'TRAIN', ship: 'SWARM', count: 1 }, now);
  const trains = train.ok || train.code === 'NOT_ENOUGH';
  if (doc.army.some((s) => s.hpLost > 0) && (!trains || strong(doc.army.map((s) => ({ ...s, hpLost: 0 }))))) {
    if (built(doc, 'REPAIR_YARD')) return 'REPAIR';
    if (standing(doc, 'REPAIR_YARD') > 0) return 'WAIT';
    if (hasRoom('REPAIR_YARD')) return 'YARD';
  }
  return trains ? 'TRAIN' : null;
}
const asked = (price: Record<StoredResource, number>): Price => Object.fromEntries(Object.entries(price).filter(([, n]) => n > 0));

function fleetSteps(f: GoalFacts): Step[] {
  const ships = fit(f.doc).length;
  switch (f.fleetOut && !f.rocketAlone ? null : fleetNeed(f)) {
    case 'TRAIN': return [{ task: { kind: 'FLEET', tab: 'SHIPYARD', ships }, price: asked(shipPrice(f.doc, 'SWARM')) }];
    case 'REPAIR': return [{ task: { kind: 'FLEET', tab: 'REPAIR', ships }, price: asked(repairQuote(f.doc).cost) }];
    case 'YARD': return buildStep(f, 'REPAIR_YARD');
    default: return [];
  }
}

/** One more of a building, where it fits. */
const buildStep = (f: GoalFacts, type: BaseItemType): Step[] =>
  f.hasRoom(type) ? [{ task: { kind: 'BUILD', type, standing: standing(f.doc, type) }, price: levelPrice(type, 1), drone: true }] : [];

/** The Command Runway, from the Command Center that opens it (KM 4): no other building brings a Commander Ship. */
const runwayStep = (f: GoalFacts): Step[] =>
  standing(f.doc, 'COMMAND_PAD') === 0 && limitAt('COMMAND_PAD', commandCenterLevel(f.doc.econ)) > 0 ? buildStep(f, 'COMMAND_PAD') : [];

/**
 * THE PROBE IS MET IN ITS OWN GOAL (owner 2026-12-31): shut on every world's sheet until the road asks for one, after the
 * first quick raids and the radar. Open to whoever sent one before, and to everyone once the road is behind them.
 */
export function probesOpen(doc: BaseDoc, rewards: RewardsView, quickRaids: number): boolean {
  const km = commandCenterLevel(doc.econ);
  return km >= GOALS_END_KM || progressOf(rewards, 'PROBE') > 0 || (km >= 2 && quickRaids === 0 && standing(doc, 'RADAR_STATION') > 0);
}

/** The road, in its order: every goal not met yet that a press could start. What is under way is left out. */
function road(f: GoalFacts): Step[] {
  const { doc, now, rewards } = f;
  const km = commandCenterLevel(doc.econ);
  const steps: Step[] = [];
  const build = (type: BaseItemType): void => {
    steps.push(...buildStep(f, type));
  };
  const first = (type: BaseItemType): void => { if (standing(doc, type) === 0 && limitAt(type, km) > 0) build(type); };

  for (const id of REWARDS) {
    const tier = tierOf(rewards, id);
    if (tier?.state === 'claimable' && !f.refused.has(id)) {
      const { alloy, crystal, deuterium, gems } = tier;
      steps.push({ task: { kind: 'REWARD', id, reward: { alloy, crystal, deuterium, gems } } });
    }
  }
  steps.push(...purses(f));
  if (f.report) steps.push({ task: { kind: 'LOOK' } });
  BASICS.forEach(first);
  steps.push(...fleetSteps(f));
  const won = progressOf(rewards, 'RAID');
  const target = raidTarget(f);
  const quick = f.quickRaids > 0 && target?.km === 1;
  const raid = (): void => { if (target) steps.push({ task: { kind: 'RAID', planetId: target.id, quick, left: f.quickRaids, won } }); };
  if (won === 0) raid();
  first('MINING_DOCK');
  if (progressOf(rewards, 'MINE') === 0 && built(doc, 'MINING_DOCK') && !f.mineOut && f.rock !== null) steps.push({ task: { kind: 'MINE', asteroidId: f.rock } });
  // The one-minute flights still left (2026-12-27): around a new base the KM 1 bases stand among higher ones, and the card knows which.
  if (won > 0 && quick) raid();
  first('RADAR_STATION');
  if (progressOf(rewards, 'PROBE') === 0 && probesOpen(doc, rewards, f.quickRaids)) {
    const unseen = openBase(f, f.worlds.filter(({ id }) => !f.looked.has(id))) ?? openBase(f);
    const { alloy, crystal } = probeCostFor(f.rulesetVersion, km);
    if (unseen) steps.push({ task: { kind: 'PROBE', planetId: unseen.id }, price: { ALLOY: alloy, CRYSTAL: crystal } });
  }
  const waits = ccBlockers(doc.econ);
  waits.filter(({ type }) => standing(doc, type) < limitAt(type, km) && !steps.some(({ task }) => task.kind === 'BUILD' && task.type === type))
    .sort((a, b) => (levelsOf(a.type)[0]?.cost ?? 0) - (levelsOf(b.type)[0]?.cost ?? 0))
    .forEach(({ type }) => { build(type); });
  const core = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER');
  if (core && waits.length === 0 && (core.upgradeEndsAt ?? 0) <= now) {
    steps.push({ task: { kind: 'CORE', id: core.id, level: km + 1 }, price: levelPrice('COMMAND_CENTER', km + 1), drone: true });
  }
  return steps;
}

/** The next teaching battle, once a first raid is won. */
function lessonGoal({ lessons, rewards }: GoalFacts): Goal | null {
  const at = lessons?.lessons.findIndex((l) => l.state === 'open') ?? -1;
  const next = lessons?.lessons[at];
  return next && progressOf(rewards, 'RAID') > 0 ? { kind: 'LESSON', id: next.id, nth: at + 1, gems: next.reward.gems, state: { kind: 'READY' } } : null;
}

/** What to do now. While the commander could only wait, or nothing is left, a teaching battle comes first (review 2026-12-28). */
export function nextGoal(f: GoalFacts): Goal | null {
  const goal = ownGoal(f);
  return goal === null || goal.state.kind === 'DRONES' || goal.state.kind === 'RUNNING' ? lessonGoal(f) ?? goal : goal;
}

function ownGoal(f: GoalFacts): Goal | null {
  const { doc, now } = f;
  const onRoad = commandCenterLevel(doc.econ) < GOALS_END_KM;
  const steps = onRoad ? road(f) : [...purses(f), ...runwayStep(f), ...jobStep(f)];
  const jobs = jobsOf(doc, now);
  const dronesBusy = idleBuilders(doc.econ, now) === 0;
  /** What earlier goals wait for: a later one never spends it. */
  const saved = new Set<StoredResource>();
  let blocked: Goal | null = null;
  for (const { task, price = {}, drone } of steps) {
    const parts = (Object.keys(price) as StoredResource[]).map((resource) => ({ resource, need: price[resource] ?? 0, have: Math.floor(doc.econ.resources[resource]) }));
    const lacks = parts.find(({ have, need }) => have < need);
    const job = drone && dronesBusy ? jobs[0] : undefined;
    if (!lacks && !job && !parts.some(({ resource }) => saved.has(resource))) return { ...task, state: { kind: 'READY' } };
    if (lacks) blocked ??= { ...task, state: { kind: 'SHORT', ...lacks } };
    else if (job) blocked ??= { ...task, state: { kind: 'DRONES', endsAt: job.endsAt } };
    for (const { resource } of parts) saved.add(resource);
  }
  if (blocked || !onRoad) return blocked;
  // Cleared debris (level 0) is no goal: only what is going up.
  const running = doc.econ.buildings.flatMap((b) => { const job = jobs.find((j) => j.id === b.id); return job ? [{ ...job, type: b.type }] : []; })
    .sort((a, b) => a.endsAt - b.endsAt)[0];
  return running ? { kind: 'RUNNING', id: running.id, type: running.type, toLevel: running.toLevel, state: { kind: 'RUNNING', endsAt: running.endsAt, totalMs: running.totalMs } } : null;
}

/**
 * THE BASE'S ONE CARD PLACE, and who stands in it (owner 2026-12-26): an unread attack whose revenge is open, then a reward to
 * take, then the road below Command Center 3, then the day's job. `null`: nobody, and so for the rest of a day whose three are paid.
 */
export const cardPlace = (raided: boolean, f: GoalFacts | null): 'RAIDED' | Goal | null => (raided ? 'RAIDED' : f && nextGoal(f));

/** One goal is the same goal while this is the same, whatever its state or target. */
export function goalKey(goal: GoalTask): string {
  switch (goal.kind) {
    case 'REWARD': return `REWARD:${goal.id}`;
    case 'BUILD': return `BUILD:${goal.type}`;
    case 'CORE': return `CORE:${String(goal.level)}`;
    case 'JOB': case 'PURSE': case 'LESSON': return `${goal.kind}:${goal.id}`;
    case 'RUNNING': return `RUNNING:${goal.id}`;
    default: return goal.kind;
  }
}

const stateOf = (f: GoalFacts, id: DailyJobId) => dayJobs(f.daily, f.now).find((job) => job.id === id)?.state;

/** The commander did what the goal asked: the card stamps it before the next one comes. */
export function goalMet(goal: GoalTask, f: GoalFacts): boolean {
  const { doc, rewards } = f;
  switch (goal.kind) {
    case 'REWARD': return tierOf(rewards, goal.id)?.state === 'claimed';
    case 'BUILD': return standing(doc, goal.type) > goal.standing;
    case 'FLEET': return shipsComing(doc) || strong(fit(doc));
    case 'RAID': return progressOf(rewards, 'RAID') > goal.won;
    case 'MINE': return f.mineOut || progressOf(rewards, 'MINE') > 0;
    case 'PROBE': return progressOf(rewards, 'PROBE') > 0;
    case 'LOOK': return !f.report;
    case 'CORE': return doc.econ.buildings.some((b) => b.id === goal.id && (b.level >= goal.level || b.upgradeEndsAt !== undefined));
    case 'JOB': return stateOf(f, goal.id) === 'claimable' || stateOf(f, goal.id) === 'claimed';
    case 'PURSE': return stateOf(f, goal.id) === 'claimed';
    case 'LESSON': return wonBefore(f.lessons ?? undefined, goal.id);
    // The base celebrates a finished building itself (`useRaised`).
    case 'RUNNING': return false;
  }
}
