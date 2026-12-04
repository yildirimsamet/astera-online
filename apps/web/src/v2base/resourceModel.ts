import { collectorPerHour, collectorResource, econWithTech, stockOf, storageCapacity, type BaseDoc, type StoredResource } from '@astera/rules/base2d';
import type { Machine } from './machines.js';

/** A RESOURCE'S WHOLE STORY (docs/v2-ux-karsilastirma-2026-12-03.md, row 22). `doc` must be settled. */
export interface ResourceView {
  held: number;
  cap: number;
  perHour: number;
  /** Waiting in the collectors. */
  waiting: number;
  collectors: number;
  /** Collectors with no room left: they have stopped. */
  stopped: number;
  /** When the stores are full at this pace; null when nothing is made or they already are. */
  fullInMs: number | null;
}

export function resourceView(doc: BaseDoc, machines: readonly Machine[], resource: StoredResource): ResourceView {
  const mine = doc.econ.buildings.filter((b) => collectorResource(b.type) === resource);
  const perHour = mine.reduce((n, b) => n + (b.upgradeEndsAt === undefined ? collectorPerHour(b.type, b.level, doc.techs) : 0), 0);
  const held = doc.econ.resources[resource];
  const cap = storageCapacity(econWithTech(doc))[resource];
  const ids = new Set(mine.map((b) => b.id));
  return {
    held, cap, perHour,
    waiting: mine.reduce((n, b) => n + stockOf(b), 0),
    collectors: mine.length,
    stopped: machines.filter((m) => ids.has(m.id) && m.state === 'FULL').length,
    fullInMs: perHour > 0 && held < cap ? ((cap - held) / perHour) * 3_600_000 : null,
  };
}

/** Every collector of the resource with something worth bringing in. */
export const collectableIds = (machines: readonly Machine[], resource: StoredResource): string[] =>
  machines.filter((m) => m.collect?.resource === resource).map((m) => m.id);
