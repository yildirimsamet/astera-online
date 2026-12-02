import { buyDock, clearObstacle, moveItem, placeNew, type BaseDoc } from './doc.js';
import type { BaseItemType, LayoutError } from './grid.js';
import { cancelTraining, moveToArmy, moveToGarrison, startRepair, startResearch, trainShips } from './army.js';
import { collect, finishNow, startUpgrade } from './settle.js';
import type { ShipType } from './ships.js';
import type { StoredResource } from './settle.js';

/**
 * THE BASE'S COMMANDS (notebook §10.7, step 4.4; EN-21). The server applies one under its row lock;
 * the phone applies the same one to show the result before the answer comes. `doc` must already
 * be settled to `now`. A refusal carries the code (and params) the server sends.
 */
export type BaseCommand =
  | { kind: 'PLACE'; type: BaseItemType; x: number; y: number }
  | { kind: 'MOVE'; id: string; x: number; y: number }
  | { kind: 'UPGRADE'; id: string; pay?: StoredResource }
  | { kind: 'FINISH'; id: string }
  | { kind: 'COLLECT'; id: string }
  | { kind: 'BUY_DOCK'; x: number; y: number }
  | { kind: 'CLEAR'; id: string }
  | { kind: 'TRAIN'; ship: ShipType; count: number }
  | { kind: 'CANCEL_TRAIN'; index: number }
  | { kind: 'RESEARCH'; ship: ShipType }
  | { kind: 'REPAIR' }
  | { kind: 'GARRISON'; ship: ShipType; count: number; to: 'GARRISON' | 'ARMY' }
  | { kind: 'POSTURE'; posture: 'DEFEND' | 'HOLD' };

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
      const r = placeNew(doc, cmd.type, cmd.x, cmd.y, now);
      if (r.ok) return { ok: true, doc: r.doc };
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : { ok: false, code: r.code };
    }
    case 'MOVE': {
      const r = moveItem(doc, cmd.id, cmd.x, cmd.y);
      if (r.ok) return r;
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : r;
    }
    case 'UPGRADE': {
      const r = startUpgrade(doc.econ, cmd.id, now, cmd.pay);
      return r.ok ? { ok: true, doc: withEcon(doc, r.state) } : r;
    }
    case 'FINISH': {
      const r = finishNow(doc.econ, cmd.id, now);
      return r.ok ? { ok: true, doc: withEcon(doc, r.state) } : r;
    }
    case 'COLLECT':
      return { ok: true, doc: withEcon(doc, collect(doc.econ, cmd.id)) };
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
    case 'REPAIR':
      return startRepair(doc, now);
    case 'GARRISON':
      return cmd.to === 'GARRISON' ? moveToGarrison(doc, cmd.ship, cmd.count) : moveToArmy(doc, cmd.ship, cmd.count);
    case 'POSTURE':
      return { ok: true, doc: { ...doc, garrisonPosture: cmd.posture } };
  }
}
