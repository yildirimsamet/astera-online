import { STARTING_GEMS, nextDockPrice } from './gems.js';
import { canTurn, isTrap, validateLayout, type BaseItemType, type LayoutError, type PlacedItem } from './grid.js';
import { commandCenterLevel, idleBuilders, settleBaseAt, startUpgrade, type BaseBuilding, type BaseState, type StoredResource, type UpgradeRefusal } from './settle.js';
import type { ShipType } from './ships.js';
import type { TreeLevels } from './tech.js';
import type { CapsuleCounts, CapsuleQueueItem } from './capsules.js';
import { settleModules, type ModuleId, type ModuleQueue } from './modules.js';
import { settleArmy, type Repairing, type Researching, type TrainingItem } from './army.js';
import { COC_GLOBALS } from './cocData.generated.js';
import type { CommanderState } from './commander.js';
import type { Formation } from '../siege2d/field.js';

/**
 * THE BASE DOCUMENT (v2 plan §3, notebook §10.2f). One base, whole: the economy, where each thing
 * stands, the debris, the army. The server keeps it as one row and runs these functions on it;
 * the client runs the same ones to predict (EN-21). Nothing here mutates its input.
 */
export interface BaseObstacle { id: string; type: string; x: number; y: number; size: number; clearEndsAt?: number }

/**
 * Debris kinds, each a CoC home-village obstacle's numbers (obstacles.csv 18.350.7): footprint,
 * clearing cost and time. A cleared one pays gems from `OBSTACLE_GEMS` in turn.
 */
export const OBSTACLES: Readonly<Record<string, { coc: string; size: number; resource: StoredResource; cost: number; seconds: number }>> = {
  DEBRIS: { coc: 'Small Stone', size: 2, resource: 'ALLOY', cost: 500, seconds: 10 },
  WRECK: { coc: 'Tree Trunk', size: 2, resource: 'CRYSTAL', cost: 1000, seconds: 10 },
  ICE_SHARD: { coc: 'Pine Tree', size: 2, resource: 'CRYSTAL', cost: 2000, seconds: 10 },
  SPORE: { coc: 'Mushrooms', size: 2, resource: 'CRYSTAL', cost: 100, seconds: 10 },
  ASTEROID: { coc: 'Large Stone', size: 3, resource: 'ALLOY', cost: 20000, seconds: 15 },
};
/**
 * Gems per cleared obstacle, in turn. CoC's client sequence as commonly cited (6, 0, 4, 5, …; 46
 * gems per 20) — NOT checked against a primary source (the wiki refuses automated reads).
 */
export const OBSTACLE_GEMS: readonly number[] = [6, 0, 4, 5, 1, 3, 2, 0, 1, 5, 0, 3, 4, 2, 0, 1, 0, 5, 3, 1];
/** A trained ship, with the damage it still carries (owner 2026-12-02: wounds persist). */
export interface ArmyShip { ship: ShipType; level: number; hpLost: number }
/** The onboarding lessons this commander has passed, kept on the base so every device knows them (owner 2026-12-21). */
export interface TutorialMarks {
  introDone?: boolean;
  collected?: boolean;
  practiced?: boolean;
  skipped?: boolean;
  welcomeDone?: boolean;
}
export const TUTORIAL_MARKS = ['introDone', 'collected', 'practiced', 'skipped', 'welcomeDone'] as const satisfies readonly (keyof TutorialMarks)[];

/**
 * Past the tutorial, by the phone's own rule (`apps/web/src/v2base/tutorial.ts` `tutorialStep`) as far as the base alone
 * tells it: with the practice battle fought and the second Builder Dock up only the welcome gift is left, and that one's
 * opening is kept with the gifts.
 */
export function tutorialOver(doc: BaseDoc): boolean {
  const { skipped, welcomeDone, practiced } = doc.tutorial ?? {};
  const docks = doc.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK' && b.level >= 1).length;
  return skipped === true || welcomeDone === true || commandCenterLevel(doc.econ) >= 2 || (practiced === true && docks >= 2);
}

export interface BaseDoc {
  econ: BaseState;
  /** Top-left tile of every building, wall and trap, by id; `turned` on a rectangle turned a quarter (`spanOf`). */
  placed: Readonly<Record<string, Spot>>;
  obstacles: BaseObstacle[];
  army: ArmyShip[];
  /** The next id number to hand out (`n<k>`). */
  nextId: number;
  /** Obstacles cleared so far: where the gem cycle stands. */
  obstaclesCleared: number;
  training: TrainingItem[];
  /** Research level per ship type (1 when absent). */
  research: Partial<Record<ShipType, number>>;
  researching: Researching | null;
  repair: Repairing | null;
  /** Ships clan-mates sent to the Clan Hangar. */
  clanHangar: ArmyShip[];
  /** The commander's own ships shot down defending the base, for the Repair Yard to rebuild. */
  wrecks?: Partial<Record<ShipType, number>>;
  /** The Repair Yard's line of wrecks being rebuilt. */
  rebuild?: TrainingItem[];
  /** Ships out flying: they keep their place in the hangars. Read from the galaxy, never stored. */
  away?: Partial<Record<ShipType, number>>;
  /** Wall piece ids turned into gates: defending ships fly through, attackers still break them. */
  gates?: readonly string[];
  /** Research tree levels by node (docs/arastirma-agaci-plani-2026-12-06.md). Absent = nothing researched. */
  tree?: TreeLevels;
  /** Ready battle capsules held in the Capsule Lab (G7). */
  capsules?: CapsuleCounts;
  /** Capsules out with a fleet: they keep their place in the lab. Read from the galaxy, never stored. */
  capsulesAway?: CapsuleCounts;
  /** Battle capsules queued in the Capsule Lab, made one after another (G7). */
  capsuleQueue?: CapsuleQueueItem[];
  /** Module Workshop parts owned, by level 1..3 (filo-savas plan §4.3); the free parts count as 1 once it stands. */
  modules?: Partial<Record<ModuleId, number>>;
  /** The one part being levelled in the Module Workshop. */
  moduleQueue?: ModuleQueue | null;
  /** The parts each ship type wears into battle (K3: one slot per workshop level, no part twice). */
  loadouts?: Partial<Record<ShipType, readonly ModuleId[]>>;
  /** How the home fleet lines up on the field against a raid (meydan plan §2, owner 2026-12-06); absent = standard. */
  formation?: Formation;
  /** False = a raid fleet nobody commands within its wait flies home; absent = never sent one since the switch came, which starts on (owner 2026-12-26). */
  autoAttack?: boolean;
  /** Onboarding lessons passed; absent = none. */
  tutorial?: TutorialMarks;
  /** Persistent Commander Ship progression (hull, shared level, XP, cosmetic skin); absent before KM4. */
  commander?: CommanderState;
  /** True while the Commander Ship is out on a raid mission. Read from galaxy `missions`, never stored. */
  commanderAway?: boolean;
  /** Flying home after it fell in a battle: shown damaged, whole again as it lands (nothing waits for it). Read, never stored. */
  commanderHurt?: boolean;
}
/** Whether the next fleet attacks on its own once its wait over the target is up: how the switch shows before a launch. */
export const autoAttacks = (doc: Pick<BaseDoc, 'autoAttack'>): boolean => doc.autoAttack !== false;
/**
 * The same for a fleet already out. Every launch writes the setting down, so none means the fleet left before there was a
 * switch (release of the v2 growth phases): its commander was told it comes home, and it does.
 */
export const fleetAttacksAlone = (doc: Pick<BaseDoc, 'autoAttack'>): boolean => doc.autoAttack === true;
export type LayoutItem = PlacedItem & { level: number };
/** Where a thing stands. Only a rectangular building keeps a turn; older records have none. */
export interface Spot { x: number; y: number; turned?: true }
/** A move of the layout editor. */
export interface Move { id: string; x: number; y: number; turned?: boolean }

const spotOf = (type: BaseItemType, x: number, y: number, turned = false): Spot =>
  turned && canTurn(type) ? { x, y, turned: true } : { x, y };
export type PlaceRefusal = UpgradeRefusal | 'BAD_PLACE';
type Placed = { ok: true; doc: BaseDoc; id: string } | { ok: false; code: 'BAD_PLACE'; errors: LayoutError[] } | { ok: false; code: UpgradeRefusal };

const START: readonly { id: string; type: BaseItemType; x: number; y: number }[] = [
  { id: 'cc', type: 'COMMAND_CENTER', x: 19, y: 19 },
  { id: 'dock1', type: 'BUILDER_DOCK', x: 15, y: 20 },
];
const DEBRIS: readonly [number, number, string][] = [[5, 6, 'DEBRIS'], [33, 8, 'WRECK'], [8, 31, 'ICE_SHARD'], [30, 33, 'DEBRIS'], [12, 14, 'SPORE'], [28, 27, 'WRECK'], [4, 20, 'ASTEROID'], [35, 24, 'DEBRIS']];

/** Fuel for a new commander's first raids (owner 2026-12-03: flights burn deuterium). */
const STARTING_DEUTERIUM = 50;
/** Enough crystal to build starter Refinery, Bastion, Shipyard, Fleet Hangar, 3 Swarms, 1 Bulwark and 1 Sniper. */
const STARTING_CRYSTAL = 2500;
/** A new commander's base: KM 1 + Builder Dock (Refinery and Extractor are built during onboarding). */
export function starterBase(now: number): BaseDoc {
  return {
    econ: {
      buildings: START.map((s) => ({ id: s.id, type: s.type, level: 1 })),
      resources: { ALLOY: COC_GLOBALS.STARTING_GOLD, CRYSTAL: STARTING_CRYSTAL, DEUTERIUM: STARTING_DEUTERIUM },
      gems: STARTING_GEMS,
      boostUntil: 0,
      settledAt: now,
      collectedAt: now,
    },
    placed: Object.fromEntries(START.map((s) => [s.id, { x: s.x, y: s.y }])),
    obstacles: DEBRIS.map(([x, y, type], i) => ({ id: `ob${String(i + 1)}`, type, x, y, size: OBSTACLES[type]?.size ?? 2 })),
    army: [],
    nextId: 1,
    obstaclesCleared: 0,
    training: [],
    research: {},
    researching: null,
    repair: null,
    clanHangar: [],
  };
}

function itemOf(b: Pick<BaseBuilding, 'id' | 'type' | 'level'>, at: Spot, gate = false): LayoutItem {
  const { id, type, level } = b;
  const { x, y } = at;
  if (isTrap(type)) return { id, kind: 'TRAP', type, level, x, y };
  if (type === 'ENERGY_WALL') return gate ? { id, kind: 'WALL', type, level, x, y, gate: true } : { id, kind: 'WALL', type, level, x, y };
  return at.turned ? { id, kind: 'BUILDING', type, level, x, y, turned: true } : { id, kind: 'BUILDING', type, level, x, y };
}

/** A layout item stood at another spot (its type decides whether it keeps a turn). */
function movedTo(item: LayoutItem, m: Move): LayoutItem {
  if (item.kind !== 'BUILDING') return { ...item, x: m.x, y: m.y };
  const { turned: _, ...rest } = item;
  return { ...rest, ...spotOf(item.type, m.x, m.y, m.turned) };
}

const typeOf = (doc: BaseDoc, id: string): BaseItemType | undefined => doc.econ.buildings.find((b) => b.id === id)?.type;

/** Everything on the field with its level (obstacles at 0) — the layout check and the siege both read it. */
export function layoutOf(doc: BaseDoc): LayoutItem[] {
  const gates = new Set(doc.gates);
  const out: LayoutItem[] = [];
  for (const b of doc.econ.buildings) {
    const at = doc.placed[b.id];
    if (at) out.push(itemOf(b, at, gates.has(b.id)));
  }
  for (const o of doc.obstacles) out.push({ id: o.id, kind: 'OBSTACLE', type: o.type, x: o.x, y: o.y, size: o.size, level: 0 });
  return out;
}

/** Put up a new thing at (x, y), a rectangle turned a quarter when `turned`: the layout must allow it, then its first level starts like any upgrade. */
export function placeNew(doc: BaseDoc, type: BaseItemType, x: number, y: number, now: number, turned = false): Placed {
  const s = settleDoc(doc, now);
  const id = `n${String(s.nextId)}`;
  const spot = spotOf(type, x, y, turned);
  const layout = [...layoutOf(s), itemOf({ id, type, level: 0 }, spot)];
  const legal = validateLayout(layout, commandCenterLevel(s.econ));
  if (!legal.ok) return { ok: false, code: 'BAD_PLACE', errors: legal.errors };
  const started = startUpgrade({ ...s.econ, buildings: [...s.econ.buildings, { id, type, level: 0 }] }, id, now);
  if (!started.ok) return { ok: false, code: started.code };
  return { ok: true, id, doc: { ...s, econ: started.state, placed: { ...s.placed, [id]: spot }, nextId: s.nextId + 1 } };
}

/** Move a building, wall or trap (a rectangle turned a quarter when `turned`); obstacles stay where they fell (CoC). */
export function moveItem(doc: BaseDoc, id: string, x: number, y: number, turned = false): { ok: true; doc: BaseDoc } | { ok: false; code: 'NO_SUCH_ITEM' } | { ok: false; code: 'BAD_PLACE'; errors: LayoutError[] } {
  const type = typeOf(doc, id);
  if (!doc.placed[id] || !type) return { ok: false, code: 'NO_SUCH_ITEM' };
  const layout = layoutOf(doc).map((i) => i.id === id ? movedTo(i, { id, x, y, turned }) : i);
  const legal = validateLayout(layout, commandCenterLevel(doc.econ));
  if (!legal.ok) return { ok: false, code: 'BAD_PLACE', errors: legal.errors };
  return { ok: true, doc: { ...doc, placed: { ...doc.placed, [id]: spotOf(type, x, y, turned) } } };
}

/**
 * Move many things at once (the layout editor; CoC's "edit layout"): every id must stand on the base,
 * each once; the layout is checked only when all have moved, so two can trade places.
 */
export function moveMany(doc: BaseDoc, moves: readonly Move[]): { ok: true; doc: BaseDoc } | { ok: false; code: 'NO_SUCH_ITEM' | 'BAD_LAYOUT' } | { ok: false; code: 'BAD_PLACE'; errors: LayoutError[] } {
  if (moves.length === 0 || new Set(moves.map((m) => m.id)).size !== moves.length) return { ok: false, code: 'BAD_LAYOUT' };
  const spots: [string, Spot][] = [];
  for (const m of moves) {
    const type = typeOf(doc, m.id);
    if (!doc.placed[m.id] || !type) return { ok: false, code: 'NO_SUCH_ITEM' };
    spots.push([m.id, spotOf(type, m.x, m.y, m.turned)]);
  }
  const to = new Map(moves.map((m) => [m.id, m]));
  const layout = layoutOf(doc).map((i) => { const m = to.get(i.id); return m ? movedTo(i, m) : i; });
  const legal = validateLayout(layout, commandCenterLevel(doc.econ));
  if (!legal.ok) return { ok: false, code: 'BAD_PLACE', errors: legal.errors };
  return { ok: true, doc: { ...doc, placed: { ...doc.placed, ...Object.fromEntries(spots) } } };
}

/** Keep `econ.tech` in step with `doc.tree` (derived on the fly, never stored twice). */
export function econWithTech(doc: BaseDoc): BaseState {
  if (!doc.tree || Object.keys(doc.tree).length === 0) {
    if (doc.econ.tech === undefined) return doc.econ;
    const { tech: _tech, ...rest } = doc.econ;
    return rest;
  }
  return doc.econ.tech === doc.tree ? doc.econ : { ...doc.econ, tech: doc.tree };
}

/** The document at `now`: production and upgrades (`settleBaseAt`), and debris whose clearing is done, paid in gems. */
export function settleDoc(input: BaseDoc, now: number): BaseDoc {
  // If a tree level lands before `now`, settle production up to `endsAt` at the old rate first.
  const pre = input.researching && 'node' in input.researching && input.researching.endsAt <= now && input.researching.endsAt > input.econ.settledAt
    ? { ...input, econ: settleBaseAt(econWithTech(input), input.researching.endsAt) }
    : { ...input, econ: econWithTech(input) };
  const doc = settleModules(settleArmy(pre, now), now);
  const econ = settleBaseAt(econWithTech(doc), now);
  const done = doc.obstacles.filter((o) => o.clearEndsAt !== undefined && o.clearEndsAt <= now)
    .sort((a, b) => (a.clearEndsAt ?? 0) - (b.clearEndsAt ?? 0) || (a.id < b.id ? -1 : 1));
  if (done.length === 0) return { ...doc, econ };
  const gone = new Set(done.map((o) => o.id));
  let gems = econ.gems;
  done.forEach((_, i) => { gems += OBSTACLE_GEMS[(doc.obstaclesCleared + i) % OBSTACLE_GEMS.length]!; });
  return {
    ...doc,
    econ: { ...econ, gems, otherJobs: (econ.otherJobs ?? []).filter((j) => !gone.has(j.id)) },
    obstacles: doc.obstacles.filter((o) => !gone.has(o.id)),
    obstaclesCleared: doc.obstaclesCleared + done.length,
  };
}

/** The next moment something on a settled base is done by itself; null when nothing is under way. */
export function baseDueAt(doc: BaseDoc): number | null {
  const at = [
    ...doc.econ.buildings.map((b) => b.upgradeEndsAt),
    ...[...doc.training, ...(doc.rebuild ?? []), ...(doc.capsuleQueue ?? [])].map((q) => q.readyAt),
    doc.researching?.endsAt, doc.repair?.endsAt, doc.moduleQueue?.endsAt,
  ].filter((v) => v !== undefined);
  return at.length === 0 ? null : Math.min(...at);
}

/** Send a builder to clear a piece of debris (CoC: costs, takes time, needs an idle builder). */
export function clearObstacle(doc: BaseDoc, id: string, now: number): { ok: true; doc: BaseDoc } | { ok: false; code: 'NO_SUCH_ITEM' | 'BUSY' | 'NO_BUILDER' | 'NOT_ENOUGH' } {
  const s = settleDoc(doc, now);
  const ob = s.obstacles.find((o) => o.id === id);
  const kind = ob ? OBSTACLES[ob.type] : undefined;
  if (!ob || !kind) return { ok: false, code: 'NO_SUCH_ITEM' };
  if (ob.clearEndsAt !== undefined) return { ok: false, code: 'BUSY' };
  if (idleBuilders(s.econ, now) === 0) return { ok: false, code: 'NO_BUILDER' };
  if (s.econ.resources[kind.resource] < kind.cost) return { ok: false, code: 'NOT_ENOUGH' };
  const endsAt = now + kind.seconds * 1000;
  return { ok: true, doc: {
    ...s,
    econ: { ...s.econ, resources: { ...s.econ.resources, [kind.resource]: s.econ.resources[kind.resource] - kind.cost },
      otherJobs: [...(s.econ.otherJobs ?? []), { id, endsAt }] },
    obstacles: s.obstacles.map((o) => o.id === id ? { ...o, clearEndsAt: endsAt } : o),
  } };
}

/** Buy the next builder dock with gems (CoC prices 0/250/500/1000/2000) and put it at (x, y), ready at once. */
export function buyDock(doc: BaseDoc, x: number, y: number, now: number):
  { ok: true; doc: BaseDoc; id: string } | { ok: false; code: 'NO_MORE_DOCKS' } | { ok: false; code: 'NOT_ENOUGH_GEMS'; price: number } | { ok: false; code: 'BAD_PLACE'; errors: LayoutError[] } {
  const s = settleDoc(doc, now);
  const price = nextDockPrice(s.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK').length);
  if (price === null) return { ok: false, code: 'NO_MORE_DOCKS' };
  const id = `n${String(s.nextId)}`;
  const legal = validateLayout([...layoutOf(s), itemOf({ id, type: 'BUILDER_DOCK', level: 1 }, { x, y })], commandCenterLevel(s.econ));
  if (!legal.ok) return { ok: false, code: 'BAD_PLACE', errors: legal.errors };
  if (s.econ.gems < price) return { ok: false, code: 'NOT_ENOUGH_GEMS', price };
  return { ok: true, id, doc: {
    ...s,
    econ: { ...s.econ, gems: s.econ.gems - price, buildings: [...s.econ.buildings, { id, type: 'BUILDER_DOCK', level: 1 }] },
    placed: { ...s.placed, [id]: { x, y } },
    nextId: s.nextId + 1,
  } };
}
