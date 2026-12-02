import type { BaseCommand } from '@astera/rules/base2d';

/** The route and body that carry a command to the server (`apps/server/src/routes/v2/base.ts`). */
export function commandRequest(cmd: BaseCommand): { path: string; body: Record<string, string | number> } {
  switch (cmd.kind) {
    case 'PLACE': return { path: '/api/v2/base/place', body: { type: cmd.type, x: cmd.x, y: cmd.y } };
    case 'MOVE': return { path: '/api/v2/base/move', body: { id: cmd.id, x: cmd.x, y: cmd.y } };
    case 'UPGRADE': return { path: '/api/v2/base/upgrade', body: cmd.pay === undefined ? { id: cmd.id } : { id: cmd.id, pay: cmd.pay } };
    case 'FINISH': return { path: '/api/v2/base/finish', body: { id: cmd.id } };
    case 'COLLECT': return { path: '/api/v2/base/collect', body: { id: cmd.id } };
    case 'BUY_DOCK': return { path: '/api/v2/base/builders/buy', body: { x: cmd.x, y: cmd.y } };
    case 'CLEAR': return { path: `/api/v2/base/obstacles/${encodeURIComponent(cmd.id)}/clear`, body: {} };
  }
}
