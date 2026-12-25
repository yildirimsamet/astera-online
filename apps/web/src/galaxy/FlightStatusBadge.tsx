import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { glyphPath } from '../game-ui/icons.js';
import { serverNow } from '../lib/clock.js';
import { hullVisualScale } from './flightVisual.js';
import { badgeLift, type FlightStatus } from './flightStatus.js';
import type { Marker } from './Squadrons.js';
import type { Vec3Tuple } from './scene.js';

/** Over the hulls (999) and the number plates on them (+2). */
const ORDER = 999 + 5;
/** The sign's width in the size of the formation's own ships: a number plate is 0.3 of its hull, one sign speaks for them all. */
const SIZE = 0.95;
const CELL = 128;
const CELLS: readonly FlightStatus[] = ['orbit', 'attack'];
/** Turquoise is the quiet state, red the fight, as everywhere in the game; each has its own shape too. */
const RIM: Record<FlightStatus, string> = { orbit: '#4fd8ee', attack: '#ff5a48' };
const GROUND: Record<FlightStatus, string> = { orbit: '#0b2636', attack: '#3a0e10' };

let atlas: THREE.CanvasTexture | null = null;

/** A cut-corner plate per state, drawn once: a world with its orbit, and two crossed blades. */
function statusTexture(): THREE.CanvasTexture {
  if (atlas) return atlas;
  const canvas = document.createElement('canvas');
  canvas.width = CELL * CELLS.length;
  canvas.height = CELL;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    CELLS.forEach((status, i) => {
      ctx.save();
      ctx.translate(i * CELL, 0);
      const edge = 8;
      const far = CELL - edge;
      const cut = 26;
      ctx.beginPath();
      ctx.moveTo(edge + cut, edge);
      ctx.lineTo(far - cut, edge);
      ctx.lineTo(far, edge + cut);
      ctx.lineTo(far, far - cut);
      ctx.lineTo(far - cut, far);
      ctx.lineTo(edge + cut, far);
      ctx.lineTo(edge, far - cut);
      ctx.lineTo(edge, edge + cut);
      ctx.closePath();
      ctx.fillStyle = GROUND[status];
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = RIM[status];
      ctx.stroke();
      ctx.fillStyle = '#f4f9ff';
      ctx.strokeStyle = '#f4f9ff';
      ctx.translate(CELL / 2, CELL / 2);
      if (status === 'orbit') {
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(-0.5);
        ctx.lineWidth = 7;
        ctx.beginPath();
        // Open where the world stands before it, so it reads as going round.
        ctx.ellipse(0, 0, 40, 16, 0, -0.35 * Math.PI, 1.35 * Math.PI);
        ctx.stroke();
        ctx.fillStyle = RIM.orbit;
        ctx.beginPath();
        ctx.arc(38, -5, 9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const blade = new Path2D(glyphPath('attack'));
        for (const side of [1, -1]) {
          ctx.save();
          ctx.scale(3.1 * side, 3.1);
          ctx.translate(-12, -12);
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = GROUND.attack;
          ctx.stroke(blade);
          ctx.fill(blade);
          ctx.restore();
        }
      }
      ctx.restore();
    });
  }
  atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.anisotropy = 4;
  return atlas;
}

/**
 * THE SIGN ABOVE A FLEET OVER A WORLD (owner 2026-12-24): one for waiting in orbit, one for fighting. It is as big as the
 * ships are, like the numbers on them: pull the camera back and it shrinks with the fleet, and is gone when it would only be
 * a speck. One point, drawn above the highest ship as the camera sees it, so it never covers a hull.
 */
export function FlightStatusBadge({ markers, slots, scale, read }: {
  markers: readonly Marker[];
  slots: readonly Vec3Tuple[];
  scale: number;
  read: (now: number) => FlightStatus | null;
}) {
  const points = useRef<THREE.Points>(null);
  const ships = useMemo(() => markers.map((marker, i) => ({ at: slots[i] ?? ([0, 0, 0] as Vec3Tuple), size: hullVisualScale(marker.hull, scale) })), [markers, slots, scale]);
  const size = useMemo(() => ships.reduce((most, ship) => Math.max(most, ship.size), scale) * SIZE, [ships, scale]);
  const geometry = useMemo(() => {
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    return buffer;
  }, []);
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uMap: { value: null }, uCell: { value: 0 }, uSize: { value: 0 }, uLift: { value: 0 }, uProjectionScale: { value: 700 }, uPixelRatio: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uSize;
      uniform float uLift;
      uniform float uProjectionScale;
      uniform float uPixelRatio;
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        mv.y += uLift;
        float projected = uSize * uProjectionScale / max(0.01, -mv.z);
        vFade = smoothstep(9.0 * uPixelRatio, 13.0 * uPixelRatio, projected);
        gl_PointSize = min(projected, 46.0 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
        // A hand's breadth nearer than the ships, so none of them cuts it; a world in front still hides it.
        vec4 lead = projectionMatrix * vec4(mv.xy, min(mv.z + uSize * 1.5, mv.z * 0.5), 1.0);
        gl_Position.z = lead.z / lead.w * gl_Position.w;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uCell;
      varying float vFade;
      void main() {
        vec4 sign = texture2D(uMap, vec2((uCell + gl_PointCoord.x) / ${CELLS.length.toFixed(1)}, 1.0 - gl_PointCoord.y));
        gl_FragColor = vec4(sign.rgb, sign.a * vFade);
      }
    `,
  }), []);
  const frame = useMemo(() => ({ up: new THREE.Vector3(), turn: new THREE.Quaternion() }), []);

  useFrame(({ camera, size: viewport, gl }) => {
    const node = points.current;
    if (!node) return;
    const status = read(serverNow());
    node.visible = status !== null;
    if (status === null) return;
    // Which way is up on the screen, in the formation's own frame.
    frame.up.set(0, 1, 0).applyQuaternion(camera.quaternion).applyQuaternion(node.getWorldQuaternion(frame.turn).invert());
    const uniforms = material.uniforms;
    uniforms.uMap!.value = statusTexture();
    uniforms.uCell!.value = CELLS.indexOf(status);
    uniforms.uSize!.value = size;
    uniforms.uLift!.value = badgeLift(ships, [frame.up.x, frame.up.y, frame.up.z]) + size * 0.62;
    uniforms.uProjectionScale!.value = (viewport.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov || 45) / 2));
    uniforms.uPixelRatio!.value = gl.getPixelRatio();
  });

  useEffect(() => () => { geometry.dispose(); }, [geometry]);
  useEffect(() => () => { material.dispose(); }, [material]);

  return <points ref={points} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={ORDER} name="flight-status" />;
}
