import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { ORDER } from './Hulls.js';
import { FLAG, WAVE_SHADER, clothFacing, clothLook, flagSpot, type FlagClan } from './flagLook.js';

/**
 * THE CLAN FLAG, DRAWN (the brief and the numbers are `flagLook.ts`): a dark metal pole lit by the rocket's sky and one cloth
 * plane whose vertices sway in the vertex shader. Two draws, one shared canvas texture for the tag. `pose` stands it beside the
 * rocket and raises it with `hoist` (0..1); `hide` takes it down.
 */
const HALF = GRID.size / 2;
const TEX_W = 256, TEX_H = 156;
const CLOTH_TOP = FLAG.poleH - 0.12;

const CLOTH_VERTEX = /* glsl */`
  uniform float uTime, uAmp, uOmega, uLag, uW;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    float u = position.x / uW;
    float ph = uOmega * uTime - uLag * u;
    vec3 p = position;
    p.z += uAmp * u * sin(ph);
    vShade = 0.86 + 0.3 * u * cos(ph);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const CLOTH_FRAGMENT = /* glsl */`
  uniform sampler2D uMap;
  uniform float uMirror;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vec2 uv = vec2(uMirror > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y);
    vec4 c = texture2D(uMap, uv);
    gl_FragColor = vec4(c.rgb * vShade, 1.0);
    #include <colorspace_fragment>
  }`;

/** The cloth as a picture: the metal (or navy), a hard stripe along the top edge, the tag across it in the game font. */
function clothPicture(clan: FlagClan): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const look = clothLook(clan.tier);
  g.fillStyle = look.cloth;
  g.fillRect(0, 0, TEX_W, TEX_H);
  g.fillStyle = look.stripe;
  g.fillRect(0, 0, TEX_W, 14);
  g.fillRect(0, TEX_H - 6, TEX_W, 6);
  const text = `[${clan.tag}]`;
  let size = 76;
  g.font = `700 ${String(size)}px Saira, system-ui, sans-serif`;
  while (g.measureText(text).width > TEX_W - 28 && size > 24) { size -= 4; g.font = `700 ${String(size)}px Saira, system-ui, sans-serif`; }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = look.ink;
  g.fillText(text, TEX_W / 2, TEX_H / 2 + 6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export interface ClanFlagHandle { group: THREE.Group; pose: (rocket: { x: number; y: number }, hoist: number, seconds: number) => void; hide: () => void }

interface Built { group: THREE.Group; owned: { dispose: () => void }[]; uniforms: { uTime: { value: number }; uMirror: { value: number } } | null; cloth: THREE.Mesh | null }

export function useClanFlag(clan: FlagClan | null, sky: THREE.Texture): ClanFlagHandle {
  const tag = clan?.tag ?? null;
  const tier = clan?.tier ?? null;
  const built = useMemo((): Built => {
    const group = new THREE.Group();
    group.visible = false;
    if (tag === null) return { group, owned: [], uniforms: null, cloth: null };
    const owned: { dispose: () => void }[] = [];
    const pole = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, FLAG.poleH, 0.13).translate(0, FLAG.poleH / 2, 0),
      new THREE.MeshStandardMaterial({ color: '#1c2229', metalness: 0.65, roughness: 0.4, envMap: sky, envMapIntensity: 1.2 }),
    );
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.16, 8).translate(0, 0.08, 0), pole.material);
    const map = clothPicture({ tag, tier });
    const uniforms = {
      uTime: { value: 0 }, uAmp: { value: WAVE_SHADER.amp }, uOmega: { value: WAVE_SHADER.omega }, uLag: { value: WAVE_SHADER.lag / FLAG.clothW },
      uW: { value: FLAG.clothW }, uMap: { value: map }, uMirror: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({ vertexShader: CLOTH_VERTEX, fragmentShader: CLOTH_FRAGMENT, uniforms, side: THREE.DoubleSide, toneMapped: false });
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(FLAG.clothW, FLAG.clothH, 12, 4).translate(FLAG.clothW / 2, -FLAG.clothH / 2, 0), material);
    cloth.position.set(0.06, CLOTH_TOP, 0);
    for (const m of [pole, foot, cloth]) { m.frustumCulled = false; m.raycast = () => undefined; m.renderOrder = ORDER; group.add(m); }
    owned.push(pole.geometry, foot.geometry, pole.material, material, cloth.geometry);
    if (map) owned.push(map);
    return { group, owned, uniforms, cloth };
  }, [tag, tier, sky]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);

  return useMemo(() => ({
    group: built.group,
    pose: (rocket, hoist, seconds) => {
      const { uniforms, cloth } = built;
      if (!uniforms || !cloth || hoist <= 0) { built.group.visible = false; return; }
      const spot = flagSpot(rocket);
      const facing = clothFacing(spot.along);
      built.group.visible = true;
      built.group.position.set(spot.pole.x - HALF, 0.05, spot.pole.y - HALF);
      built.group.rotation.y = facing.yaw;
      built.group.scale.set(1, hoist, 1);
      uniforms.uMirror.value = facing.mirrored ? 1 : 0;
      uniforms.uTime.value = seconds;
    },
    hide: () => { built.group.visible = false; },
  }), [built]);
}
