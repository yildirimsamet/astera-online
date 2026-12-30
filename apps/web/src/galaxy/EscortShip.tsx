import { Suspense, useContext } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { useTranslation } from 'react-i18next';
import type { AdmiralSnapshot, ShipClass } from '@astera/rules/arena';
import { arenaCopy } from '../arena/copy.js';
import { useGalaxyShipModels } from '../arena/hangar/shipModels.js';
import { HurtSmoke } from './HurtSmoke.js';
import { ShipBody } from './ParkedShip.js';
import { SkinAssetBoundary } from './SkinAssetBoundary.js';
import { HitboxMaterial } from './hitboxDebug.js';
import { CommanderShipLabel, GalaxyV2Context } from './CommanderShipLabel.js';

const V2_HULL_KEY: Readonly<Record<ShipClass, 'AKINCI' | 'HISAR' | 'KILAVUZ'>> = {
  akinci: 'AKINCI',
  muhafiz: 'HISAR',
  kilavuz: 'KILAVUZ',
};

/** `hurt`: it fell in its battle and flies home damaged (owner 2026-12-29); an older server does not say. */
type EscortView = AdmiralSnapshot & { hurt?: true | undefined };

/**
 * THE COMMANDER SHIP AT THE REAR OF ITS FLEET (Y9, doc 23). Drawn inside the flight's own group,
 * whose +Z is already on the destination, so a position behind the wing is all it needs. It is not
 * a separate target: tapping it selects the squadron. It wears the
 * parked ship's tag, so the player finds their own ship in the wing (F26).
 */
export default function EscortShip({ escort, at, length, own = true, onPointerUp }: { escort: EscortView; at: [number, number, number]; length: number; own?: boolean; onPointerUp?: (event: ThreeEvent<PointerEvent>) => void }) {
  const v2 = useContext(GalaxyV2Context);
  const model = useGalaxyShipModels(true, v2)?.[escort.ship];
  return <group name="flight-escort" position={at} scale={length} userData={{ ship: escort.ship }} onPointerUp={onPointerUp}>
    <mesh name="escort-hit-target">
      <sphereGeometry args={[0.6, 8, 6]} />
      <HitboxMaterial kind={own ? 'fleet' : 'contact'} />
    </mesh>
    <Suspense fallback={null}><ShipBody model={model} lit hurt={escort.hurt === true} own={own} />{escort.hurt && <SkinAssetBoundary fallback={null}><HurtSmoke /></SkinAssetBoundary>}</Suspense>
    <CommanderShipLabel><EscortTag escort={escort} own={own} v2={v2} /></CommanderShipLabel>
  </group>;
}

/** The class and level under the escort, in the parked ship's tag. */
export function EscortTag({ escort, own = true, v2 = false }: { escort: EscortView; own?: boolean; v2?: boolean }) {
  const c = arenaCopy();
  const { t } = useTranslation();
  const shipName = v2 ? t(`base2.commander.hulls.${V2_HULL_KEY[escort.ship]}.name`) : c.classes[escort.ship].name;
  return <div data-part="escort-ship-tag" className={`-translate-x-1/2 whitespace-nowrap galaxy-ship-tag ${v2 ? 'translate-y-1 galaxy-ship-tag--v2' : 'translate-y-3.5 font-v2-mono text-micro uppercase tracking-label'} ${own ? "text-v2-self" : "text-v2-ink-2"}`}>
    {shipName} · {c.level(escort.level)}
  </div>;
}
