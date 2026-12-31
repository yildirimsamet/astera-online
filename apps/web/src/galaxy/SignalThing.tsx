import { useLoader, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SignalLook } from '../lib/baseSignal.js';
import { bakeLight, bakeSky } from '../v2base/bakedLight.js';
import { isMesh, meshopt } from '../v2base/useKitMesh.js';
import { screenDisc, standInFront, stepAside } from './inFront.js';
import { useModelScale } from './modelScale.js';
import { SIGNAL_SIZE, signalSizes } from './signalSizes.js';
import { SkinAssetBoundary } from './SkinAssetBoundary.js';
import { tagHeight, tagLook, tagTall } from './tagSize.js';
import { wasTap } from './tap.js';
import { useVisualFrame } from './visualFrame.js';

/*
  VFX brief (a signal in the galaxy, design audit 2026-12-30, redrawn 2026-12-31):
  - What is there: something left behind, turning slowly with nobody aboard. Its lamps blink, and with every second blink its
    sender is heard: two thin rings of the dish's own echo run out from it and are gone. Then it is quiet again.
  - From the library: Synty's container, gas canister and broken ship, in the game's worn metal (`tools/v2-signal-things.py`);
    the echo is a radar's line, broken in three, no light and no haze.
  - Why it tells this event: something out there is calling, and nobody has gone to look. It tells no more than the radar knows.
*/
const THINGS = '/assets/v2base/signals/things.glb';
/** The broken ship is long and thin: at the others' length it was a splinter. */
const BULK: Record<SignalLook, number> = { ECHO: 1, CARGO: 1.1, FUEL: 1, WRECK: 1.55 };
/** A lamp is lit for this part of every `BLINK_S` seconds. */
const BLINK_S = 1.7;
const LIT = 0.14;
/** The echo's lines take the kit's colour for what it is: the dish's own while it is unknown (`tokens.css`). */
const LINES: Record<SignalLook | 'NONE', string> = { ECHO: '#2ee6c8', CARGO: '#ffcc4d', FUEL: '#a8ea4c', WRECK: '#b4c0da', NONE: '#5d6a86' };
/** Among the scene's transparent things, under the hulls (999) and the tags. */
const ORDER = 998;

/**
 * Draws it at its place, as large as anything else in the galaxy: far away it is a speck in a small echo. Places its tag
 * under it in every frame. `look` null: an echo known to be empty, no thing at all.
 */
export function SignalThing({ look, id, tag, onPick }: { look: SignalLook | null; id: string; tag: RefObject<THREE.Sprite | null>; onPick: () => void }) {
  const body = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const hit = useRef<THREE.Sprite>(null);
  const echo = useRef<THREE.Group>(null);
  const model = useModelScale();
  const natural = model * SIGNAL_SIZE;
  const phase = useMemo(() => (Array.from(id).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 628) / 100, [id]);
  const place = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => () => { stepAside(id); }, [id]);
  useVisualFrame(({ camera, clock, size }) => {
    if (!body.current || !echo.current || !hit.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    const lens = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    body.current.getWorldPosition(place).applyMatrix4(camera.matrixWorldInverse);
    const unit = Math.max(0.1, -place.z) / lens;
    if (turn.current && look) {
      // It drifts about its broad side: end-on, neither the container nor the ship is one.
      const s = clock.elapsedTime;
      turn.current.rotation.set(0.3 + 0.18 * Math.sin(s * 0.21 + phase), Math.PI / 2 + 0.75 * Math.sin(s * 0.16 + phase), 0.3 + 0.14 * Math.sin(s * 0.13));
      turn.current.scale.setScalar(natural * BULK[look]);
      standInFront(id, [screenDisc(place, (natural * BULK[look]) / 2, lens, size)]);
    }
    const drawn = signalSizes(natural / unit);
    echo.current.scale.setScalar(drawn.echo * unit);
    echo.current.quaternion.copy(camera.quaternion);
    hit.current.scale.setScalar(drawn.hit * unit);
    if (!tag.current) return;
    const { px, alpha } = tagLook((tagHeight(false) * model) / unit, tagTall(false));
    tag.current.visible = alpha > 0 && place.z < 0;
    tag.current.material.opacity = alpha;
    tag.current.scale.set(px * unit * (tag.current.material.userData.aspect as number), px * unit, 1);
    tag.current.position.set(0, -(natural * 0.62 + px * 0.6 * unit), 0).applyQuaternion(camera.quaternion);
  });
  return (
    <group ref={body} name="signal-thing">
      {look && <group ref={turn}>
        {look === 'ECHO' ? <Lump /> : <SkinAssetBoundary fallback={null}><Suspense fallback={null}><Left look={look} /></Suspense></SkinAssetBoundary>}
      </group>}
      <group ref={echo}><EchoLines colour={LINES[look ?? 'NONE']} /></group>
      <sprite ref={hit} onPointerUp={(event) => { if (!wasTap()) return; event.stopPropagation(); onPick(); }}>
        <spriteMaterial transparent opacity={0} depthWrite={false} />
      </sprite>
    </group>
  );
}

const LINES_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** Two rings a call, the second close behind: a line as thick far off as near, in three arcs that turn as they run out. */
const LINES_FRAGMENT = `
uniform float uSince;
uniform float uLine;
uniform vec3 uColour;
varying vec2 vAt;
float ring(float since, float turn) {
  float p = since / ${BLINK_S.toFixed(1)};
  if (p <= 0.0 || p >= 1.0) return 0.0;
  float r = mix(0.4, 0.96, 1.0 - (1.0 - p) * (1.0 - p));
  float away = length(vAt);
  float line = 1.0 - smoothstep(uLine * 0.5, uLine * 0.5 + 1.0, abs(away - r) / fwidth(away));
  float arc = step(fract((atan(vAt.y, vAt.x) + turn + p * 0.7) / 2.0943951), 0.72);
  return line * arc * smoothstep(0.0, 0.08, p) * (1.0 - p * p);
}
void main() {
  float seen = max(ring(uSince, 0.0), 0.6 * ring(uSince - 0.32, 0.5));
  if (seen < 0.01) discard;
  gl_FragColor = vec4(uColour, seen);
}`;

function EchoLines({ colour }: { colour: string }): ReactNode {
  const dpr = useThree((s) => s.viewport.dpr);
  const built = useMemo(() => ({
    plane: new THREE.PlaneGeometry(1, 1),
    lines: new THREE.ShaderMaterial({
      vertexShader: LINES_VERTEX, fragmentShader: LINES_FRAGMENT, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uSince: { value: 0 }, uLine: { value: 1.2 }, uColour: { value: new THREE.Color(colour).convertLinearToSRGB() } },
    }),
  }), [colour]);
  useLayoutEffect(() => { built.lines.uniforms.uLine!.value = 1.2 * dpr; }, [built, dpr]);
  useLayoutEffect(() => () => { built.plane.dispose(); built.lines.dispose(); }, [built]);
  // It calls as the lamp lights, every second time.
  useVisualFrame(({ clock }) => { built.lines.uniforms.uSince!.value = clock.elapsedTime % (2 * BLINK_S); });
  return <mesh geometry={built.plane} material={built.lines} renderOrder={ORDER} raycast={() => undefined} />;
}

function Left({ look }: { look: Exclude<SignalLook, 'ECHO'> }): ReactNode {
  const gl = useThree((s) => s.gl);
  const gltf = useLoader(GLTFLoader, THINGS, meshopt);
  const built = useMemo(() => {
    const thing = gltf.scene.getObjectByName(look)?.clone(true);
    if (!thing) throw new Error(`no ${look} among the signals' models`);
    const sky = bakeLight(gl, bakeSky);
    const owned: { dispose: () => void }[] = [sky];
    const lamps: { bulb: THREE.MeshBasicMaterial; lit: THREE.Color }[] = [];
    thing.position.set(0, 0, 0);
    thing.traverse((part) => {
      if (!isMesh(part) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      if (part.material.name.startsWith('lamp')) {
        const bulb = new THREE.MeshBasicMaterial({ toneMapped: false });
        lamps.push({ bulb, lit: part.material.emissive });
        owned.push(bulb);
        part.material = bulb;
        return;
      }
      const skin = part.material.clone();
      skin.envMap = sky;
      // Worn and matt beside a hull: at the hulls' own shine a flat side burned out white.
      skin.envMapIntensity = 2.1;
      skin.metalness = 0.55;
      skin.roughness = 0.55;
      owned.push(skin);
      part.material = skin;
    });
    return { thing, lamps, owned };
  }, [gl, gltf, look]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  useVisualFrame(({ clock }) => {
    const on = (clock.elapsedTime / BLINK_S) % 1 < LIT;
    for (const { bulb, lit } of built.lamps) bulb.color.copy(lit).multiplyScalar(on ? 1.6 : 0.12);
  });
  return <primitive object={built.thing} />;
}

/**
 * An echo not made out yet: what the dish has of it so far, a rough shape in the lines of a survey, one shape for all. The
 * far side shows through, and a scan runs down it: it is being read, not lit.
 */
const SHAPE_VERTEX = `
attribute vec3 corner;
varying vec3 vCorner;
varying float vDown;
void main() {
  vCorner = corner;
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vDown = (at.y - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y) / length(modelViewMatrix[0].xyz);
  gl_Position = projectionMatrix * at;
}`;
const SHAPE_FRAGMENT = `
uniform float uTime;
uniform float uLine;
varying vec3 vCorner;
varying float vDown;
void main() {
  vec3 near = vCorner / fwidth(vCorner);
  float line = 1.0 - smoothstep(uLine * 0.5, uLine * 0.5 + 1.0, min(near.x, min(near.y, near.z)));
  float scan = 0.55 - fract(uTime / 3.4) * 1.1;
  float read = (1.0 - smoothstep(0.0, 0.16, vDown - scan)) * step(scan, vDown);
  float seen = gl_FrontFacing ? line * (0.5 + 0.5 * read) + 0.16 * read : line * 0.14;
  if (seen < 0.01) discard;
  gl_FragColor = vec4(vec3(0.18, 0.90, 0.78), seen);
}`;

function Lump(): ReactNode {
  const dpr = useThree((s) => s.viewport.dpr);
  const built = useMemo(() => {
    const shape = new THREE.IcosahedronGeometry(0.42, 1);
    const at = shape.getAttribute('position');
    const point = new THREE.Vector3();
    const corner = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i += 1) {
      point.fromBufferAttribute(at, i);
      point.multiplyScalar(1 + 0.2 * Math.sin(point.x * 9 + 1.3) * Math.sin(point.y * 8 + 0.4) + 0.14 * Math.sin(point.z * 13));
      at.setXYZ(i, point.x, point.y, point.z);
      corner[i * 3 + (i % 3)] = 1;
    }
    shape.setAttribute('corner', new THREE.BufferAttribute(corner, 3));
    const lines = new THREE.ShaderMaterial({
      vertexShader: SHAPE_VERTEX, fragmentShader: SHAPE_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uLine: { value: 1 } },
    });
    return { shape, lines };
  }, []);
  useLayoutEffect(() => { built.lines.uniforms.uLine!.value = 1.1 * dpr; }, [built, dpr]);
  useLayoutEffect(() => () => { built.shape.dispose(); built.lines.dispose(); }, [built]);
  useVisualFrame(({ clock }) => { built.lines.uniforms.uTime!.value = clock.elapsedTime; });
  return <mesh geometry={built.shape} material={built.lines} renderOrder={ORDER} />;
}
