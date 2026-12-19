import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { GROUNDS } from './spriteArt.generated.js';
import { BASE_GRADE } from './cameraView.js';
import { BATTLE_LIGHT, LIGHT_SLOTS } from './battleLight.js';
import { CAMERA_FAR, GROUND_HALF, edgeLamps, groundZones, rimFade, skyStars, type Zone } from './terrain.js';

/**
 * THE MOON'S GROUND, AND WHAT LIES FLAT ON IT. Nothing flat reads or writes depth: it is drawn first,
 * in `LAYER` order, and everything that stands is drawn after it. (Two planes a hair apart fought
 * over the same depth on a phone and the land flashed while it moved: owner's video, 2026-12-03.)
 */
export const LAYER = { sky: -110, ground: -100, plates: -95, worn: -90, mark: -80, slab: -70, grid: -60, reach: -50, foot: -40, shade: -30 } as const;

/** A flat mark: blended, in the first queue, without depth. */
export const FLAT = {
  transparent: false, depthTest: false, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
} as const;

const GROUND = '/assets/v2base/ground/';
/**
 * Metres one picture covers: the two dust plains (laid at different sizes and turns and mixed, so neither's repeat
 * shows), the base's ground, the battle deck (3 × 3 calm plates of 8 m, so they line up with the tiles; owner 2026-12-17:
 * nothing painted on it under the fight, tools/v2-deck.py).
 */
const SPAN = { wild: 41, wild2: 57, build: 24, deck: 24 } as const;
/** The battle grade (savaş kalbi §10.4-1): grey this much, keep this much of the value. */
const BATTLE_GRADE = { desaturate: 0.4, value: 0.62 } as const;

/**
 * The land (savaş kalbi §12 Z2; owner 2026-12-08: the whole base goes 3D): three real materials laid by zone in one
 * draw, each with its normal map, so the ground reads the same from the isometric camera and from the battle's square-on
 * one. A calm dust plain everywhere (two pictures mixed so neither repeats), precast slabs over the buildable square, a
 * steel landing deck on each battlefield, each pad with a dark lip at its edge. Detail is large on purpose: pebbles
 * shimmered at phone zoom (owner 2026-12-08: "çamur gibi, karıncalı").
 * VFX brief: what, a planet's wind-swept dust, a colony's poured pad, bolted deck plates where fleets land; asset, the
 * owner's generated ground art (assets/source/ground, tools/v2-ground.py); why, real materials under one sun read as
 * a place and stay under the ships in value. On a battle's field (`BASE_GRADE` gone: its steep look) it takes the battle grade.
 */
export function GroundPlane() {
  const files = ['wild', 'wild-n', 'wild2', 'wild2-n', 'build', 'build-n', 'deck', 'deck-n'].map((n) => `${GROUND}${n}.webp`);
  const [wild, wildN, wild2, wild2N, build, buildN, deck, deckN] = useLoader(THREE.TextureLoader, files);
  const gl = useThree((s) => s.gl);
  const material = useMemo(() => {
    const prep = (t: THREE.Texture | undefined, color: boolean): THREE.Texture => {
      const c = (t ?? new THREE.Texture()).clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.anisotropy = gl.capabilities.getMaxAnisotropy();
      c.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      c.needsUpdate = true;
      return c;
    };
    const t = { wild: prep(wild, true), wildN: prep(wildN, false), wild2: prep(wild2, true), wild2N: prep(wild2N, false), build: prep(build, true), buildN: prep(buildN, false), deck: prep(deck, true), deckN: prep(deckN, false) };
    // The plain runs on to the horizon (owner 2026-12-09: a true 3D camera can look out low over it).
    const H = GROUND_HALF;
    // Zones in the plane's own metres (u = x + H, v = H − z), as vec4(u0, v0, u1, v1).
    const zone = (z: Zone) => new THREE.Vector4(z.x0 + H, H - z.z1, z.x1 + H, H - z.z0);
    const { base, fields } = groundZones();
    const m = new THREE.MeshLambertMaterial({ map: t.wild, normalMap: t.wildN, depthWrite: false, depthTest: false });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uWild: { value: t.wild }, uWildN: { value: t.wildN }, uWild2: { value: t.wild2 }, uWild2N: { value: t.wild2N }, uBuild: { value: t.build }, uBuildN: { value: t.buildN },
        uDeck: { value: t.deck }, uDeckN: { value: t.deckN }, uSeen: BASE_GRADE,
        uLightAt: BATTLE_LIGHT.at, uLightColor: BATTLE_LIGHT.color, uLights: BATTLE_LIGHT.count,
        uBase: { value: zone(base) }, uFields: { value: fields.map(zone) },
      });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uWild, uWildN, uWild2, uWild2N, uBuild, uBuildN, uDeck, uDeckN;
          uniform float uSeen;
          uniform vec4 uLightAt[${String(LIGHT_SLOTS)}];
          uniform vec3 uLightColor[${String(LIGHT_SLOTS)}];
          uniform int uLights;
          uniform vec4 uBase;
          uniform vec4 uFields[${String(fields.length)}];
          float zoneEdge(vec2 p, vec4 r) {
            vec2 q = max(r.xy - p, p - r.zw);
            return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
          }`)
        .replace('#include <map_fragment>', `
          vec2 P = vMapUv * ${(H * 2).toFixed(1)};
          vec2 wUv = P / ${SPAN.wild.toFixed(1)};
          vec2 w2Uv = mat2(0.8, -0.6, 0.6, 0.8) * P / ${SPAN.wild2.toFixed(1)};
          // Which plain shows where: a wide, slow pattern of the second plain's own brightness, far larger than either picture.
          float which = smoothstep(0.035, 0.07, dot(texture2D(uWild2, mat2(0.6, 0.8, -0.8, 0.6) * P / 233.0).rgb, vec3(0.2126, 0.7152, 0.0722)));
          vec3 col = mix(texture2D(uWild, wUv).rgb, texture2D(uWild2, w2Uv).rgb, which);
          vec3 nrm = mix(texture2D(uWildN, wUv).rgb, texture2D(uWild2N, w2Uv).rgb, which);
          float lip = 0.0;
          float b = zoneEdge(P, uBase);
          float onBase = 1.0 - smoothstep(-0.04, 0.04, b);
          vec2 bUv = (P - uBase.xy) / ${SPAN.build.toFixed(1)};
          col = mix(col, texture2D(uBuild, bUv).rgb, onBase);
          nrm = mix(nrm, texture2D(uBuildN, bUv).rgb, onBase);
          lip = max(lip, (1.0 - smoothstep(0.0, 0.45, b)) * step(0.0, b));
          for (int i = 0; i < ${String(fields.length)}; i++) {
            float d = zoneEdge(P, uFields[i]);
            float onDeck = 1.0 - smoothstep(-0.04, 0.04, d);
            vec2 dUv = (P - uFields[i].xy) / ${SPAN.deck.toFixed(1)};
            col = mix(col, texture2D(uDeck, dUv).rgb, onDeck);
            nrm = mix(nrm, texture2D(uDeckN, dUv).rgb, onDeck);
            lip = max(lip, (1.0 - smoothstep(0.0, 0.45, d)) * step(0.0, d));
          }
          col *= 1.0 - lip * 0.55;
          float war = 1.0 - clamp(uSeen, 0.0, 1.0);
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, vec3(lum), ${BATTLE_GRADE.desaturate.toFixed(2)} * war) * mix(1.0, ${BATTLE_GRADE.value.toFixed(2)}, war);
          diffuseColor.rgb *= col;`)
        .replace('#include <normal_fragment_maps>', `
          vec3 mapN = nrm * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);`)
        // A battle's flashes (battleLight.ts, review D2): they light the ground's own colour, from where they burst, so
        // the plates' raised edges catch the light and their seams stay dark. Nothing lit: the loop does not run.
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 wHere = vec3(P.x - ${H.toFixed(1)}, 0.0, ${H.toFixed(1)} - P.y);
          for (int i = 0; i < ${String(LIGHT_SLOTS)}; i++) {
            if (i >= uLights) break;
            vec3 toLight = uLightAt[i].xyz - wHere;
            float fall = 1.0 - smoothstep(0.0, uLightAt[i].w, length(toLight.xz));
            float face = max(dot(normal, normalize((viewMatrix * vec4(toLight, 0.0)).xyz)), 0.0);
            totalEmissiveRadiance += (col * 6.0 + 0.03) * uLightColor[i] * fall * fall * (0.35 + 0.65 * face);
          }`);
    };
    return m;
  }, [wild, wildN, wild2, wild2N, build, buildN, deck, deckN, gl]);
  useLayoutEffect(() => () => { material.dispose(); }, [material]);
  return (
    <mesh receiveShadow renderOrder={LAYER.ground} rotation-x={-Math.PI / 2} material={material} raycast={() => undefined}>
      <planeGeometry args={[GROUND_HALF * 2, GROUND_HALF * 2]} />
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
/**
 * The black sky of an airless moon and its stars, seen when the eye looks out low (owner 2026-12-09): points a pixel or
 * two across, as far as the camera sees, riding with the eye so they never come nearer; the ground draws over them.
 */
export function SkyStars() {
  const camera = useThree((s) => s.camera);
  const ref = useRef<THREE.Points>(null);
  const [geometry, material] = useMemo(() => {
    const stars = skyStars(), far = CAMERA_FAR * 0.9;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(stars.flatMap((s) => [s.x * far, s.y * far, s.z * far]), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(stars.flatMap((s) => [s.light, s.light, s.light * 1.04]), 3));
    return [g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, depthTest: false, fog: false })];
  }, []);
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(() => { ref.current?.position.copy(camera.position); });
  return <points ref={ref} geometry={geometry} material={material} renderOrder={LAYER.sky} frustumCulled={false} raycast={() => undefined} />;
}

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
