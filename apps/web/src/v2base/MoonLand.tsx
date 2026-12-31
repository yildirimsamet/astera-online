import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FLAT, LAYER, WAR_GRADE, WAR_LIGHT, WAR_LIGHT_PARS, warUniforms } from './Ground.js';
import type { LandHands } from './landLife.js';
import { landFile } from './landFiles.js';
import { LandLife } from './LandLife.js';
import { paintedMaterial, picture } from './landPaint.js';
import { LAND, LAND_LINES, LAND_ROCKS, landUv, parseLand, type MoonLand as LandData } from './moonLand.js';
import { GROUND_HALF, NEAR_FADE } from './terrain.js';
import { isMesh, meshopt } from './useKitMesh.js';

/**
 * THE LAND ROUND THE BASE (owner 2026-12-25), drawn: one mesh wearing one picture that already holds the sun, the
 * shadows and the sky's light (`tools/moonbase/land.py`), what stands on it lit by the scene as the buildings are. VFX
 * brief: what, the navy grounds where fleets land, a sunken road and four small sites among cut blue bluffs; asset, our
 * own relief, paint and models, made to the buildings' chunky bevelled look; why, base, battlefield and buildings read
 * as one place, and ships stand out on the ground they fight over.
 */
/** How bright the picture stands under the scene's exposure, and how the far land falls back behind the base. */
const SHOWN = { value: 0.36, far: 0.78, from: 60, to: 118 } as const;

/** Its own loader: fiber keeps one loader a class, so asking the plain file loader for bytes would change every other file's reading. */
class LandLoader extends THREE.Loader<LandData> {
  override load(url: string, onLoad: (land: LandData) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void): void {
    const file = new THREE.FileLoader(this.manager);
    file.setResponseType('arraybuffer');
    file.load(url, (data) => {
      try { onLoad(parseLand(data as ArrayBuffer)); } catch (e) { onError?.(e); }
    }, onProgress, onError);
  }
}

/** `still`: over a battle nobody drives and nothing answers the finger. */
export function MoonLand({ still, toys }: { still: boolean; toys: Ref<LandHands> }) {
  const land = useLoader(LandLoader, landFile('land.bin'));
  return (
    <>
      <Relief land={land} battle={still} />
      <Rocks land={land} />
      <LandLife land={land} still={still} ref={toys} />
    </>
  );
}

function reliefGeometry(land: LandData): THREE.BufferGeometry {
  // The plain runs on past the last line to the horizon (owner 2026-12-09).
  const lines = [-GROUND_HALF, ...LAND_LINES, GROUND_HALF], n = lines.length, inner = LAND_LINES.length;
  const position = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
  const index = new Uint32Array((n - 1) * (n - 1) * 6);
  let q = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j, x = lines[j]!, z = lines[i]!;
    const h = land.heights[Math.min(inner - 1, Math.max(0, i - 1)) * inner + Math.min(inner - 1, Math.max(0, j - 1))]!;
    position.set([x, h, z], k * 3);
    uv.set([landUv(x), 1 - landUv(z)], k * 2);
    if (i === n - 1 || j === n - 1) continue;
    index.set([k, k + n, k + 1, k + 1, k + n, k + n + 1], q);
    q += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

/**
 * THE GROUND OF A BATTLE (owner 2026-12-31: between the flat picture it was and a sharp, stony one): the land's picture is
 * 12 pixels a tile and a battle looks at it from twice as near, so soft swells and worn craters (`relief.webp`) are lit
 * over it from the scene's sun side, and what bursts lights them too. `field` and `siege`: how much of that light and
 * shade shows under each camera. The ground is a little brighter where the eye rests and darker at the picture's edges.
 */
const RELIEF = { tiles: 21, wide: 37, field: 0.5, siege: 0.3, middle: 1.22, edge: 0.78 } as const;
const RELIEF_PARS = /* glsl */`
      uniform sampler2D uRelief;
      varying vec3 vSeen;`;
/** Only on open ground: not on the sunken road or the deck. Leaves which way the ground faces in `up`. */
const RELIEF_LIGHT = /* glsl */`
        vec3 near = texture2D(uRelief, vAt.xz / ${RELIEF.tiles.toFixed(1)}).rgb;
        vec3 broad = texture2D(uRelief, mat2(0.8, 0.6, -0.6, 0.8) * vAt.xz / ${RELIEF.wide.toFixed(1)}).rgb;
        float open = smoothstep(${(LAND.wall + 0.4).toFixed(1)}, ${(LAND.wall + 2).toFixed(1)}, away);
        vec2 slope = ((near.xy - 0.5) + (broad.xy - 0.5) * 0.8) * 1.5 * open;
        up = normalize(vec3(slope.x, 1.0, slope.y));
        float sun = dot(up, normalize(vec3(-0.62, 0.55, 0.56))) / 0.55;
        col *= mix(1.0, clamp(sun, 0.35, 1.8), mix(${RELIEF.siege.toFixed(2)}, ${RELIEF.field.toFixed(2)}, war)) * mix(1.0, 0.92 + 0.16 * near.z, open);
        vec2 off = (vSeen.xy / vSeen.z - vec2(0.0, 0.12)) * vec2(0.4, 0.5);
        col *= mix(1.0, mix(${RELIEF.middle.toFixed(2)}, ${RELIEF.edge.toFixed(2)}, smoothstep(0.05, 0.62, length(off))), war);`;

/** The picture as it is, a little darker the farther it lies from the base, under the battle's grade and flashes; over a battle with its `relief`. */
function litMaterial(picture: THREE.Texture, relief: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLit: { value: picture }, ...(relief ? { uRelief: { value: relief } } : {}), ...warUniforms() },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vAt;
      varying vec3 vSeen;
      void main() {
        vUv = uv;
        vec4 at = modelMatrix * vec4(position, 1.0);
        vAt = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
        vSeen = gl_Position.xyw;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uLit;
      varying vec2 vUv;
      varying vec3 vAt;
      ${WAR_LIGHT_PARS}
      ${relief ? RELIEF_PARS : ''}
      void main() {
        vec3 col = texture2D(uLit, vUv).rgb;
        float away = max(abs(vAt.x), abs(vAt.z));
        col *= mix(${SHOWN.value.toFixed(3)}, ${(SHOWN.value * SHOWN.far).toFixed(3)}, smoothstep(${SHOWN.from.toFixed(1)}, ${SHOWN.to.toFixed(1)}, away));
        // The plain past its last bluffs falls into the dark.
        col *= 1.0 - 0.6 * smoothstep(110.0, 190.0, away);
        ${WAR_GRADE}
        vec3 up = vec3(0.0, 1.0, 0.0);
        ${relief ? RELIEF_LIGHT : ''}
        vec3 shone = vec3(0.0);
        ${WAR_LIGHT('vAt', 'up')}
        gl_FragColor = vec4(col + shone, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function Relief({ land, battle }: { land: LandData; battle: boolean }) {
  const [lit, relief] = useLoader(THREE.TextureLoader, battle ? [landFile('land.webp'), landFile('relief.webp')] : [landFile('land.webp')]);
  const geometry = useMemo(() => reliefGeometry(land), [land]);
  const material = useMemo(() => litMaterial(
    picture(lit!, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }),
    relief ? picture(relief, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }) : null,
  ), [lit, relief]);
  useLayoutEffect(() => () => { geometry.dispose(); }, [geometry]);
  useLayoutEffect(() => () => {
    for (const name of ['uLit', 'uRelief']) (material.uniforms[name]?.value as THREE.Texture | undefined)?.dispose();
    material.dispose();
  }, [material]);
  return <mesh geometry={geometry} material={material} renderOrder={LAYER.ground} frustumCulled={false} raycast={() => undefined} />;
}

/** Cut stones, the grounds' borders and beacons, each kind one draw; one in a hill's shadow is dark as the ground there is. */
function Rocks({ land }: { land: LandData }) {
  const gltf = useLoader(GLTFLoader, landFile('rocks.glb'), meshopt);
  const paint = useLoader(THREE.TextureLoader, landFile('rocks.webp'));
  const camera = useThree((s) => s.camera);
  const reach = useMemo(() => ({ value: 100 }), []);
  const { draws, material } = useMemo(() => {
    const m = paintedMaterial(paint);
    thinNear(m, reach);
    gltf.scene.updateMatrixWorld(true);
    const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
    const out: THREE.InstancedMesh[] = [];
    LAND_ROCKS.forEach(({ node }, kind) => {
      const rocks = land.rocks.filter((r) => r.kind === kind);
      gltf.scene.getObjectByName(node)?.traverse((part) => {
        if (!isMesh(part)) return;
        const im = new THREE.InstancedMesh(part.geometry, m, rocks.length);
        rocks.forEach((r, k) => {
          place.compose(at.set(r.x, r.y, r.z), turn.setFromAxisAngle(up, r.yaw), size.setScalar(r.scale)).multiply(part.matrixWorld);
          im.setMatrixAt(k, place);
          const lit = 0.55 + 0.45 * r.lit;
          im.setColorAt(k, tint.setRGB(lit, lit, lit * (1.08 - 0.08 * r.lit)));
        });
        im.raycast = () => undefined;
        im.renderOrder = LAYER.stands;
        im.computeBoundingSphere();
        out.push(im);
      });
    });
    return { draws: out, material: m };
  }, [gltf, paint, land, reach]);
  useLayoutEffect(() => () => {
    for (const im of draws) im.dispose();
    material.map?.dispose();
    material.dispose();
  }, [draws, material]);
  // How far the eye is from the ground it looks at: the near rocks thin within a share of that.
  useFrame(() => {
    const down = -FORWARD.set(0, 0, -1).applyQuaternion(camera.quaternion).y;
    reach.value = camera.position.y / Math.max(1e-3, down);
  });
  return <>{draws.map((im) => <primitive key={im.uuid} object={im} />)}</>;
}

const FORWARD = new THREE.Vector3();
/** Ordered 4×4 thresholds: a thinning rock drops whole pixels in a fine even pattern, no blending, no sorting. */
const BAYER = '0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.';

/** A land material that leaves out the pixels of a rock close in front of the eye (`nearFade`, screen-door dither). */
function thinNear(material: THREE.Material, reach: { value: number }): void {
  const painted = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    painted(shader, renderer);
    shader.uniforms.uReach = reach;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNearAt;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nearAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          nearAt = instanceMatrix * nearAt;
        #endif
        vNearAt = (modelMatrix * nearAt).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uReach;\nvarying vec3 vNearAt;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float nearT = clamp((distance(vNearAt, cameraPosition) / uReach - ${NEAR_FADE.from.toFixed(2)}) / ${(NEAR_FADE.to - NEAR_FADE.from).toFixed(2)}, 0.0, 1.0);
        float nearK = nearT * nearT * (3.0 - 2.0 * nearT);
        if (nearK < 1.0) {
          const float BAYER[16] = float[16](${BAYER});
          ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
          if (nearK < (BAYER[q.x + q.y * 4] + 0.5) / 16.0) discard;
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(1.0, ${SHOWN.far.toFixed(2)}, smoothstep(${SHOWN.from.toFixed(1)}, ${SHOWN.to.toFixed(1)}, max(abs(vNearAt.x), abs(vNearAt.z))));`);
  };
  material.customProgramCacheKey = () => 'moon-rock';
}

/** The deck's top: one picture of calm cast plates (`tools/moonbase/floor.py`), under everything built on it. */
export function DeckFloor() {
  const source = useLoader(THREE.TextureLoader, landFile('floor.webp'));
  const gl = useThree((s) => s.gl);
  const material = useMemo(() => {
    const map = picture(source, { colorSpace: THREE.SRGBColorSpace, anisotropy: gl.capabilities.getMaxAnisotropy() });
    // It alone of what lies flat reads depth: the bridges' rails and the corner posts stand up before its edge.
    const m = new THREE.MeshLambertMaterial({ map, ...FLAT, toneMapped: true, blending: THREE.NoBlending, depthTest: true });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, warUniforms());
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${WAR_LIGHT_PARS}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 col = diffuseColor.rgb;
          ${WAR_GRADE}
          diffuseColor.rgb = col;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 shone = vec3(0.0);
          ${WAR_LIGHT('vAt', 'vec3(0.0, 1.0, 0.0)')}
          totalEmissiveRadiance += shone;`);
    };
    return m;
  }, [source, gl]);
  useLayoutEffect(() => () => { material.map?.dispose(); material.dispose(); }, [material]);
  return (
    <mesh receiveShadow renderOrder={LAYER.plates} rotation-x={-Math.PI / 2} material={material} raycast={() => undefined}>
      <planeGeometry args={[LAND.deck * 2, LAND.deck * 2]} />
    </mesh>
  );
}
