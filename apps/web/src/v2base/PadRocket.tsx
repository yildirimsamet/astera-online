import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { GRID } from '@astera/rules/base2d';
import { playSound } from '../lib/sound.js';
import type { SceneItem } from './baseView.js';
import { ROCKET_H, descentAt, liftoffAt } from './rocket.js';
import { hideRocket, poseRocket, useRocketLook } from './rocketLook.js';
import type { RocketHome } from './rocketHome.js';
import { rocketMotes } from './siegeFx.js';
import { AfterOpening } from './sceneReady.js';
import { SiegeFx, type FxHandle } from './SiegeFx.js';

const HALF = GRID.size / 2;
/** The rocket on its pad stands about this many pad sizes tall. */
const PAD_TALL = 2.2;
/** The pad's own plate: the rocket stands on it, not in it. */
const PAD_TOP = 0.15;

interface Move { kind: 'LAND' | 'LIFT'; start: number }

/**
 * THE CARGO ROCKET AT HOME (owner 2026-12-04, L10): it stands on the launch pad while `home` says it is home, climbs out
 * when a raid leaves, and comes down again when the fleet is back. A first look just shows how things stand.
 * `onLand` hears each touchdown, and where on the screen the rocket stands.
 */
export function PadRocket({ pad, home, onLand }: { pad: SceneItem | null; home: RocketHome; onLand?: (from: DOMRect) => void }) {
  const scale = pad ? (PAD_TALL * pad.span) / ROCKET_H : 1;
  const look = useRocketLook(scale);
  const fx = useRef<FxHandle>(null);
  const st = useRef<{ seen: RocketHome['kind'] | null; clock: number; move: Move | null; touched: boolean; burned: boolean }>({ seen: null, clock: 0, move: null, touched: false, burned: false });
  useFrame(({ clock, camera, gl }, delta) => {
    const s = st.current;
    s.clock += Math.min(delta, 0.1);
    fx.current?.step(Math.min(delta, 0.1));
    if (!pad || home.kind === 'NO_PAD') { hideRocket(look); s.seen = home.kind; return; }
    if (home.kind !== s.seen) {
      if (s.seen !== null && s.seen !== 'NO_PAD') {
        if (home.kind === 'HOME') { s.move = { kind: 'LAND', start: s.clock }; s.touched = false; s.burned = false; }
        else if (s.seen === 'HOME') { s.move = { kind: 'LIFT', start: s.clock }; playSound('rocketBurn', { seconds: 3.2 }); fx.current?.spawn(rocketMotes('LIFTOFF', pad.wx + HALF, pad.wz + HALF)); }
      }
      s.seen = home.kind;
    }
    const at = { x: pad.wx, z: pad.wz };
    const k = scale / 1.5;
    const m = s.move;
    if (m === null) {
      if (home.kind === 'HOME') poseRocket(look, scale, at, PAD_TOP, { h: 0, legs: 1, burn: false }, 2.6, clock.elapsedTime);
      else hideRocket(look);
      return;
    }
    const t = s.clock - m.start;
    if (m.kind === 'LAND') {
      const d = descentAt(t);
      if (d.burn && !s.burned) { s.burned = true; playSound('rocketBurn', { seconds: 2.4 }); }
      poseRocket(look, scale, at, PAD_TOP, { h: d.h * k, legs: d.legs, burn: d.burn }, 2.6, clock.elapsedTime);
      if (d.landed && !s.touched) {
        s.touched = true;
        playSound('crunch', { gain: 0.8 });
        fx.current?.spawn(rocketMotes('TOUCHDOWN', pad.wx + HALF, pad.wz + HALF));
        if (onLand) {
          const seen = new Vector3(pad.wx, PAD_TOP + (PAD_TALL * pad.span) / 2, pad.wz).project(camera);
          const view = gl.domElement.getBoundingClientRect();
          // A pad outside the view sends from the edge it lies past.
          const share = (v: number): number => (Math.min(1, Math.max(-1, v)) + 1) / 2;
          onLand(new DOMRect(view.left + share(seen.x) * view.width, view.top + share(-seen.y) * view.height, 0, 0));
        }
      }
      if (d.landed && t > 1.5) s.move = null;
    } else {
      const u = liftoffAt(t);
      if (u.gone) { s.move = null; hideRocket(look); return; }
      poseRocket(look, scale, at, PAD_TOP, { h: u.h * k, legs: u.legs, burn: u.burn }, 3.4, clock.elapsedTime);
    }
  });
  return (
    <>
      <primitive object={look.group} />
      <AfterOpening><SiegeFx ref={fx} /></AfterOpening>
    </>
  );
}
