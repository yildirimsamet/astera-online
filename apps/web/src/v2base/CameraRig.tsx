import { MapControls, OrthographicCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { memo, useCallback, useRef, useState, type ComponentRef } from 'react';
import * as THREE from 'three';
import { viewClamp, viewHalf, zoomRange } from './terrain.js';

/** Isometric: 45° round, the true-isometric 35.26° down. One vector for good: a new one would put the camera back. */
const YAW = Math.PI / 4;
const PITCH = Math.atan(1 / Math.SQRT2);
const OFFSET = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(80);

/**
 * THE BASE'S CAMERA. One finger pans, two pinch; what it shows never leaves the land. Everything it
 * hands drei is the same on every render: drei reconnects its controls when `onChange` changes, and
 * a finger down at that moment stays "down" for ever (no pan, no zoom after it).
 */
export const CameraRig = memo(function CameraRig() {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const zoom = zoomRange(size.width, size.height);
  const [opening] = useState(zoom.start);
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const hold = useCallback(() => {
    const c = controls.current;
    if (!c || !(c.object instanceof THREE.OrthographicCamera)) return;
    const { width, height } = get().size;
    const { x, z } = viewClamp(c.target.x, c.target.z, viewHalf(width, height, c.object.zoom));
    if (x === c.target.x && z === c.target.z) return;
    c.object.position.x += x - c.target.x;
    c.object.position.z += z - c.target.z;
    c.target.set(x, 0, z);
  }, [get]);
  return (
    <>
      <OrthographicCamera makeDefault position={OFFSET} zoom={opening} near={-300} far={600} />
      <MapControls ref={controls} makeDefault enableRotate={false} screenSpacePanning={false}
        minZoom={zoom.min} maxZoom={zoom.max} enableDamping dampingFactor={0.12} onChange={hold} />
    </>
  );
});
