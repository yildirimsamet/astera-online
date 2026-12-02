import { MapControls, OrthographicCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import * as THREE from 'three';
import { glide, tagScale, viewClamp, viewHalf, zoomRange } from './terrain.js';

/** Isometric: 45° round, the true-isometric 35.26° down. One vector for good: a new one would put the camera back. */
const YAW = Math.PI / 4;
const PITCH = Math.atan(1 / Math.SQRT2);
const OFFSET = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(80);

/**
 * THE BASE'S CAMERA. One finger pans, two pinch; what it shows never leaves the land. Everything it
 * hands drei is the same on every render: drei reconnects its controls when `onChange` changes, and
 * a finger down at that moment stays "down" for ever (no pan, no zoom after it).
 */
export interface Focus { x: number; z: number }

export const CameraRig = memo(function CameraRig({ focus = null }: {
  /** Glide there once (a new object, a new glide); a finger on the base ends it. */
  focus?: Focus | null;
}) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const zoom = zoomRange(size.width, size.height);
  const [opening] = useState(zoom.start);
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const hold = useCallback(() => {
    const c = controls.current;
    if (!c || !(c.object instanceof THREE.OrthographicCamera)) return;
    const { width, height } = get().size;
    get().gl.domElement.parentElement?.style.setProperty('--v2-tag', String(tagScale(c.object.zoom, zoomRange(width, height).start)));
    const { x, z } = viewClamp(c.target.x, c.target.z, viewHalf(width, height, c.object.zoom));
    if (x === c.target.x && z === c.target.z) return;
    c.object.position.x += x - c.target.x;
    c.object.position.z += z - c.target.z;
    c.target.set(x, 0, z);
  }, [get]);
  const goal = useRef<Focus | null>(null);
  useEffect(() => { goal.current = focus; }, [focus]);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c || !goal.current) return;
    const at = glide({ x: c.target.x, z: c.target.z }, goal.current, Math.min(dt, 0.1));
    if (!at) { goal.current = null; return; }
    c.object.position.x += at.x - c.target.x;
    c.object.position.z += at.z - c.target.z;
    c.target.set(at.x, 0, at.z);
    hold();
    // Held at the land's edge: as near as it may go.
    if (Math.hypot(c.target.x - at.x, c.target.z - at.z) > 1e-6) goal.current = null;
  });
  const letGo = useCallback(() => { goal.current = null; }, []);
  return (
    <>
      <OrthographicCamera makeDefault position={OFFSET} zoom={opening} near={-300} far={600} />
      <MapControls ref={controls} makeDefault enableRotate={false} screenSpacePanning={false}
        minZoom={zoom.min} maxZoom={zoom.max} enableDamping dampingFactor={0.12} onChange={hold} onStart={letGo} />
    </>
  );
});
