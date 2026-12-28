import * as THREE from 'three';
import { modelOf, type SiteStage } from './buildingModels.js';
import { outlineVertex } from './outlineShader.js';

/**
 * THE BORDER ROUND A BUILDING (owner 2026-12-10: "gemilerin dış outline'ı gibi... ince olacak, hafif fark edilecek,
 * modelin renginde"; then "1px'e düşür"): the ships' inverted-hull border (outlineShader.ts), `devicePx` screen
 * pixels outside the silhouette on every screen, pushed `back` metres behind the building along the line of sight so
 * it shows only at the outer edge.
 *
 * It tells the building's group (owner 2026-12-22, players could not tell the white models apart): wider than the
 * 0.5 px of 2026-12-13, its colour the model's own paint (`ink`, measured by assets/pipeline/intake.py, as vivid as
 * `VIVID` draws it) leaning `RIM_LEAN` of the way to its group's colour, and light enough to read on the ground. Far off it thins with the building (`metres` wide, `farPx` at the least): at 1.5 px everywhere it
 * swallowed the small buildings of the siege's far view.
 */
export const BUILDING_OUTLINE = { devicePx: 1.5, farPx: 0.5, metres: 0.08, back: 0.3 } as const;
export const BUILDING_OUTLINE_VERTEX = outlineVertex(BUILDING_OUTLINE.back.toFixed(2),
  `clamp(${BUILDING_OUTLINE.metres.toFixed(2)} * projectionMatrix[1][1] * uScreen.y * 0.5 / clip.w, ${BUILDING_OUTLINE.farPx.toFixed(2)}, uPx)`);

/** The border's colour as it is: without the last line it was written in the renderer's linear space and came out dark (the ships' border still is, and was chosen so). */
export const BUILDING_OUTLINE_FRAGMENT = /* glsl */`
  varying vec3 vInk;
  void main() {
    gl_FragColor = vec4(vInk, 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * The coloured parts of a building, stronger than its texture has them (owner 2026-12-22: "renklerini birazcık daha
 * doygun birazcık daha belirgin"): this much more saturated and this much lighter; deep blue and violet lighter still
 * (`deep`), for the eye sees them darkest and they sank into the ground. White and grey plates take a little of the
 * land's cool, and the grey pad a building stands on takes the deck's own navy, so it is let into the floor and not laid
 * on it (owner 2026-12-25: "çevre ile modeller birbirine uyuşmuyor gibi").
 */
export const VIVID = { saturate: 0.5, lift: 0.2, deep: 0.45, pad: { from: 0.1, to: 0.3, much: 0.95 } } as const;
export const VIVID_PAINT = /* glsl */`
#ifdef VIVID
float standsOn = 0.0;
{
  vec3 q = diffuseColor.rgb;
  float hi = max(q.r, max(q.g, q.b));
  float paint = smoothstep(0.18, 0.45, (hi - min(q.r, min(q.g, q.b))) / max(hi, 1e-3));
  float lum = dot(q, vec3(0.2126, 0.7152, 0.0722));
  float deep = smoothstep(0.4, 0.65, (q.b - max(q.r, q.g)) / max(hi, 1e-3));
  diffuseColor.rgb = max(vec3(0.0), lum + (q - lum) * (1.0 + ${VIVID.saturate.toFixed(2)} * paint)) * (1.0 + (${VIVID.lift.toFixed(2)} + ${VIVID.deep.toFixed(2)} * deep) * paint);
  standsOn = (1.0 - paint) * (1.0 - smoothstep(${VIVID.pad.from.toFixed(2)}, ${VIVID.pad.to.toFixed(2)}, vFoot));
  diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(0.94, 1.0, 1.08), vec3(1.0), paint), lum * vec3(0.25, 0.36, 0.52), ${VIVID.pad.much.toFixed(2)} * standsOn);
}
#endif`;
/** That pad is matt: polished, it mirrored the studio's lamps and went white when the view was turned. */
export const MATT_PAD = /* glsl */`
#ifdef VIVID
roughnessFactor = mix(roughnessFactor, 0.95, standsOn);
metalnessFactor = mix(metalnessFactor, 0.0, standsOn);
#endif`;

/** Each group's colour and what stands in it (the prompt table, assets/pipeline/reference-prompts.md; a probe battery is painted, and fights, as a defence). */
const GROUP_COLOUR = { CORE: '#4d86ff', ALLOY: '#ff9c1f', CRYSTAL: '#8be6ff', DEUTERIUM: '#7fdc3c', DEFENCE: '#ff2a33', TECH: '#b678ff', ARMY: '#1fd6b4' } as const;
export const BUILDING_GROUP: Readonly<Record<string, keyof typeof GROUP_COLOUR>> = {
  COMMAND_CENTER: 'CORE', BUILDER_DOCK: 'CORE', CLAN_HANGAR: 'CORE',
  ALLOY_REFINERY: 'ALLOY', ALLOY_STORAGE: 'ALLOY', MINING_DOCK: 'ALLOY',
  CRYSTAL_EXTRACTOR: 'CRYSTAL', CRYSTAL_STORAGE: 'CRYSTAL',
  DEUTERIUM_DRILL: 'DEUTERIUM', DEUTERIUM_STORAGE: 'DEUTERIUM',
  BASTION: 'DEFENCE', THORN: 'DEFENCE', HARPOON: 'DEFENCE', MORTAR: 'DEFENCE', ARC_PYLON: 'DEFENCE', INTERCEPT_RAMP: 'DEFENCE', PROBE_BATTERY: 'DEFENCE',
  RESEARCH_LAB: 'TECH', RADAR_STATION: 'TECH', WEAPONS_WORKSHOP: 'TECH',
  // Its model is painted red, and a border goes with the paint (owner 2026-12-22).
  CAPSULE_LAB: 'DEFENCE',
  SHIPYARD: 'ARMY', FLEET_HANGAR: 'ARMY', LAUNCH_PAD: 'ARMY', COMMAND_PAD: 'ARMY', REPAIR_YARD: 'ARMY',
};

/** How far a border leans from its model's paint to its group's colour (owner 2026-12-22: halfway was too far, "B'ye doğru"). */
const RIM_LEAN = 0.3;
/** Paint this far (of a whole turn of hue) from its group's colour belongs to another group: that border wears the group's own. */
const RIM_STRAY = 15 / 360;
/** The base's ground as the screen shows it, and how far a border stands out from it (WCAG's contrast for a shape). */
export const RIM_GROUND = '#2e3641';
const RIM_CONTRAST = 3;
const light = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const RIM_LIGHT = RIM_CONTRAST * (light(new THREE.Color(RIM_GROUND)) + 0.05) - 0.05;

/** The model's own paint (sRGB hex), or null for a model that carries none (agy's, still waiting for its take). */
export const inkOf = (type: string, level = 1, site?: SiteStage): string | null => modelOf(type, level, site)?.ink ?? null;

export function buildingRim(type: string, level = 1, site?: SiteStage): THREE.Color | null {
  const ink = inkOf(type, level, site);
  if (ink === null) return null;
  const group = site ? undefined : BUILDING_GROUP[type];
  if (!group) return new THREE.Color(ink);
  const own = new THREE.Color(ink).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const vivid = new THREE.Color().setHSL(own.h, Math.min(1, own.s * (1 + VIVID.saturate)), own.l, THREE.SRGBColorSpace);
  const colour = new THREE.Color(GROUP_COLOUR[group]);
  const apart = Math.abs(own.h - colour.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).h);
  const lean = Math.min(apart, 1 - apart) > RIM_STRAY ? 1 : RIM_LEAN;
  // Leaning as the eye sees it: in sRGB, not in the renderer's linear working space.
  const rim = vivid.convertLinearToSRGB().lerp(colour.convertLinearToSRGB(), lean).convertSRGBToLinear();
  const hsl = rim.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  while (light(rim) < RIM_LIGHT) rim.setHSL(hsl.h, hsl.s, (hsl.l += 0.01), THREE.SRGBColorSpace);
  return rim;
}
