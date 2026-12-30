import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { applyCommand, asBaseNeutralTier, baseDueAt, commandCenterLevel, earlyWarningMinutes, layoutOf, miningDockCraft, miningDockDerrick, NEW_BASE_SHIELD_MS, SIGNAL, neutralKm, neutralProbeReport, neutralSeed, probeReport, scoutLayout, settleDoc, starterBase, templateBase, type BaseCommand, type BaseDoc, type LayoutItem, type ProbeReport } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { neutralPlanetState, planets, scheduledEvents, v2Bases, v2GemLedger } from '../../db/schema.js';
import { publish, publishShard } from '../../stream/bus.js';
import { schedule } from '../../worker/queue.js';
import { writeInstalled } from '../buildQueue.js';
import { GameError, addUnits, setBuildingLevel, totalUnitsOf } from '../planet.js';
import { setProbeBatteryLevel } from '../probeDefence.js';
import { wakeInboundRadarWarnings, wakeStrategicInterceptions } from '../radar.js';
import { ensureUnknownSignalSchedule } from '../unknownSignalSchedule.js';
import { helpsOf, tellClanOfUpgrades, type HelpsGot } from './clanHelpReads.js';
import { enemyInOrbit, quickRaidsOf } from './raidRules.js';
import { seatCommander } from './seat.js';
import { hydrate, readHome, storedDoc, writeHome, type Home } from './world.js';

/**
 * A COMMANDER'S v2 BASE (plan §6.2, notebook §10.2f, §11 G1). The first read seats it on a world of the round
 * galaxy (CoC's starting village), and every read shows it settled to now. Reads never write: production is
 * worked out from `settledAt` the moment it is asked for (PE-09); what finishes by itself is written by the
 * worker at its moment (`base_due`), so the galaxy knows a new ship at once.
 */
export type BaseRow = typeof v2Bases.$inferSelect & { home: Home };

/** Lock bases to change them: their worlds first (the galaxy's own order), then their rows, so two never deadlock (plan §6.2). */
export async function lockBases(tx: Tx, accountIds: string[]): Promise<BaseRow[]> {
  const worlds = await tx.select({ planetId: v2Bases.planetId }).from(v2Bases).where(inArray(v2Bases.accountId, accountIds)).orderBy(asc(v2Bases.planetId));
  for (const { planetId } of worlds) await tx.select({ id: planets.id }).from(planets).where(eq(planets.id, planetId)).for('update');
  const rows = await tx.select().from(v2Bases).where(inArray(v2Bases.accountId, accountIds)).orderBy(asc(v2Bases.accountId)).for('update');
  const out: BaseRow[] = [];
  for (const row of rows) out.push({ ...row, home: await readHome(tx, row.planetId) });
  return out;
}

/** The whole base as the rules know it, at the moment the row was read. */
export const docOf = (row: BaseRow): BaseDoc => hydrate(row.doc, row.home);

export interface BaseView {
  km: number;
  trophies: number;
  shieldUntil: string | null;
  guardUntil: string | null;
  /** A Death Star's EMP holds the base until then: its guns and barrier are silent in a battle that opens meanwhile. */
  empUntil: string | null;
  planetId: string;
  version: number;
  serverNow: number;
  doc: BaseDoc;
}

/** A new commander's first day: nobody raids the base while it lasts (owner 2026-12-22). */
const openingShield = (now: Date): Date => new Date(now.getTime() + NEW_BASE_SHIELD_MS);

/** The commander's base, built on first use inside an existing transaction; returns it locked for update. */
export async function ensureBaseInTx(tx: Tx, accountId: string, now: Date): Promise<BaseRow> {
  const existing = await lockBases(tx, [accountId]);
  if (existing[0]) return existing[0];
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_base'))`);
  const found = await tx.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.accountId, accountId));
  if (found.length === 0) {
    const planetId = await seatCommander(tx, accountId, now);
    await tx.insert(v2Bases).values({ accountId, planetId, doc: storedDoc(starterBase(now.getTime())), seenAt: now, shieldUntil: openingShield(now) });
  }
  const [row] = await lockBases(tx, [accountId]);
  if (!row) throw new Error('v2 base vanished after insert');
  return row;
}

/** The commander's base, built on first use; racing first reads all get the one row. */
export async function openBase(db: Db, accountId: string, clock: Clock): Promise<BaseRow> {
  return await readBase(db, accountId) ?? db.transaction((tx) => ensureBaseInTx(tx, accountId, clock.now()));
}

/** One look at a base and its world at one instant, without locking either. */
export async function readBase(db: Db, accountId: string): Promise<BaseRow | null> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    return row ? { ...row, home: await readHome(tx, row.planetId) } : null;
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

export function baseView(row: BaseRow, now: number): BaseView {
  return {
    km: row.km,
    trophies: row.trophies,
    shieldUntil: row.shieldUntil?.toISOString() ?? null,
    guardUntil: row.guardUntil?.toISOString() ?? null,
    empUntil: row.home.empUntil?.toISOString() ?? null,
    planetId: row.planetId,
    version: row.version,
    serverNow: now,
    doc: settleDoc(docOf(row), now),
  };
}

/** The base as its own commander reads it: with their quick first raids left (`QUICK_RAIDS`, 3 … 0) and who helped them build, which no visitor sees. */
export interface OwnBaseView extends BaseView, HelpsGot { quickRaids: number }
export const ownView = async (q: Queryable, row: BaseRow, now: number): Promise<OwnBaseView> => {
  const view = baseView(row, now);
  return { ...view, quickRaids: await quickRaidsOf(q, row.accountId), ...await helpsOf(q, row.accountId, view.doc, now) };
};

export type BaseOp = (doc: BaseDoc, now: number) =>
  | { ok: true; doc: BaseDoc }
  | { ok: false; code: string; params?: Record<string, string | number> };

/** A locked base settled to now; the gems its cleared debris paid are a ledger line. */
export async function settleRow(tx: Tx, row: BaseRow, now: Date): Promise<BaseDoc> {
  const doc = settleDoc(docOf(row), now.getTime());
  const paid = doc.econ.gems - row.doc.econ.gems;
  if (paid !== 0) await tx.insert(v2GemLedger).values({ accountId: row.accountId, delta: paid, balance: doc.econ.gems, reason: 'OBSTACLE', at: now });
  return doc;
}

/**
 * Write a locked base back: the document to its row, resources and ships to its world, the Command Center's level
 * to the world's Core, and the next moment something is done by itself to the queue.
 */
export async function saveBase(tx: Tx, row: BaseRow, doc: BaseDoc, now: Date, set: Partial<typeof v2Bases.$inferInsert> = {}): Promise<BaseRow> {
  const km = Math.max(1, commandCenterLevel(doc.econ));
  await writeHome(tx, row.home, doc);
  const [saved] = await tx.update(v2Bases).set({ ...set, doc: storedDoc(doc), km, version: row.version + 1, updatedAt: now })
    .where(eq(v2Bases.accountId, row.accountId)).returning();
  if (!saved) throw new Error('v2 base vanished on write');
  if (km !== row.km) {
    await setBuildingLevel(tx, row.planetId, 'CORE', km);
    await publishShard(tx, row.home.seasonId, 'world');
    await publish(tx, row.home.playerId, 'private:sight');
    await publish(tx, row.home.playerId, 'private:sensors');
    await publish(tx, row.home.playerId, 'private:mining');
  }
  await writeSensors(tx, row, doc, now);
  await writeDock(tx, row, doc);
  await tellClanOfUpgrades(tx, row.home.playerId, row.doc, doc, now);
  await tx.delete(scheduledEvents).where(and(eq(scheduledEvents.refId, row.planetId), eq(scheduledEvents.kind, 'base_due'), eq(scheduledEvents.status, 'pending')));
  const due = baseDueAt(doc);
  if (due !== null) await schedule(tx, { seasonId: row.home.seasonId, kind: 'base_due', refId: row.planetId, resolveAt: new Date(due) });
  return { ...saved, home: await readHome(tx, row.planetId) };
}

export const topLevel = (buildings: BaseDoc['econ']['buildings'], type: string): number =>
  Math.max(0, ...buildings.filter((b) => b.type === type).map((b) => b.level));

/**
 * THE OLD INSTRUMENTS ARE BASE BUILDINGS (owner 2026-12-03). A Radar Station's level is the world's radar and a Probe
 * Battery's its battery: written where the galaxy reads them when a level is done, and the owner's sight refreshed.
 */
async function writeSensors(tx: Tx, row: BaseRow, doc: BaseDoc, now: Date): Promise<void> {
  const radar = topLevel(doc.econ.buildings, 'RADAR_STATION');
  if (radar > 0 && radar !== topLevel(row.doc.econ.buildings, 'RADAR_STATION')) {
    await writeInstalled(tx, row.planetId, 'RADAR', radar);
    await wakeStrategicInterceptions(tx, row.planetId, now);
    await publish(tx, row.home.playerId, 'private:sensors');
    // A base with its first radar hears its first signal in minutes; one that has a clock keeps it.
    await ensureUnknownSignalSchedule(tx, row.home.playerId, row.home.seasonId, now, false, false, SIGNAL.firstGapMinutes);
  }
  if (earlyWarningMinutes(doc.tree) > earlyWarningMinutes(row.doc.tree)) {
    await wakeInboundRadarWarnings(tx, row.planetId, now);
  }
  const battery = topLevel(doc.econ.buildings, 'PROBE_BATTERY');
  if (battery !== topLevel(row.doc.econ.buildings, 'PROBE_BATTERY')) await setProbeBatteryLevel(tx, row.planetId, battery, now);
}

/** The Mining Dock's craft, at home or away, are never fewer than its level holds; from level 3 its Derrick stands too. */
async function writeDock(tx: Tx, row: BaseRow, doc: BaseDoc): Promise<void> {
  const level = topLevel(doc.econ.buildings, 'MINING_DOCK');
  if (level === topLevel(row.doc.econ.buildings, 'MINING_DOCK')) return;
  const missing = miningDockCraft(level) - ((await totalUnitsOf(tx, row.planetId)).PROSPECTOR ?? 0);
  if (missing > 0) await addUnits(tx, row.planetId, { PROSPECTOR: missing });
  if (miningDockDerrick(level)) await writeInstalled(tx, row.planetId, 'DERRICK', 1);
  await publish(tx, row.home.playerId, 'private:mining');
}

/**
 * A PROBE OVER A BASE (G6b, owner 2026-12-03): what CoC's scouting shows this sender, the loot it would find, the
 * guns and the fleet at home, as the base stood when the probe arrived; and the base itself as it stood then, without
 * what a probe cannot see (`scoutLayout`, owner 2026-12-16). Undefined where the world holds no base.
 */
export async function probeBase(tx: Tx, targetPlanetId: string, originPlanetId: string, now: Date): Promise<{ report: ProbeReport; layout: LayoutItem[] } | undefined> {
  const [row] = await tx.select().from(v2Bases).where(eq(v2Bases.planetId, targetPlanetId));
  const [sender] = await tx.select({ accountId: v2Bases.accountId, km: v2Bases.km, doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, originPlanetId));
  if (row) {
    const doc = settleDoc(hydrate(row.doc, await readHome(tx, targetPlanetId)), now.getTime());
    return { report: probeReport(doc, sender?.km ?? 1), layout: scoutLayout(layoutOf(doc)) };
  }
  if (!sender) return undefined;
  const [target] = await tx.select({ kind: planets.kind, tier: neutralPlanetState.tier }).from(planets)
    .leftJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id))
    .where(eq(planets.id, targetPlanetId));
  if (target?.kind !== 'NEUTRAL') return undefined;
  const km = neutralKm(asBaseNeutralTier(target.tier));
  const seed = neutralSeed(targetPlanetId);
  return { report: neutralProbeReport(km, seed, sender.km), layout: scoutLayout(templateBase(km, seed)) };
}

/** `base_due`: something on the base is done; write it, so the galaxy holds it from this moment. */
export async function settleBaseAt(db: Db, planetId: string, clock: Clock): Promise<void> {
  await db.transaction(async (tx) => {
    const [found] = await tx.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
    const [row] = found ? await lockBases(tx, [found.accountId]) : [];
    if (!row) return;
    const now = clock.now();
    await saveBase(tx, row, await settleRow(tx, row, now), now);
    await publish(tx, row.home.playerId, 'build_complete');
  });
}

export interface SandboxReplayStep {
  elapsedMs: number;
  cmd: BaseCommand;
}

const MAX_SANDBOX_ELAPSED_MS = 15 * 60 * 1000;

/**
 * Turn a guest's pre-register sandbox base into their real seated v2 base (owner 2026-12-20).
 * Every step replays through `@astera/rules/base2d` against the real `starterBase` with a bounded
 * relative clock (<= 10 min) so exact coordinates, gem finishes, and trained ships transfer faithfully
 * without trusting client state. If the account already owns a base, nothing is overwritten.
 */
export async function replayV2Sandbox(db: Db, accountId: string, clock: Clock, steps: readonly SandboxReplayStep[]): Promise<OwnBaseView> {
  return db.transaction(async (tx) => {
    const existing = await lockBases(tx, [accountId]);
    const now = clock.now();
    const nowMs = now.getTime();
    if (existing[0]) return ownView(tx, existing[0], nowMs);

    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_base'))`);
    const found = await tx.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.accountId, accountId));
    if (found.length > 0) {
      const [row] = await lockBases(tx, [accountId]);
      if (!row) throw new Error('v2 base vanished under lock');
      return ownView(tx, row, nowMs);
    }

    const totalElapsed = steps.reduce((max, s) => Math.max(max, Math.min(MAX_SANDBOX_ELAPSED_MS, Math.max(0, Math.trunc(s.elapsedMs)))), 0);
    const startedAt = nowMs - totalElapsed;
    const planetId = await seatCommander(tx, accountId, now);
    await tx.insert(v2Bases).values({ accountId, planetId, doc: storedDoc(starterBase(startedAt)), seenAt: now, shieldUntil: openingShield(now) });
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new Error('v2 base vanished after sandbox insert');

    let doc = docOf(row);
    const startGems = doc.econ.gems;
    let cursor = startedAt;
    for (const step of steps) {
      const clamped = Math.min(MAX_SANDBOX_ELAPSED_MS, Math.max(0, Math.trunc(step.elapsedMs)));
      const at = Math.min(nowMs, Math.max(cursor, startedAt + clamped));
      cursor = at;
      const settled = settleDoc(doc, at);
      const res = applyCommand(settled, step.cmd, at);
      if (res.ok) doc = res.doc;
    }
    doc = settleDoc(doc, nowMs);
    // If the player already waited out their short onboarding fleet queue (<= 20s) before submitting
    // registration, settle those ships into the hangar cleanly at registration time.
    const latestReady = doc.training.reduce((m, t) => Math.max(m, t.readyAt), nowMs);
    if (latestReady > nowMs && latestReady - nowMs <= 20_000) {
      doc = settleDoc(doc, latestReady);
      doc = { ...doc, econ: { ...doc.econ, settledAt: nowMs, collectedAt: Math.min(doc.econ.collectedAt ?? nowMs, nowMs) } };
    }
    const delta = doc.econ.gems - startGems;
    if (delta !== 0) {
      await tx.insert(v2GemLedger).values({ accountId, delta, balance: doc.econ.gems, reason: 'ONBOARDING', at: now });
    }
    return ownView(tx, await saveBase(tx, row, doc, now), nowMs);
  });
}

/**
 * One change to a base (plan §6.2): lock it, refuse while it is fought over (§4.3-6) — and a change of its layout while
 * an enemy waits in orbit — settle to now, run the rules `op`, write it back. Every gem that moved is a ledger line — the debris paid on settling (`OBSTACLE`), then
 * the change itself (`reason`). `before` writes what the change pays for outside the base, in the same transaction and ahead
 * of the base's lock: a store's order takes the account first and the base after it, so this must too, or the two deadlock.
 * A refusal of either leaves neither. `ref` names the order on the ledger line.
 */
export async function mutateBase(db: Db, accountId: string, clock: Clock, reason: string, op: BaseOp, opts: { movesLayout?: boolean; ref?: string; before?: (tx: Tx) => Promise<void> } = {}): Promise<OwnBaseView> {
  await openBase(db, accountId, clock);
  return db.transaction(async (tx) => {
    await opts.before?.(tx);
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new Error('v2 base vanished under lock');
    if (row.underAttackRaidId) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
    if (opts.movesLayout && await enemyInOrbit(tx, accountId)) throw new GameError('ENEMY_IN_ORBIT', 'An enemy fleet is in orbit: the layout stays as it is', 409);
    const now = clock.now();
    const settled = await settleRow(tx, row, now);
    const r = op(settled, now.getTime());
    if (!r.ok) throw new GameError(r.code, `Refused: ${r.code}`, 409, r.params);
    const delta = r.doc.econ.gems - settled.econ.gems;
    if (delta !== 0) await tx.insert(v2GemLedger).values({ accountId, delta, balance: r.doc.econ.gems, reason, ref: opts.ref ?? null, at: now });
    return ownView(tx, await saveBase(tx, row, r.doc, now), now.getTime());
  });
}
