import { idleBuilders, levelsOf, storageCapacity, type BaseDoc, type StoredResource } from '@astera/rules/base2d';
import type { Machine } from './machines.js';
import type { SpriteLive } from './SpriteLayer.js';

const STORES: Readonly<Record<string, StoredResource>> = { ALLOY_STORAGE: 'ALLOY', CRYSTAL_STORAGE: 'CRYSTAL', DEUTERIUM_STORAGE: 'DEUTERIUM' };

/**
 * What each thing's picture shows of its work (notebook §10.9): a working machine's lit parts breathe, a
 * stopped one's are dark, a storage holds what the commander has, a dock whose drone is out stands empty,
 * a new building is its site: the foundation for the first half of the build, the frame after.
 * `doc` must be settled to `now`.
 */
export function spriteLive(doc: BaseDoc, machines: readonly Machine[], now: number): Map<string, SpriteLive> {
  const out = new Map<string, SpriteLive>();
  for (const m of machines) {
    // Owner 2026-12-15: what is stopped or has nothing to do reads at a glance, its lights out.
    if (m.state === 'RUNNING' || m.state === 'WORKING') out.set(m.id, { mode: 'on' });
    else if (m.state !== 'FULL' || !Object.hasOwn(STORES, m.type)) out.set(m.id, { mode: 'off' });
  }
  const room = storageCapacity(doc.econ);
  const docks: string[] = [];
  for (const b of doc.econ.buildings) {
    const keeps = STORES[b.type];
    if (keeps) out.set(b.id, { ...out.get(b.id), fill: room[keeps] > 0 ? Math.min(1, doc.econ.resources[keeps] / room[keeps]) : 0 });
    if (b.type === 'BUILDER_DOCK') docks.push(b.id);
    if (b.level === 0 && b.upgradeEndsAt !== undefined && b.upgradeEndsAt > now) {
      const whole = (levelsOf(b.type)[0]?.seconds ?? 0) * 1000;
      out.set(b.id, { ...out.get(b.id), site: b.upgradeEndsAt - now > whole / 2 ? 'START' : 'FRAME' });
    }
  }
  const idle = idleBuilders(doc.econ, now);
  docks.forEach((id, i) => { out.set(id, { away: i >= idle }); });
  return out;
}
