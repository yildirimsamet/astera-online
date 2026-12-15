import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SHIP_TYPES } from '@astera/rules/base2d';
import type { Facing, CraftPose } from '../../galaxy/model.js';
import { spaceSkyCube } from '../../galaxy/SpaceLighting.js';
import { FLEET_V2_ASSET_MANIFEST } from '../../ui/fleet-v2-assets.js';
import { bakeHull } from '../../v2base/hullModel.js';
import { KIT_SHIPS } from '../../v2base/kitModels.js';
import { HULL_METAL } from '../../v2base/shipLook.js';
import { LAB } from '../../v2base/labLook.js';
import { meshopt } from '../../v2base/useKitMesh.js';

interface Entry { label: string; url: string; facing: Facing; pose?: CraftPose }

const HULLS: Entry[] = SHIP_TYPES.map((s) => {
  const a = FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[s]];
  return { label: s, url: a.model, facing: a.facing, pose: a.pose };
});

const COLS = 4;
const CELL = 1.25;

/**
 * THE SHIP LAB (`v2-gallery.html?view=ship-lab`; owner 2026-12-15, new hulls): the game's 13 hulls side by side in the
 * battle's skin (bare titanium mirroring the galaxy sky, `HULL_METAL`), seen from the battle's tilt, nose up the screen,
 * turning slowly. `spin=0` holds them nose up.
 * Development only; nothing here is imported by the game.
 */
export function ShipLab() {
  const params = new URLSearchParams(window.location.search);
  const entries = HULLS;
  const spin = params.get('spin') !== '0';
  const rows = Math.ceil(entries.length / COLS);
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--color-v2-deep)', overflow: 'auto' }}>
      <div style={{ position: 'relative', width: '100%', aspectRatio: `${String(COLS)} / ${String(rows)}` }}>
        <Canvas orthographic dpr={[1, 2]} gl={{ antialias: true }} style={{ position: 'absolute', inset: 0 }}
          camera={{ position: [0, 10, 4], zoom: 1, near: 0.1, far: 100 }}>
          <Fit cols={COLS} rows={rows} />
          <ambientLight intensity={0.55} />
          <directionalLight position={[3, 6, 2]} intensity={2.6} />
          <directionalLight position={[-3, 2, -2]} intensity={1.1} color={LAB.key} />
          {entries.map((e, i) => (
            <Suspense key={e.label} fallback={null}>
              <Cell at={[((i % COLS) - (COLS - 1) / 2) * CELL, 0, (Math.floor(i / COLS) - (rows - 1) / 2) * CELL]} spin={spin}>
                <Hull entry={e} />
              </Cell>
            </Suspense>
          ))}
        </Canvas>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${String(COLS)}, 1fr)`, pointerEvents: 'none' }}>
          {entries.map((e) => (
            <div key={e.label} style={{ color: 'var(--color-v2-ink-2)', font: '600 10px/1.2 monospace', padding: 4 }}>{e.label}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Frames the grid exactly: the camera looks down the battle's tilt and its zoom fits every cell. */
function Fit({ cols, rows }: { cols: number; rows: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useMemo(() => {
    camera.lookAt(0, 0, 0);
    if (camera instanceof THREE.OrthographicCamera) {
      // The tilt shortens depth by cos(atan(4/10)); the grid's rows are spaced to match the screen's cells.
      camera.zoom = Math.min(size.width / (cols * CELL), size.height / (rows * CELL * 0.93));
      camera.updateProjectionMatrix();
    }
  }, [camera, size, cols, rows]);
  return null;
}

function Cell({ at, spin, children }: { at: [number, number, number]; spin: boolean; children: ReactNode }) {
  const turn = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (spin && turn.current) turn.current.rotation.y += dt * 0.5; });
  return <group position={at}><group ref={turn} rotation={[0, Math.PI, 0]}>{children}</group></group>;
}

/** One hull baked as the battle bakes it (`bakeHull`: nose +z, a unit circle across) in the battle's skin. */
function Hull({ entry }: { entry: Entry }) {
  const gltf = useLoader(GLTFLoader, entry.url, meshopt);
  const gl = useThree((s) => s.gl);
  const built = useMemo(() => {
    const { geometry, material } = bakeHull(gltf.scene, entry.facing, entry.pose);
    const pmrem = new THREE.PMREMGenerator(gl);
    const cube = spaceSkyCube();
    const sky = pmrem.fromCubemap(cube).texture;
    cube.dispose();
    pmrem.dispose();
    const skin = material.clone();
    if (skin instanceof THREE.MeshStandardMaterial) {
      skin.roughness = HULL_METAL.roughness;
      skin.metalness = HULL_METAL.metalness;
      skin.envMap = sky;
      skin.envMapIntensity = HULL_METAL.sky;
      skin.emissiveMap = skin.map;
      skin.emissive = new THREE.Color().setScalar(HULL_METAL.selfLit);
    }
    return { geometry, skin };
  }, [gltf, entry, gl]);
  return <mesh geometry={built.geometry} material={built.skin} />;
}
