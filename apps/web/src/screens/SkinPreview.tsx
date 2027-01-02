import { Suspense, useCallback, useLayoutEffect, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import type { PlanetSkinStatus } from '@astera/rules';
import { PlanetSkinModel, previewSkinNode } from '../galaxy/PlanetSkinModel.jsx';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.jsx';

const NODE = [previewSkinNode('shop-preview')];
const START_ANGLES: Readonly<Record<string, number>> = {
  'planet-turkey': 1,
  'planet-france': -0.65,
  'planet-spain': 2.5,
  'planet-japan': -0.7,
};
const START_DISTANCE = 5.4;
/** Worlds with a disc, a crown, horns or shafts stand further back, so nothing is cut by the stage. */
const START_DISTANCES: Readonly<Record<string, number>> = {
  'planet-horizon': 6.4,
  'planet-helios': 6.4,
  'planet-voideye': 6.2,
  'planet-sovereign': 6.6,
  'planet-zenith': 7.1,
};

/** Moves the one camera when another look is chosen, along the line the player turned it to. */
function StandBack({ distance }: { distance: number }) {
  const camera = useThree(state => state.camera);
  useLayoutEffect(() => { camera.position.setLength(distance); }, [camera, distance]);
  return null;
}

/**
 * THE LOOK ITSELF: the exact game asset and palette, turning slowly on its own and turned by
 * the player's thumb, pinched to zoom. Transparent, so the store's living backdrop — its
 * nebula, the look's aura, the orbit and the embers (`SkinShopContent`) — is what it floats in.
 */
export function SkinPreview({
  skinId,
  status,
  className = 'h-72',
  phaseOffset,
  still = false,
  asleep = false,
  onReady,
}: {
  skinId: string;
  status: PlanetSkinStatus;
  /** Stage height; a desk gives the live model the room a phone cannot. */
  className?: string;
  /** Only the shop and derived selection card set a merchandising start angle. */
  phaseOffset?: number;
  /** Capture a fixed, fully rendered frame for a selection card. */
  still?: boolean;
  /** Out of sight: stops rendering frames until back in the viewport. */
  asleep?: boolean;
  /** Called once the live 3D planet has painted its first frame. */
  onReady?: () => void;
}) {
  const { t } = useTranslation();
  const renderKey = `${skinId}:${status}`;
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const markRendered = useCallback(() => { setReadyKey(renderKey); onReady?.(); }, [renderKey, onReady]);
  return (
    /*
      A VERTICAL SWIPE SCROLLS THE PAGE; ONLY A SIDEWAYS DRAG TURNS THE LOOK. OrbitControls
      writes `touch-action: none` on the element it listens to (R3F's wrapper, inside this
      stage), which swallowed every scroll that started on the model (owner 2026-09-27). The
      `!important` rule here outranks that inline style, so the browser keeps vertical pans.
    */
    <div data-skin-stage data-skin-ready={still ? String(readyKey === renderKey) : undefined}
      className={`relative w-full [&_*]:touch-pan-y! ${className}`} style={{ touchAction: 'pan-y' }}>
      {/*
        TRANSPARENT, AND NO BLOOM: a bloom pass draws the canvas opaque and boxed the look in a
        dark card over the store's nebula and aura (seen on the page). The glow is the page's.
        Set back a little, so the orbit and the aura read round the world, not behind it.
      */}
      <Canvas className="relative z-10" camera={{ position: [0, 0, START_DISTANCE], fov: 42 }} dpr={[1, 1.5]} frameloop={asleep ? 'never' : 'always'} resize={{ offsetSize: true, scroll: false }} gl={{ antialias: true, alpha: true }}>
        <StandBack distance={START_DISTANCES[skinId] ?? START_DISTANCE} />
        <ambientLight intensity={1.3} />
        <directionalLight position={[3, 4, 5]} intensity={3.2} color="#ffffff" />
        <directionalLight position={[-4, -2, -4]} intensity={1.2} color="#7caaff" />
        <SkinAssetBoundary key={`${skinId}:${status}`}
          fallback={<Html center><span className="gk gk-label whitespace-nowrap">{t('skins.modelUnavailable')}</span></Html>}>
          <Suspense fallback={<Html center><span className="gk gk-note">…</span></Html>}>
            <PlanetSkinModel skinId={skinId} status={status} nodes={NODE}
              previewPhaseOffset={phaseOffset ?? START_ANGLES[skinId] ?? 0}
              freezeRotation={still} onRendered={still || onReady ? markRendered : undefined} />
          </Suspense>
        </SkinAssetBoundary>
        {/* It turns by itself, so the look is alive before anyone touches it; a drag takes over. */}
        <OrbitControls enablePan={false} enableDamping autoRotate={!still} autoRotateSpeed={0.9} minDistance={2.5} maxDistance={7.5} />
      </Canvas>
    </div>
  );
}
