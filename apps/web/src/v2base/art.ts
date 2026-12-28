import type { CapsuleType, ModuleId } from '@astera/rules/base2d';

/** A thing's photograph as its 3D model stands on the base, for the shop, the cards and the lists (owner 2026-12-16, from `tools/v2-building-icons.mjs`). */
export const itemArt = (type: string): string => `/assets/v2base/icons/model/${type}.webp`;

/** Crisp accent colour and icon for each battle capsule (no soft glow). */
export const CAPSULE_ART: Readonly<Record<CapsuleType, { art: string; color: string }>> = {
  RAGE: { art: '/assets/v2base/ui/attack.webp', color: '#e0367a' },
  MEND: { art: '/assets/v2base/ui/repair.webp', color: '#3ce67a' },
  PLASMA: { art: '/assets/v2base/ui/weapons.webp', color: '#58d8ff' },
  BLIGHT: { art: '/assets/ui/icons/capsule-veil.webp', color: '#a6d82a' },
  BREAKER: { art: '/assets/v2base/ui/ramp.webp', color: '#f5a623' },
  // Faz 5: stand-in icons until step 5.8b paints every capsule's own.
  SMOKE: { art: '/assets/ui/icons/capsule-veil.webp', color: '#9aa7b4' },
  FIELD_MEND: { art: '/assets/v2base/ui/repair.webp', color: '#3ce67a' },
};
export const capsuleArt = (capsule: CapsuleType): string => CAPSULE_ART[capsule].art;

/** Each workshop part's painted icon (owner 2026-12-14, sources in assets/source/parts). */
export const PART_ART: Readonly<Record<ModuleId, string>> = {
  POWER_CORE: '/assets/v2base/parts/power-core.webp',
  REINFORCED_HULL: '/assets/v2base/parts/reinforced-hull.webp',
  FRACTURE_AMP: '/assets/v2base/parts/fracture-amp.webp',
  DEATH_SHRAPNEL: '/assets/v2base/parts/death-shrapnel.webp',
  // Rendered by tools/v2-part-icons.py (2026-12-24).
  RICOCHET: '/assets/v2base/parts/ricochet.webp',
  REACTIVE_PLATES: '/assets/v2base/parts/reactive-plates.webp',
  RUN_UP: '/assets/v2base/parts/run-up.webp',
  TETHER: '/assets/v2base/parts/tether.webp',
  EVADE: '/assets/v2base/parts/evade.webp',
  AVENGER: '/assets/v2base/parts/avenger.webp',
};
/** Each part's rim colour in a ship's slot, from its painted glow (owner 2026-12-15, "attachment sistemi gibi"). */
export const PART_TINT: Readonly<Record<ModuleId, string>> = {
  POWER_CORE: '#3fa9ff', REINFORCED_HULL: '#a9b6c4', FRACTURE_AMP: '#ff4a3a', DEATH_SHRAPNEL: '#ff9a2e',
  RICOCHET: '#2fe0c4', REACTIVE_PLATES: '#ffd23e', RUN_UP: '#9a6bff', TETHER: '#62e06a', EVADE: '#bfe2ff', AVENGER: '#e8304f',
};
