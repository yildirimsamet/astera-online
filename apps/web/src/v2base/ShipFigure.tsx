import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ShipType } from '@astera/rules/base2d';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';
import { bakeHull } from './hullModel.js';
import { OwnSkins, shipDress } from './shipSkin.js';
import { meshopt } from './useKitMesh.js';

/**
 * THE SHIP ON ITS STAGE AS ITS 3D MODEL (owner 2026-12-07: "Gemileri 3d model'e çevir, resim kullanmayalım", as the skin
 * shop shows its looks): the same hull the galaxy and the base fly, level on the plinth, turning slowly, lit from the
 * front-top and rimmed cold from behind, mirroring the galaxy's sky so the metal reads as it does in flight.
 */
export function ShipFigure({ ship }: { ship: ShipType }) {
  return (
    <Canvas className="gk-unitstage__model" camera={{ position: [0, 0.62, 1.55], fov: 34 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
      onCreated={({ camera }) => { camera.lookAt(0, 0.02, 0); }}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[2, 3, 2.5]} intensity={3} />
      <directionalLight position={[-2.5, 1, -2]} intensity={1.6} color="#7cc8ff" />
      <Suspense fallback={null}><Hull ship={ship} /></Suspense>
    </Canvas>
  );
}

/** The turn, in radians a second: slow enough to read the hull, quick enough to be alive. */
const SPIN = 0.45;

function Hull({ ship }: { ship: ShipType }) {
  // The commander's own ship: in the skin they wear on it (owner 2026-12-16).
  const skins = useContext(OwnSkins);
  const asset = useMemo(() => shipDress(ship, skins), [ship, skins]);
  const gltf = useLoader(GLTFLoader, asset.model, meshopt);
  const gl = useThree((s) => s.gl);
  const turn = useRef<THREE.Group>(null);
  const built = useMemo(() => {
    const { geometry, material } = bakeHull(gltf.scene, asset.facing, asset.pose);
    const skin = material.clone();
    const pmrem = new THREE.PMREMGenerator(gl);
    const cube = spaceSkyCube();
    const sky = pmrem.fromCubemap(cube).texture;
    cube.dispose();
    pmrem.dispose();
    if (skin instanceof THREE.MeshStandardMaterial) {
      skin.envMap = sky;
      skin.envMapIntensity = 1.6;
      skin.roughness = Math.max(0.38, Math.min(0.86, skin.roughness));
      skin.metalness = Math.min(skin.metalness, 0.5);
    }
    geometry.computeBoundingBox();
    // its belly on the plinth: the hull's lowest point at y 0
    const lift = -(geometry.boundingBox?.min.y ?? 0);
    return { geometry, skin, sky, lift };
  }, [gltf, asset, gl]);
  useEffect(() => () => { built.geometry.dispose(); built.skin.dispose(); built.sky.dispose(); }, [built]);
  useFrame((_, dt) => { if (turn.current) turn.current.rotation.y += dt * SPIN; });
  return (
    <group ref={turn} rotation={[0, -0.7, 0]}>
      <mesh geometry={built.geometry} material={built.skin} position={[0, built.lift - 0.17, 0]} />
    </group>
  );
}
