import type { BaseCommand } from '@astera/rules/base2d';

type Body = string | number | boolean | readonly string[] | readonly { id: string; x: number; y: number; turned?: boolean }[];

/** The method, route and body that carry a command to the server (`apps/server/src/routes/v2/{base,army}.ts`). */
export type CommandRequest =
  | { method: 'POST'; path: string; body: Record<string, Body> }
  | { method: 'DELETE'; path: string };

const post = (path: string, body: Record<string, Body> = {}): CommandRequest => ({ method: 'POST', path, body });

export function commandRequest(cmd: BaseCommand): CommandRequest {
  switch (cmd.kind) {
    case 'PLACE': return post('/api/v2/base/place', cmd.turned ? { type: cmd.type, x: cmd.x, y: cmd.y, turned: true } : { type: cmd.type, x: cmd.x, y: cmd.y });
    case 'MOVE': return post('/api/v2/base/move', cmd.turned ? { id: cmd.id, x: cmd.x, y: cmd.y, turned: true } : { id: cmd.id, x: cmd.x, y: cmd.y });
    case 'LAYOUT': return post('/api/v2/base/layout', { moves: cmd.moves });
    case 'UPGRADE': return post('/api/v2/base/upgrade', cmd.pay === undefined ? { id: cmd.id } : { id: cmd.id, pay: cmd.pay });
    case 'UPGRADE_ROW': return post('/api/v2/base/upgrade-row', cmd.pay === undefined ? { ids: cmd.ids } : { ids: cmd.ids, pay: cmd.pay });
    case 'GATE': return post('/api/v2/base/gate', { id: cmd.id, on: cmd.on });
    case 'FINISH': return post('/api/v2/base/finish', { id: cmd.id });
    case 'COLLECT': return post('/api/v2/base/collect', { id: cmd.id });
    case 'START_PRODUCTION': return post('/api/v2/base/start-production');
    case 'BUY_DOCK': return post('/api/v2/base/builders/buy', { x: cmd.x, y: cmd.y });
    case 'CLEAR': return post(`/api/v2/base/obstacles/${encodeURIComponent(cmd.id)}/clear`);
    case 'TRAIN': return post('/api/v2/shipyard/train', { ship: cmd.ship, count: cmd.count });
    case 'CANCEL_TRAIN': return { method: 'DELETE', path: `/api/v2/shipyard/queue/${String(cmd.index)}` };
    case 'RESEARCH': return post('/api/v2/lab/research', { ship: cmd.ship });
    case 'RESEARCH_NODE': return post('/api/v2/lab/node', { node: cmd.node });
    case 'FINISH_RESEARCH': return post('/api/v2/lab/finish');
    case 'REPAIR': return post('/api/v2/dock/repair');
    case 'REBUILD': return post('/api/v2/dock/rebuild', { ship: cmd.ship, count: cmd.count });
    case 'MAKE_CAPSULE': return post('/api/v2/capsules/make', { capsule: cmd.capsule });
    case 'CANCEL_CAPSULE': return { method: 'DELETE', path: `/api/v2/capsules/queue/${String(cmd.index)}` };
    case 'FORMATION': return post('/api/v2/army/formation', { formation: cmd.formation });
    case 'AUTO_ATTACK': return post('/api/v2/army/auto-attack', { on: cmd.on });
    case 'TUTORIAL': return post('/api/v2/base/tutorial', { ...cmd.marks });
    case 'START_MODULE': return post('/api/v2/modules/start', { module: cmd.module });
    case 'FINISH_MODULE': return post('/api/v2/modules/finish');
    case 'SET_LOADOUT': return post('/api/v2/modules/loadout', { ship: cmd.ship, modules: cmd.modules });
    case 'SELECT_COMMANDER': return post('/api/v2/commander/select', { hull: cmd.hull });
    case 'PROMOTE_COMMANDER': return post('/api/v2/commander/promote');
  }
}
