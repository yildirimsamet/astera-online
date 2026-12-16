import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo } from 'react';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COC_TRAPS, type BaseItemType } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';
import { BuildingModels } from './BuildingModels.js';
import { modelOf, type BuildingModel } from './buildingModels.js';
import { meshopt } from './useKitMesh.js';

/**
 * `?v2base=1&icon=TYPE&level=N` (DEV): one building as the shop shows it (owner 2026-12-16: the build menu's
 * pictures must be the models the base stands), its 3D model drawn by the base's own renderer under the base's
 * light, from the base's corner view, on a clear ground. `tools/v2-building-icons.mjs` photographs it once
 * `body[data-icon-ready]` is set.
 */
export function IconShot({ type, level }: { type: BaseItemType; level: number }) {
  const model = modelOf(type, level);
  useEffect(() => { if (!model) document.body.dataset.iconNone = '1'; }, [model]);
  if (!model) return null;
  return (
    <Canvas orthographic dpr={1} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      style={{ width: 512, height: 512, background: 'transparent' }}>
      <hemisphereLight args={['#d3def5', '#9aa0ab', 1.35]} />
      <directionalLight position={[-16, 34, 24]} intensity={2.6} color="#fff6e8" />
      <directionalLight position={[14, 6, -18]} intensity={1.1} color="#7cc8ff" />
      <Suspense fallback={null}><Shot type={type} level={level} model={model} /></Suspense>
    </Canvas>
  );
}

/** The base's corner view (`ISO`): a quarter turn and 35° down, the model framed to fill the square. */
const YAW = Math.PI / 4;
const PITCH = (35 * Math.PI) / 180;

function Shot({ type, level, model }: { type: BaseItemType; level: number; model: BuildingModel }) {
  const camera = useThree((s) => s.camera);
  // Wait here for the model the renderer below draws, so the flag means it stands.
  useLoader(GLTFLoader, model.url, meshopt);
  const item = useMemo((): SceneItem => ({
    id: 'icon', kind: Object.hasOwn(COC_TRAPS, type) ? 'TRAP' : type === 'ENERGY_WALL' ? 'WALL' : 'BUILDING', type, node: '', level,
    x: 0, y: 0, w: 1, h: 1, span: 1, wx: 0, wz: 0, yaw: 0,
  }), [type, level]);
  useEffect(() => {
    // The model's box seen from the corner: its widest sweep and its height set the frame.
    const reach = Math.hypot(model.half, model.deep);
    const half = Math.max(reach, (model.top * Math.cos(PITCH) + reach * Math.sin(PITCH)) / 2) * 1.04;
    const mid = model.top / 2;
    camera.position.set(Math.sin(YAW) * Math.cos(PITCH) * 60, mid + Math.sin(PITCH) * 60, Math.cos(YAW) * Math.cos(PITCH) * 60);
    camera.lookAt(0, mid * Math.cos(PITCH), 0);
    if ('isOrthographicCamera' in camera) {
      camera.zoom = 256 / half;
      camera.updateProjectionMatrix();
    }
    // Two frames for the textures to land, then the photographer may shoot.
    let n = 0;
    const tick = () => { n += 1; if (n < 3) requestAnimationFrame(tick); else document.body.dataset.iconReady = '1'; };
    requestAnimationFrame(tick);
  }, [camera, model]);
  return <BuildingModels items={[item]} />;
}
