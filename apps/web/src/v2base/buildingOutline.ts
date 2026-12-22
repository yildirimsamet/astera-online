import * as THREE from 'three';
import { modelOf, type SiteStage } from './buildingModels.js';
import { outlineVertex } from './outlineShader.js';
import { rimOf } from './shipLook.js';

/**
 * THE BORDER ROUND A BUILDING (owner 2026-12-10: "gemilerin dış outline'ı gibi... ince olacak, hafif fark edilecek,
 * modelin renginde"; then "1px'e düşür"): the ships' inverted-hull border (outlineShader.ts), `devicePx` screen
 * pixels outside the silhouette on every screen, pushed `back` metres behind the building along the line of sight so
 * it shows only at the outer edge.
 *
 * It tells the building's group (owner 2026-12-22, players could not tell the white models apart): wider than the
 * 0.5 px of 2026-12-13, its colour halfway between the model's own paint (`ink`, measured by assets/pipeline/intake.py,
 * as vivid as `VIVID` draws it) and its group's colour, a tone lighter. The paint alone turned alloy's orange into the
 * defences' red. Far off it thins with the building (`metres` wide, `farPx` at the least): at 1.5 px everywhere it
 * swallowed the small buildings of the siege's far view.
 */
export const BUILDING_OUTLINE = { devicePx: 1.5, farPx: 0.5, metres: 0.08, back: 0.3 } as const;
export const BUILDING_OUTLINE_VERTEX = outlineVertex(BUILDING_OUTLINE.back.toFixed(2),
  `clamp(${BUILDING_OUTLINE.metres.toFixed(2)} * projectionMatrix[1][1] * uScreen.y * 0.5 / clip.w, ${BUILDING_OUTLINE.farPx.toFixed(2)}, uPx)`);

/**
 * The coloured parts of a building, stronger than its texture has them (owner 2026-12-22: "renklerini birazcık daha
 * doygun birazcık daha belirgin"): this much more saturated and this much lighter. White and grey plates stay as
 * they are.
 */
export const VIVID = { saturate: 0.5, lift: 0.2 } as const;
export const VIVID_PAINT = /* glsl */`
#ifdef VIVID
{
  vec3 q = diffuseColor.rgb;
  float hi = max(q.r, max(q.g, q.b));
  float paint = smoothstep(0.18, 0.45, (hi - min(q.r, min(q.g, q.b))) / max(hi, 1e-3));
  float lum = dot(q, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = max(vec3(0.0), lum + (q - lum) * (1.0 + ${VIVID.saturate.toFixed(2)} * paint)) * (1.0 + ${VIVID.lift.toFixed(2)} * paint);
}
#endif`;

/** Each group's colour and what stands in it (the prompt table, assets/pipeline/reference-prompts.md; a probe battery is painted, and fights, as a defence). */
const GROUP_COLOUR = { CORE: '#2f62d0', ALLOY: '#e0792c', CRYSTAL: '#6fd2f2', DEUTERIUM: '#63b83a', DEFENCE: '#c5303c', TECH: '#8a55d6', ARMY: '#1f9d94' } as const;
export const BUILDING_GROUP: Readonly<Record<string, keyof typeof GROUP_COLOUR>> = {
  COMMAND_CENTER: 'CORE', BUILDER_DOCK: 'CORE', CLAN_HANGAR: 'CORE',
  ALLOY_REFINERY: 'ALLOY', ALLOY_STORAGE: 'ALLOY', MINING_DOCK: 'ALLOY',
  CRYSTAL_EXTRACTOR: 'CRYSTAL', CRYSTAL_STORAGE: 'CRYSTAL',
  DEUTERIUM_DRILL: 'DEUTERIUM', DEUTERIUM_STORAGE: 'DEUTERIUM',
  BASTION: 'DEFENCE', THORN: 'DEFENCE', HARPOON: 'DEFENCE', MORTAR: 'DEFENCE', ARC_PYLON: 'DEFENCE', INTERCEPT_RAMP: 'DEFENCE', PROBE_BATTERY: 'DEFENCE',
  RESEARCH_LAB: 'TECH', RADAR_STATION: 'TECH', WEAPONS_WORKSHOP: 'TECH', CAPSULE_LAB: 'TECH',
  SHIPYARD: 'ARMY', FLEET_HANGAR: 'ARMY', LAUNCH_PAD: 'ARMY', REPAIR_YARD: 'ARMY',
};

/** The model's own paint (sRGB hex), or null for a model that carries none (agy's, still waiting for its take). */
export const inkOf = (type: string, level = 1, site?: SiteStage): string | null => modelOf(type, level, site)?.ink ?? null;

export function buildingRim(type: string, level = 1, site?: SiteStage): THREE.Color | null {
  const ink = inkOf(type, level, site);
  if (ink === null) return null;
  const group = site ? undefined : BUILDING_GROUP[type];
  if (!group) return rimOf(ink);
  const own = new THREE.Color(ink).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const vivid = new THREE.Color().setHSL(own.h, Math.min(1, own.s * (1 + VIVID.saturate)), own.l, THREE.SRGBColorSpace);
  // Halfway as the eye sees it: in sRGB, not in the renderer's linear working space.
  const mid = vivid.convertLinearToSRGB().lerp(new THREE.Color(GROUP_COLOUR[group]).convertLinearToSRGB(), 0.5).convertSRGBToLinear();
  return rimOf(`#${mid.getHexString()}`);
}
