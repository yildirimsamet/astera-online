import { TUTORIAL_MARKS, buyDock, clearObstacle, econWithTech, moveItem, moveMany, placeNew, type BaseDoc, type Move, type TutorialMarks } from './doc.js';
import { gateLimit, type BaseItemType, type LayoutError } from './grid.js';
import { cancelTraining, finishResearchNow, rebuildShips, startRepair, startNodeResearch, startResearch, trainShips } from './army.js';
import { cancelCapsule, makeCapsule, type LabCapsuleType } from './capsules.js';
import { promoteCommander, selectCommanderHull, type CommanderHull } from './commander.js';
import { finishModuleNow, setLoadout, startModule, type ModuleId } from './modules.js';
import { collect, commandCenterLevel, finishNow, startUpgrade } from './settle.js';
import type { ShipType } from './ships.js';
import type { StoredResource } from './settle.js';
import type { Formation } from '../siege2d/field.js';
import type { TreeNodeId } from './tech.js';
import { V2_HIDDEN_BUILDINGS } from './weapons.js';

/**
 * THE BASE'S COMMANDS (notebook §10.7, step 4.4; EN-21). The server applies one under its row lock;
 * the phone applies the same one to show the result before the answer comes. `doc` must already
 * be settled to `now`. A refusal carries the code (and params) the server sends.
 */
export type BaseCommand =
  /** `turned`: a rectangular building turned a quarter (`spanOf`); a square one ignores it. */
  | { kind: 'PLACE'; type: BaseItemType; x: number; y: number; turned?: boolean }
  | { kind: 'MOVE'; id: string; x: number; y: number; turned?: boolean }
  /** Many moves checked together (the layout editor), so two things can trade places. */
  | { kind: 'LAYOUT'; moves: readonly Move[] }
  | { kind: 'UPGRADE'; id: string; pay?: StoredResource }
  /** A row of walls raised at once, all or none (walls take no time; CoC's "select row"). */
  | { kind: 'UPGRADE_ROW'; ids: readonly string[]; pay?: StoredResource }
  /** Turn a wall piece into a gate (or back): free and instant. */
  | { kind: 'GATE'; id: string; on: boolean }
  | { kind: 'FINISH'; id: string }
  | { kind: 'COLLECT'; id: string }
  /** Restart every collector stopped by 24 hours without a collect (owner 2026-12-09), collecting nothing. */
  | { kind: 'START_PRODUCTION' }
  | { kind: 'BUY_DOCK'; x: number; y: number }
  | { kind: 'CLEAR'; id: string }
  | { kind: 'TRAIN'; ship: ShipType; count: number }
  | { kind: 'CANCEL_TRAIN'; index: number }
  | { kind: 'RESEARCH'; ship: ShipType }
  | { kind: 'RESEARCH_NODE'; node: TreeNodeId }
  | { kind: 'FINISH_RESEARCH' }
  | { kind: 'REPAIR' }
  | { kind: 'REBUILD'; ship: ShipType; count: number }
  | { kind: 'MAKE_CAPSULE'; capsule: LabCapsuleType }
  | { kind: 'CANCEL_CAPSULE'; index: number }
  | { kind: 'START_MODULE'; module: ModuleId }
  | { kind: 'FINISH_MODULE' }
  | { kind: 'SET_LOADOUT'; ship: ShipType; modules: ModuleId[] }
  /** How the home fleet lines up on the field against a raid (meydan plan 2026-12-06): free, instant. */
  | { kind: 'FORMATION'; formation: Formation }
  /** Whether a fleet nobody commands in time attacks on its own (owner 2026-12-26): free, instant, also while one is out. */
  | { kind: 'AUTO_ATTACK'; on: boolean }
  /** Onboarding lessons passed (free, instant): a mark only ever turns on. */
  | { kind: 'TUTORIAL'; marks: TutorialMarks }
  /** Choose the Commander Ship's hull, once and for good (free, instant). */
  | { kind: 'SELECT_COMMANDER'; hull: CommanderHull }
  /** Promote Commander Ship to next level (instant, consumes XP + resources). */
  | { kind: 'PROMOTE_COMMANDER' };

export type CommandResult = { ok: true; doc: BaseDoc } | { ok: false; code: string; params?: Record<string, string | number> };

/** A layout refusal names its first problem, so the client can point at the tile. */
const firstError = (errors: LayoutError[]): Record<string, string> => {
  const e = errors[0];
  return e ? { reason: e.code, ...('id' in e ? { id: e.id } : {}) } : {};
};
const withEcon = (doc: BaseDoc, econ: BaseDoc['econ']): BaseDoc => ({ ...doc, econ });

export function applyCommand(doc: BaseDoc, cmd: BaseCommand, now: number): CommandResult {
  switch (cmd.kind) {
    case 'PLACE': {
      if (V2_HIDDEN_BUILDINGS.has(cmd.type)) return { ok: false, code: 'LOCKED' };
      const r = placeNew(doc, cmd.type, cmd.x, cmd.y, now, cmd.turned);
      if (r.ok) return { ok: true, doc: r.doc };
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : { ok: false, code: r.code };
    }
    case 'MOVE': {
      const r = moveItem(doc, cmd.id, cmd.x, cmd.y, cmd.turned);
      if (r.ok) return r;
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : r;
    }
    case 'LAYOUT': {
      const r = moveMany(doc, cmd.moves);
      if (r.ok) return r;
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : r;
    }
    case 'UPGRADE': {
      const r = startUpgrade(econWithTech(doc), cmd.id, now, cmd.pay);
      return r.ok ? { ok: true, doc: withEcon(doc, r.state) } : r;
    }
    case 'UPGRADE_ROW': {
      if (cmd.ids.length === 0 || new Set(cmd.ids).size !== cmd.ids.length) return { ok: false, code: 'BAD_ROW' };
      let econ = econWithTech(doc);
      for (const id of cmd.ids) {
        const b = econ.buildings.find((x) => x.id === id);
        if (!b) return { ok: false, code: 'NO_SUCH_BUILDING' };
        if (b.type !== 'ENERGY_WALL') return { ok: false, code: 'NOT_A_WALL' };
        const r = startUpgrade(econ, id, now, cmd.pay);
        if (!r.ok) return r;
        econ = r.state;
      }
      return { ok: true, doc: withEcon(doc, econ) };
    }
    case 'GATE': {
      const b = doc.econ.buildings.find((x) => x.id === cmd.id);
      if (!b) return { ok: false, code: 'NO_SUCH_BUILDING' };
      if (b.type !== 'ENERGY_WALL') return { ok: false, code: 'NOT_A_WALL' };
      const gates = doc.gates ?? [];
      const has = gates.includes(cmd.id);
      if (cmd.on === has) return { ok: true, doc };
      if (cmd.on) {
        const limit = gateLimit(commandCenterLevel(doc.econ));
        if (gates.length >= limit) return { ok: false, code: 'GATE_LIMIT', params: { limit } };
        return { ok: true, doc: { ...doc, gates: [...gates, cmd.id] } };
      }
      return { ok: true, doc: { ...doc, gates: gates.filter((id) => id !== cmd.id) } };
    }
    case 'FINISH': {
      const r = finishNow(econWithTech(doc), cmd.id, now);
      return r.ok ? { ok: true, doc: withEcon(doc, r.state) } : r;
    }
    case 'COLLECT':
      return { ok: true, doc: withEcon(doc, collect(econWithTech(doc), cmd.id)) };
    case 'START_PRODUCTION':
      return { ok: true, doc: { ...doc, econ: { ...doc.econ, collectedAt: now } } };
    case 'BUY_DOCK': {
      const r = buyDock(doc, cmd.x, cmd.y, now);
      if (r.ok) return { ok: true, doc: r.doc };
      if (r.code === 'BAD_PLACE') return { ok: false, code: r.code, params: firstError(r.errors) };
      return r.code === 'NOT_ENOUGH_GEMS' ? { ok: false, code: r.code, params: { price: r.price } } : r;
    }
    case 'CLEAR':
      return clearObstacle(doc, cmd.id, now);
    case 'TRAIN':
      return trainShips(doc, cmd.ship, cmd.count, now);
    case 'CANCEL_TRAIN':
      return cancelTraining(doc, cmd.index, now);
    case 'RESEARCH':
      return startResearch(doc, cmd.ship, now);
    case 'RESEARCH_NODE': {
      const r = startNodeResearch(doc, cmd.node, now);
      if (r.ok) return r;
      return r.code === 'LAB_TOO_LOW' ? { ok: false, code: r.code, params: { level: r.level } } : r;
    }
    case 'FINISH_RESEARCH': {
      const r = finishResearchNow(doc, now);
      if (r.ok) return r;
      return r.code === 'NOT_ENOUGH_GEMS' ? { ok: false, code: r.code, params: { price: r.price } } : r;
    }
    case 'REPAIR':
      return startRepair(doc, now);
    case 'REBUILD':
      return rebuildShips(doc, cmd.ship, cmd.count, now);
    case 'FORMATION':
      return { ok: true, doc: { ...doc, formation: cmd.formation } };
    case 'AUTO_ATTACK':
      return { ok: true, doc: { ...doc, autoAttack: cmd.on } };
    case 'TUTORIAL': {
      const tutorial: TutorialMarks = { ...doc.tutorial };
      for (const mark of TUTORIAL_MARKS) if (cmd.marks[mark] === true) tutorial[mark] = true;
      return { ok: true, doc: { ...doc, tutorial } };
    }
    case 'MAKE_CAPSULE': {
      const r = makeCapsule(doc, cmd.capsule, now);
      if (r.ok) return r;
      return r.code === 'LOCKED' ? { ok: false, code: r.code, params: { level: r.level } } : r;
    }
    case 'CANCEL_CAPSULE':
      return cancelCapsule(doc, cmd.index, now);
    case 'START_MODULE': {
      const r = startModule(doc, cmd.module, now);
      return r.ok || r.code !== 'WORKSHOP_TOO_LOW' ? r : { ok: false, code: r.code, params: { level: r.level } };
    }
    case 'FINISH_MODULE': {
      const r = finishModuleNow(doc, now);
      return r.ok || r.code !== 'NOT_ENOUGH_GEMS' ? r : { ok: false, code: r.code, params: { price: r.price } };
    }
    case 'SET_LOADOUT': {
      const r = setLoadout(doc, cmd.ship, cmd.modules);
      return r.ok || r.code !== 'TOO_MANY' ? r : { ok: false, code: r.code, params: { slots: r.slots } };
    }
    case 'SELECT_COMMANDER':
      return selectCommanderHull(doc, cmd.hull);
    case 'PROMOTE_COMMANDER':
      return promoteCommander(doc);
  }
}
