import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { SceneItem } from './baseView.js';
import { buildingRim } from './buildingOutline.js';
import { conduitWays, conduitsOf, type Conduit, type Run, type Standing } from './conduits.js';
import { FLAT, LAYER } from './Ground.js';
import type { SpriteLive } from './SpriteLayer.js';

/**
 * THE DECK'S POWER LINES, drawn. VFX brief: what, a charge runs down a cable channel let into the floor from a machine
 * at work to the Command Center; asset, none, a short streak in the machine's own family colour, pointed and fading behind
 * (no picture is this plain, no halo); why, a line runs only while its machine does, so a look at the floor says what works and what stands.
 */
const LINE = { channel: 0.16, charge: 0.09, colour: '#1c2632', lip: '#33404f' } as const;
/** Tiles between two charges, how long each is, tiles a second, and how much of its colour shows: few, slow and faint (owner 2026-12-25: "göze az batsın"). */
const CHARGE = { every: 13, long: 1.5, speed: 1.7, shown: 0.6 } as const;

/** Between two plates: just over their tops (0.14 to 0.18 in their models), and wider and whiter, or it is lost among their coloured rims. */
const PLATES = { top: 0.2, charge: 0.11, white: 0.35, shown: 0.95 } as const;

/** Pieces of the lines as flat quads `width` tiles across; each corner knows how far along its line it lies. */
function pieces(lines: readonly Conduit[], width: number, shown: (run: Run) => boolean): THREE.BufferGeometry {
  const position: number[] = [], along: number[] = [], across: number[] = [], colour: number[] = [], index: number[] = [];
  lines.forEach((line, n) => {
    const rim = buildingRim(line.type, line.level) ?? new THREE.Color('#9fd8ff');
    for (const { from, points: [[ax, az], [bx, bz]] } of line.runs.filter(shown)) {
      const run = n * 2.37 + from; // each line's charges leave in their own time
      const long = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long, h = width / 2, k = position.length / 3;
      // Each piece runs half a width past its ends, so two meet square.
      for (const [t, s] of [[-h, -h], [-h, h], [long + h, h], [long + h, -h]] as const) {
        position.push(ax + ux * t - uz * s, 0, az + uz * t + ux * s);
        along.push(run + t);
        across.push(s / h);
        colour.push(rim.r, rim.g, rim.b);
      }
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  return g;
}

const VERTEX = /* glsl */`
  attribute float aAlong, aAcross;
  attribute vec3 color;
  varying float vAlong, vAcross;
  varying vec3 vColor;
  void main() {
    vAlong = aAlong; vAcross = aAcross; vColor = color;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

export function Conduits({ items, live }: { items: readonly SceneItem[]; live: ReadonlyMap<string, SpriteLive> | undefined }) {
  // The ways are found anew only when something moved, not each second with the clock.
  const places = JSON.stringify(items.filter((i) => i.kind === 'BUILDING').map(({ id, kind, type, wx, wz, w, h, ruin }): Standing => ({ id, kind, type, wx, wz, w, h, ...(ruin ? { ruin } : {}) })));
  const ways = useMemo(() => conduitWays(JSON.parse(places) as Standing[]), [places]);
  const lines = conduitsOf(items, live, ways);
  // The base is read anew every second; the lines are laid anew only when one of them changed.
  const key = JSON.stringify(lines);
  const drawn = useMemo(() => {
    const all = JSON.parse(key) as Conduit[];
    const channel = new THREE.Mesh(pieces(all, LINE.channel, () => true), new THREE.ShaderMaterial({
      ...FLAT, side: THREE.DoubleSide, uniforms: { uInk: { value: new THREE.Color(LINE.colour) }, uLip: { value: new THREE.Color(LINE.lip) } }, vertexShader: VERTEX,
      fragmentShader: /* glsl */`
        uniform vec3 uInk, uLip;
        varying float vAcross;
        void main() {
          gl_FragColor = vec4(mix(uInk, uLip, smoothstep(0.62, 0.78, abs(vAcross))), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    const works = all.filter((l) => l.works);
    const time = { value: 0 };
    const lit = new THREE.ShaderMaterial({
      ...FLAT, side: THREE.DoubleSide, uniforms: { uTime: time, uShown: { value: CHARGE.shown }, uWhite: { value: 0 } }, vertexShader: VERTEX,
      fragmentShader: /* glsl */`
        uniform float uTime, uShown, uWhite;
        varying float vAlong, vAcross;
        varying vec3 vColor;
        void main() {
          // How far behind the head of its charge this lies.
          float behind = fract(vAlong / ${CHARGE.every.toFixed(2)} - uTime) * ${CHARGE.every.toFixed(2)};
          float head = ${CHARGE.every.toFixed(2)} - behind;
          float left = 1.0 - head / ${CHARGE.long.toFixed(2)};
          if (abs(vAcross) > left * 1.6) discard;
          gl_FragColor = vec4(mix(vColor, vec3(1.0), uWhite), left * uShown);
          #include <colorspace_fragment>
        }`,
    });
    const charge = new THREE.Mesh(pieces(works, LINE.charge, (r) => !r.raised), lit);
    // Between two plates it is drawn at their tops, after what stands, which hides it as it would a cable.
    const onPlates = new THREE.Mesh(pieces(works, PLATES.charge, (r) => r.raised), lit.clone());
    onPlates.material.uniforms = { uTime: time, uShown: { value: PLATES.shown }, uWhite: { value: PLATES.white } };
    onPlates.material.transparent = onPlates.material.depthTest = true;
    onPlates.position.y = PLATES.top;
    channel.renderOrder = charge.renderOrder = LAYER.worn;
    for (const m of [channel, charge, onPlates]) { m.frustumCulled = false; m.raycast = () => undefined; }
    return { channel, charge, onPlates };
  }, [key]);
  useLayoutEffect(() => () => { for (const m of [drawn.channel, drawn.charge, drawn.onPlates]) { m.geometry.dispose(); m.material.dispose(); } }, [drawn]);
  useFrame(({ clock }) => { drawn.charge.material.uniforms.uTime!.value = (clock.elapsedTime * CHARGE.speed) / CHARGE.every; });
  return lines.length === 0 ? null : <><primitive object={drawn.channel} /><primitive object={drawn.charge} /><primitive object={drawn.onPlates} /></>;
}
