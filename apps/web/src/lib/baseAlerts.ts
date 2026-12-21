import type { BaseDoc } from '@astera/rules/base2d';
import type { LocalAlertWorld } from './localAlerts.js';

/**
 * A v2 BASE'S QUEUES AS THE PHONE'S ALERTS READ THEM (owner 2026-12-21). Each building under way has its own finish; the
 * training line, where every ship is an entry of its own, rings once when its last ship is ready; a research is one.
 * The base has no command ids, so the world's id names the alert and a changed finish moves it.
 */
export function baseAlertWorld({ planetId, doc }: { planetId: string; doc: BaseDoc }, name: string): LocalAlertWorld {
  const { training, researching } = doc;
  return {
    id: planetId,
    name,
    base: true,
    construction: doc.econ.buildings.flatMap((b) => (b.upgradeEndsAt === undefined ? []
      : [{ id: `${planetId}:${b.id}`, kind: 'BUILDING', subject: b.type, finishesAt: new Date(b.upgradeEndsAt) }])),
    yard: [],
    line: training.map((item) => ({ ship: item.ship, readyAt: item.readyAt })),
    research: researching === null ? []
      : [{ id: planetId, projectId: 'node' in researching ? researching.node : researching.ship, finishesAt: new Date(researching.endsAt) }],
  };
}
