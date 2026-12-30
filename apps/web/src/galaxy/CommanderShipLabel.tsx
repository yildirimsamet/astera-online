import { createContext, useContext, useRef, type ReactNode } from 'react';
import { Html } from '@react-three/drei';
import { PerspectiveCamera, Vector3, type Camera, type Group, type Object3D } from 'three';
import { useVisualFrame } from './visualFrame.js';

export const CommanderShipLabels = createContext(true);
/** True when the GalaxyCanvas renders for a v2 server (static v2 Commander GLBs and v2 hull names). */
export const GalaxyV2Context = createContext(false);
const shipPosition = new Vector3();
const cameraPosition = new Vector3();
const worldAt = new Vector3();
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

/** The world a parked ship goes round, in the scene: it hides the name with the ship. */
export interface LabelWorld { position: readonly [number, number, number]; radius: number }

/** The name stands under its hull's lower edge and goes with it; behind its world the ship is out of sight, and so is its name (owner 2026-12-29). Pixels, `away` in the scene. */
export function labelPlace(ship: { x: number; y: number; half: number; away: number }, world?: { x: number; y: number; r: number; away: number }): { drop: number; hidden: boolean } {
  return { drop: ship.half, hidden: world !== undefined && ship.away > world.away && Math.hypot(ship.x - world.x, ship.y - world.y) < world.r };
}

/** The same zoom/universe rule for parked ships and both players' flying escorts. */
export function CommanderShipLabel({ children, world }: { children: ReactNode; world?: LabelWorld }) {
  const enabled = useContext(CommanderShipLabels);
  const v2 = useContext(GalaxyV2Context);
  const anchor = useRef<Group>(null);
  const text = useRef<HTMLDivElement>(null);
  useVisualFrame(({ camera, size }) => {
    if (!anchor.current || !text.current) return;
    const look = commanderShipLabelStyle(anchor.current, camera, enabled);
    Object.assign(text.current.style, look);
    if (!v2 || look.display === 'none' || !(camera instanceof PerspectiveCamera)) return;
    const tall = size.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const onScreen = (at: Vector3, length: number) => {
      const away = cameraPosition.distanceTo(at), pixels = (length / away) * tall, v = at.project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, away, pixels };
    };
    // Seen from above the hull stands tall on the screen: its nose and tail count too.
    anchor.current.getWorldDirection(nose).transformDirection(camera.matrixWorldInverse);
    const ship = onScreen(shipPosition, anchor.current.getWorldScale(hullScale).x * (HULL_HALF + 0.27 * Math.abs(nose.y)));
    const disc = world && onScreen(worldAt.set(...world.position), world.radius);
    const place = labelPlace({ ...ship, half: ship.pixels }, disc && { ...disc, r: disc.pixels });
    text.current.style.marginTop = `${String(Math.round(place.drop))}px`;
    if (place.hidden) text.current.style.display = 'none';
  });
  if (!enabled) return null;
  return <group ref={anchor}>
    <Html zIndexRange={[9, 9]} style={{ pointerEvents: 'none' }}>
      <div ref={text} data-commander-ship-label style={{ display: 'none', transformOrigin: '0 0' }}>{children}</div>
    </Html>
  </group>;
}
