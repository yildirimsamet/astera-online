import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { GROUNDS } from './spriteArt.generated.js';
import { PAINTED_SEEN } from './cameraView.js';
import { TERRAIN_HALF, edgeLamps, rimFade } from './terrain.js';

/**
 * THE MOON'S GROUND, AND WHAT LIES FLAT ON IT. Nothing flat reads or writes depth: it is drawn first,
 * in `LAYER` order, and everything that stands is drawn after it. (Two planes a hair apart fought
 * over the same depth on a phone and the land flashed while it moved: owner's video, 2026-12-03.)
 */
export const LAYER = { ground: -100, plates: -95, worn: -90, mark: -80, slab: -70, grid: -60, reach: -50, foot: -40, shade: -30 } as const;

/** A flat mark: blended, in the first queue, without depth. */
export const FLAT = {
  transparent: false, depthTest: false, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
} as const;

const DUST = '/assets/v2base/art/GROUND_WILD.webp';
const MINERALS = '/assets/v2base/art/GROUND_MINERAL.webp';
/** Tiles one picture of the dust covers. */
const DUST_SPAN = 16;
/** The battle grade: grey this much, pull the patches this far to the map's mean (linear), keep this much of the value. */
const BATTLE_GRADE = { desaturate: 0.6, mean: 0.067, flatten: 0.55, value: 0.44 } as const;

/**
 * The land: the mineral map under the repeated dust, one draw. On a battle's field (the camera turned square on to it,
 * `PAINTED_SEEN` gone) it takes the battle grade (savaş kalbi §10.4-1): what happens, the fleets meet and the ground
 * becomes the stage, not a subject; asset, the owner's own ground art, only graded in the shader; why, GF-15's value
 * order (threat > ship > state > hit > ground): darker, greyer, its patches flatter, so hulls and fire read on it.
 */
export function GroundPlane() {
  const source = useLoader(THREE.TextureLoader, DUST);
  const minerals = useLoader(THREE.TextureLoader, MINERALS);
  const gl = useThree((s) => s.gl);
  const material = useMemo(() => {
    const dust = source.clone();
    dust.wrapS = dust.wrapT = THREE.RepeatWrapping;
    dust.anisotropy = gl.capabilities.getMaxAnisotropy();
    dust.needsUpdate = true;
    const map = minerals.clone();
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
    const m = new THREE.MeshLambertMaterial({ map, depthWrite: false, depthTest: false });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uDust = { value: dust };
      shader.uniforms.uSeen = PAINTED_SEEN;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uDust;\nuniform float uSeen;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 dustUv = vMapUv * ${((TERRAIN_HALF * 2) / DUST_SPAN).toFixed(3)};
          float dust = texture2D(uDust, dustUv).g * 0.7 + texture2D(uDust, dustUv * 0.37 + 0.3).g * 0.3;
          float war = 1.0 - uSeen;
          diffuseColor.rgb *= 1.0 + (dust - 0.5) * mix(1.5, 0.9, war);
          float lum = max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
          vec3 grey = mix(diffuseColor.rgb, vec3(lum), ${BATTLE_GRADE.desaturate.toFixed(2)} * war);
          float even = mix(lum, ${BATTLE_GRADE.mean.toFixed(3)}, ${BATTLE_GRADE.flatten.toFixed(2)} * war);
          diffuseColor.rgb = grey * (even / lum) * mix(1.0, ${BATTLE_GRADE.value.toFixed(2)}, war);`);
    };
    return m;
  }, [source, minerals, gl]);
  useLayoutEffect(() => () => { material.map?.dispose(); material.dispose(); }, [material]);
  return (
    <mesh receiveShadow renderOrder={LAYER.ground} rotation-x={-Math.PI / 2} material={material} raycast={() => undefined}>
      <planeGeometry args={[TERRAIN_HALF * 2, TERRAIN_HALF * 2]} />
    </mesh>
  );
}

/**
 * THE LEVELLED FIELD (owner's reference, 2026-12-03: an old base floor, square plates half under the
 * dust): plates of 2 to 6 tiles laid edge to edge, each a shade apart, their seams dark with a lit lip.
 * One flat quad over the field; the dust shows through.
 */
const PLATE_PX = 24;
function platesTexture(): THREE.CanvasTexture {
  const n = GRID.size;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n * PLATE_PX;
  const g = canvas.getContext('2d');
  if (g) {
    const taken = new Uint8Array(n * n);
    let seed = 11;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (taken[y * n + x]) continue;
      let w = 2 + Math.floor(rand() * 5);
      let h = 2 + Math.floor(rand() * 5);
      while (w > 1 && [...Array(w).keys()].some((i) => x + i >= n || taken[y * n + x + i])) w--;
      while (h > 1 && y + h > n) h--;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken[(y + j) * n + x + i] = 1;
      const shade = rand();
      const px = x * PLATE_PX, py = y * PLATE_PX, pw = w * PLATE_PX, ph = h * PLATE_PX;
      g.fillStyle = shade < 0.5 ? `rgba(20, 14, 10, ${(0.05 + shade * 0.12).toFixed(3)})` : `rgba(255, 238, 214, ${((shade - 0.5) * 0.1).toFixed(3)})`;
      g.fillRect(px, py, pw, ph);
      // A seam: dark on the far edges, a lit lip on the near ones (the sun is upper left).
      g.fillStyle = 'rgba(12, 8, 6, 0.42)';
      g.fillRect(px, py, pw, 2);
      g.fillRect(px, py, 2, ph);
      g.fillStyle = 'rgba(255, 236, 210, 0.10)';
      g.fillRect(px, py + 2, pw, 1);
      g.fillRect(px + 2, py, 1, ph);
      // Now and then a bolt at the corners, and a scuff.
      if (rand() < 0.5) {
        g.fillStyle = 'rgba(10, 8, 6, 0.35)';
        for (const [cx, cy] of [[px + 6, py + 6], [px + pw - 6, py + 6], [px + 6, py + ph - 6], [px + pw - 6, py + ph - 6]] as const) g.fillRect(cx - 1, cy - 1, 3, 3);
      }
      if (rand() < 0.35) {
        g.strokeStyle = 'rgba(16, 10, 6, 0.18)';
        g.lineWidth = 1;
        g.beginPath();
        const sx = px + rand() * pw, sy = py + rand() * ph;
        g.moveTo(sx, sy);
        g.lineTo(sx + (rand() - 0.5) * PLATE_PX * 2, sy + (rand() - 0.5) * PLATE_PX * 2);
        g.stroke();
      }
    }
    // The plates fade into the dust at the field's rim.
    const img = g.getImageData(0, 0, canvas.width, canvas.height);
    paintFade(img, 0.9, 1.25, (o, k) => { img.data[o + 3] = img.data[o + 3]! * k; });
    g.putImageData(img, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The field's floor: the painted one once it is made (`GROUND_FIELD`), else the drawn plates. */
export function FieldPlates() {
  return GROUNDS.includes('GROUND_FIELD') ? <PaintedField /> : <DrawnPlates />;
}

/** Tiles one picture of the painted floor covers (mirrored at its edges, so no seam shows). */
const FIELD_SPAN = 14;
const FIELD_ART = '/assets/v2base/art/GROUND_FIELD.webp';

/** Each pixel of `img` told how much of the floor shows there (`rimFade`, from the picture's middle). */
function paintFade(img: ImageData, inner: number, outer: number, put: (offset: number, shown: number) => void): void {
  const { width, height } = img;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) put((y * width + x) * 4, rimFade(((x + 0.5) / width) * 2 - 1, ((y + 0.5) / height) * 2 - 1, inner, outer));
  }
}

/** Opaque over the field and its corners, gone a few tiles past it: the painted floor melts into the dust. */
function fieldFade(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  if (g) {
    const img = g.createImageData(256, 256);
    paintFade(img, 0.88, 1, (o, k) => { img.data[o] = img.data[o + 1] = img.data[o + 2] = k * 255; img.data[o + 3] = 255; });
    g.putImageData(img, 0, 0);
  }
  return new THREE.CanvasTexture(canvas);
}

function PaintedField() {
  const source = useLoader(THREE.TextureLoader, FIELD_ART);
  const size = GRID.size + 12;
  const [map, fade] = useMemo(() => {
    const t = source.clone();
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(size / FIELD_SPAN, size / FIELD_SPAN);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return [t, fieldFade()];
  }, [source, size]);
  useLayoutEffect(() => () => { map.dispose(); fade.dispose(); }, [map, fade]);
  return (
    <mesh renderOrder={LAYER.plates} rotation-x={-Math.PI / 2} raycast={() => undefined}>
      <planeGeometry args={[size, size]} />
      <meshLambertMaterial map={map} alphaMap={fade} {...FLAT} />
    </mesh>
  );
}

function DrawnPlates() {
  const texture = useMemo(platesTexture, []);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  return (
    <mesh renderOrder={LAYER.plates} rotation-x={-Math.PI / 2} raycast={() => undefined}>
      <planeGeometry args={[GRID.size + 6, GRID.size + 6]} />
      <meshBasicMaterial map={texture} {...FLAT} />
    </mesh>
  );
}

/**
 * THE EDGE LAMPS. VFX brief: in the world, landing lamps are let into the floor on the outline of the land that can
 * be built on, and a pulse runs round them; drawn by hand (a hard-edged dash, no library picture is this plain, no
 * halo); they say where the base ends and that its power is on.
 */
export function EdgeLamps() {
  const lamps = useMemo(edgeLamps, []);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.62, 0.11).rotateX(-Math.PI / 2);
    g.setAttribute('aTurn', new THREE.InstancedBufferAttribute(new Float32Array(lamps.map((l) => Math.atan2(l.z, l.x) / (Math.PI * 2) + 0.5)), 1));
    return g;
  }, [lamps]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    ...FLAT, uniforms: { uTime: { value: 0 }, uLamp: { value: new THREE.Color('#28c8f0') } },
    vertexShader: /* glsl */`
      attribute float aTurn;
      varying float vTurn;
      void main() { vTurn = aTurn; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uLamp;
      varying float vTurn;
      void main() {
        float behind = fract(uTime * 0.08 - vTurn);
        float lit = 0.42 + 0.58 * smoothstep(0.0, 0.02, behind) * (1.0 - smoothstep(0.03, 0.14, behind));
        gl_FragColor = vec4(uLamp * lit, 0.9);
        #include <colorspace_fragment>
      }`,
  }), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    lamps.forEach((l, i) => ref.current?.setMatrixAt(i, m.makeRotationY(l.along === 'x' ? 0 : Math.PI / 2).setPosition(l.x, 0, l.z)));
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [lamps]);
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock }) => { material.uniforms.uTime!.value = clock.elapsedTime; });
  return <instancedMesh ref={ref} args={[geometry, material, lamps.length]} renderOrder={LAYER.mark} frustumCulled={false} raycast={() => undefined} />;
}
