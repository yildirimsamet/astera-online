import { isBaseItemType, spanOf } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';
import { BUILDING_MODELS } from './buildingModels.generated.js';
import { modelNode } from './kitModels.js';
import { SHOP_TABS } from './shopModel.js';

const TRAPS: readonly string[] = SHOP_TABS.TRAPS;
const MODELLED = Object.keys(BUILDING_MODELS);

/** Which buildings the Asset Lab stands up, from its `b` address parameter: `all`, or a comma list of types. */
export function labTypes(param: string | null): string[] {
  if (param === null || param === '') return ['COMMAND_CENTER'];
  if (param === 'all') return MODELLED;
  return param.split(',').map((t) => t.trim().toUpperCase()).filter((t) => MODELLED.includes(t));
}

/** Level representative of a visual tier so the Asset Lab can show L1 / L2 / L3 models. */
const TIER_LEVEL = { 1: 1, 2: 4, 3: 8 } as const;

/**
 * The Asset Lab's field (owner 2026-12-09, the asset pipeline): the buildings in rows of `cols`, a free tile between
 * each, the whole set centred on the field, so each is judged in the game's own light and camera.
 */
export function labItems(types: readonly string[], cols = 6, tier: 1 | 2 | 3 | 'all' = 1): SceneItem[] {
  const entries: { type: string; level: number; id: string }[] = [];
  if (tier === 'all') {
    for (const type of types) {
      for (const t of [1, 2, 3] as const) entries.push({ type, level: TIER_LEVEL[t], id: `lab:${type}:t${String(t)}` });
    }
  } else {
    const level = TIER_LEVEL[tier];
    for (const type of types) entries.push({ type, level, id: `lab:${type}` });
  }
  const placed: SceneItem[] = [];
  let z = 0;
  for (let row = 0; row * cols < entries.length; row++) {
    const line = entries.slice(row * cols, row * cols + cols);
    const deep = Math.max(...line.map((e) => (isBaseItemType(e.type) ? spanOf(e.type).h : 1)));
    let x = 0;
    for (const { type, level, id } of line) {
      const { w, h } = isBaseItemType(type) ? spanOf(type) : { w: 1, h: 1 };
      placed.push({
        id, kind: TRAPS.includes(type) ? 'TRAP' : 'BUILDING', type,
        node: isBaseItemType(type) ? modelNode(type, level) : type, level, x: 0, y: 0, w, h, span: Math.max(w, h),
        wx: x + w / 2, wz: z + deep / 2, yaw: 0,
      });
      x += w + 1;
    }
    z += deep + 1;
  }
  const xs = placed.flatMap((i) => [i.wx - i.w / 2, i.wx + i.w / 2]);
  const zs = placed.flatMap((i) => [i.wz - i.h / 2, i.wz + i.h / 2]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return placed.map((i) => ({ ...i, wx: i.wx - cx, wz: i.wz - cz }));
}
