import { createContext, useContext, useRef, type ReactNode } from 'react';
import { Html } from '@react-three/drei';
import { PerspectiveCamera, Vector3, type Camera, type Group, type Object3D } from 'three';
import { useVisualFrame } from './visualFrame.js';

export const CommanderShipLabels = createContext(true);
/** True when the GalaxyCanvas renders for a v2 server (static v2 Commander GLBs and v2 hull names). */
export const GalaxyV2Context = createContext(false);
const shipPosition = new Vector3();
const cameraPosition = new Vector3();
const hullScale = new Vector3();
const nose = new Vector3();
/** Half a hull's height on the screen, in its own length: what the name must clear. */
const HULL_HALF = 0.11;

/** DOM annotations must follow the moving formation's world transform and visibility. */
export function commanderShipLabelStyle(anchor: Object3D, camera: Camera, enabled = true) {
  let visible = enabled;
  for (let parent: Object3D | null = anchor; parent; parent = parent.parent) {
    if (!parent.visible) { visible = false; break; }
  }
  const distance = anchor.getWorldPosition(shipPosition).distanceTo(camera.getWorldPosition(cameraPosition));
  return {
    display: visible && distance < 24 ? '' : 'none',
    scale: String(Math.min(1, 12 / distance)),
    opacity: String(Math.min(1, Math.max(0, (24 - distance) / 12))),
  };
}

/** The same zoom/universe rule for parked ships and both players' flying escorts. */
export function CommanderShipLabel({ children }: { children: ReactNode }) {
  const enabled = useContext(CommanderShipLabels);
  const v2 = useContext(GalaxyV2Context);
  const anchor = useRef<Group>(null);
  const text = useRef<HTMLDivElement>(null);
  useVisualFrame(({ camera, size }) => {
    if (!anchor.current || !text.current) return;
    const look = commanderShipLabelStyle(anchor.current, camera, enabled);
    Object.assign(text.current.style, look);
    if (!v2 || look.display === 'none' || !(camera instanceof PerspectiveCamera)) return;
    // The name stands under its hull's lower edge. Seen from above the hull stands tall on the screen: its nose and tail count too.
    anchor.current.getWorldDirection(nose).transformDirection(camera.matrixWorldInverse);
    const tall = size.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const half = anchor.current.getWorldScale(hullScale).x * (HULL_HALF + 0.27 * Math.abs(nose.y));
    text.current.style.marginTop = `${String(Math.round((half / cameraPosition.distanceTo(shipPosition)) * tall))}px`;
  });
  if (!enabled) return null;
  return <group ref={anchor}>
    <Html zIndexRange={[9, 9]} style={{ pointerEvents: 'none' }}>
      <div ref={text} data-commander-ship-label style={{ display: 'none', transformOrigin: '0 0' }}>{children}</div>
    </Html>
  </group>;
}
