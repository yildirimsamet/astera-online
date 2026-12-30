import { useLoader, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SignalLook } from '../lib/baseSignal.js';
import { bakeLight, bakeSky } from '../v2base/bakedLight.js';
import { isMesh, meshopt } from '../v2base/useKitMesh.js';
import { screenDisc, standInFront, stepAside } from './inFront.js';
import { useModelScale } from './modelScale.js';
import { SkinAssetBoundary } from './SkinAssetBoundary.js';
import { useVisualFrame } from './visualFrame.js';

/*
  VFX brief (a signal in the galaxy, design audit 2026-12-30):
  - What is there: something left behind, turning slowly with nobody aboard; its lamps still blink, and that is what the dish heard.
    Not made out yet, only the dish's own drawing of the echo stands there, in lines, one lump for all.
  - From the library: Synty's container, gas canister and broken ship, in the game's worn metal (`tools/v2-signal-things.py`).
  - Why it tells this event: one sees what the Prospector is sent for. The echo tells no more than the radar knows.
*/
const THINGS = '/assets/v2base/signals/things.glb';
/** Its longest side in the galaxy's own units, and never less than this many pixels: from afar it is the marker. */
const SIZE = 0.62;
const LEAST_PX = 40;
/** The broken ship is long and thin: at the others' length it was a splinter. */
const BULK: Record<SignalLook, number> = { ECHO: 1, CARGO: 1.1, FUEL: 1, WRECK: 1.55 };
/** A lamp is lit for this part of every `BLINK_S` seconds. */
const BLINK_S = 1.7;
const LIT = 0.14;

/** Draws it at its place, and tells `frame` how large it stands on the screen (`--thing`). */
export function SignalThing({ look, id, frame }: { look: SignalLook; id: string; frame: RefObject<HTMLElement | null> }) {
  const body = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const natural = useModelScale() * SIZE;
  const phase = useMemo(() => (Array.from(id).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 628) / 100, [id]);
  const place = useMemo(() => new THREE.Vector3(), []);
  const told = useRef(0);
  useLayoutEffect(() => () => { stepAside(id); }, [id]);
  useVisualFrame(({ camera, clock, size }) => {
    if (!body.current || !turn.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    const lens = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const depth = Math.max(0.1, -body.current.getWorldPosition(place).applyMatrix4(camera.matrixWorldInverse).z);
    const scale = Math.max(natural, (LEAST_PX * depth) / lens);
    body.current.scale.setScalar(scale);
    // It drifts about its broad side: end-on, neither the container nor the ship is one.
    const s = clock.elapsedTime;
    turn.current.rotation.set(0.3 + 0.18 * Math.sin(s * 0.21 + phase), Math.PI / 2 + 0.75 * Math.sin(s * 0.16 + phase), 0.3 + 0.14 * Math.sin(s * 0.13));
    turn.current.scale.setScalar(BULK[look]);
    const px = Math.round((scale * lens) / depth);
    standInFront(id, [screenDisc(place, (scale * BULK[look]) / 2, lens, size)]);
    if (px === told.current || !frame.current) return;
    told.current = px;
    frame.current.style.setProperty('--thing', `${String(px)}px`);
  });
  return (
    <group ref={body} name="signal-thing">
      <group ref={turn}>
        {look === 'ECHO' ? <Echo /> : <SkinAssetBoundary fallback={null}><Suspense fallback={null}><Left look={look} /></Suspense></SkinAssetBoundary>}
      </group>
    </group>
  );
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

/** The lines run up the screen, not up the lump: they are the dish's, and it turns under them. */
const ECHO_FRAGMENT = `
uniform float uTime;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float line = fract(gl_FragCoord.y / 7.0 - uTime * 0.9);
  if (line > 0.45) discard;
  float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
  float sweep = step(fract(gl_FragCoord.y / 210.0 - uTime * 0.35), 0.06);
  gl_FragColor = vec4(vec3(0.17, 0.89, 0.78) * (0.22 + 0.95 * rim * rim + 0.5 * sweep), 1.0);
}`;
const ECHO_VERTEX = `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal;
  vView = -at.xyz;
  gl_Position = projectionMatrix * at;
}`;

function Echo(): ReactNode {
  const built = useMemo(() => {
    const lump = new THREE.IcosahedronGeometry(0.42, 3);
    const at = lump.getAttribute('position');
    const point = new THREE.Vector3();
    for (let i = 0; i < at.count; i += 1) {
      point.fromBufferAttribute(at, i);
      point.multiplyScalar(1 + 0.2 * Math.sin(point.x * 9 + 1.3) * Math.sin(point.y * 8 + 0.4) + 0.14 * Math.sin(point.z * 13));
      at.setXYZ(i, point.x, point.y, point.z);
    }
    lump.computeVertexNormals();
    const time = { value: 0 };
    const lines = new THREE.ShaderMaterial({ vertexShader: ECHO_VERTEX, fragmentShader: ECHO_FRAGMENT, uniforms: { uTime: time }, toneMapped: false });
    return { lump, lines, time };
  }, []);
  useLayoutEffect(() => () => { built.lump.dispose(); built.lines.dispose(); }, [built]);
  useVisualFrame(({ clock }) => { built.time.value = clock.elapsedTime; });
  return <mesh geometry={built.lump} material={built.lines} />;
}
