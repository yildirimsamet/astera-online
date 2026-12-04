import { applyCommand, buildSeconds, commandCenterLevel, isBaseItemType, levelsOf, speedUpGems, topLevelAt, type BaseDoc, type BaseItemType, type StoredResource } from '@astera/rules/base2d';
import { pickPayResource } from './cardModel.js';

/**
 * THE BUILDERS AT A GLANCE (docs/v2-ux-karsilastirma-2026-12-03.md, rows 6 and 8): every site a drone
 * is working, the soonest done first; and what could be raised next. `doc` must be settled to `now`.
 */
export interface BuilderJob { id: string; type: string; toLevel: number; endsAt: number; totalMs: number; finishGems: number }

export function jobsOf(doc: BaseDoc, now: number): BuilderJob[] {
  const out: BuilderJob[] = [];
  const gems = (endsAt: number): number => speedUpGems(Math.ceil((endsAt - now) / 1000));
  for (const b of doc.econ.buildings) {
    if (b.upgradeEndsAt === undefined || b.upgradeEndsAt <= now) continue;
    out.push({ id: b.id, type: b.type, toLevel: b.level + 1, endsAt: b.upgradeEndsAt, totalMs: buildSeconds(b.type, b.level + 1, doc.techs) * 1000, finishGems: gems(b.upgradeEndsAt) });
  }
  for (const o of doc.obstacles) {
    if (o.clearEndsAt !== undefined && o.clearEndsAt > now) out.push({ id: o.id, type: o.type, toLevel: 0, endsAt: o.clearEndsAt, totalMs: 0, finishGems: gems(o.clearEndsAt) });
  }
  return out.sort((a, b) => a.endsAt - b.endsAt);
}

/** The same thing at the same level is one line: `count` of them stand, `id` is the one to raise. */
export interface Suggestion {
  id: string; type: BaseItemType; level: number; count: number;
  cost: number; resource: string; seconds: number;
  /** The stores can pay for it now. */
  ready: boolean;
}

export function suggestionsOf(doc: BaseDoc, now: number): Suggestion[] {
  const km = commandCenterLevel(doc.econ);
  const lines = new Map<string, Suggestion & { behind: number }>();
  for (const b of doc.econ.buildings) {
    if (!isBaseItemType(b.type) || b.upgradeEndsAt !== undefined || b.level === 0) continue;
    const next = levelsOf(b.type)[b.level];
    if (!next || (b.type !== 'COMMAND_CENTER' && next.km > km)) continue;
    const key = `${b.type}:${String(b.level)}`;
    const line = lines.get(key);
    if (line) { line.count++; continue; }
    const isStored = (r: string | undefined): r is StoredResource => r === 'ALLOY' || r === 'CRYSTAL' || r === 'DEUTERIUM';
    const alt = isStored(next.altResource) ? next.altResource : undefined;
    const pay = isStored(next.resource) ? pickPayResource(next.resource, alt, next.cost, doc.econ.resources) : undefined;
    // A busy drone does not make a line go away: what it says about the stores does.
    const answer = applyCommand(doc, pay ? { kind: 'UPGRADE', id: b.id, pay } : { kind: 'UPGRADE', id: b.id }, now);
    if (!answer.ok && answer.code !== 'NOT_ENOUGH' && answer.code !== 'NO_BUILDER') continue;
    const resource = pay ?? next.resource;
    const held = pay ? doc.econ.resources[pay] : doc.econ.gems;
    lines.set(key, { id: b.id, type: b.type, level: b.level, count: 1, cost: next.cost, resource, seconds: buildSeconds(b.type, b.level + 1, doc.techs),
      ready: held >= next.cost, behind: b.type === 'COMMAND_CENTER' ? 0.5 : b.level / Math.max(1, topLevelAt(b.type, km)) });
  }
  return [...lines.values()]
    .sort((a, b) => Number(b.ready) - Number(a.ready) || a.behind - b.behind || a.cost - b.cost)
    .map(({ id, type, level, count, cost, resource, seconds, ready }) => ({ id, type, level, count, cost, resource, seconds, ready }));
}
