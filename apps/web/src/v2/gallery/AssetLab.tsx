import { lazy, Suspense } from 'react';
import { BaseScene } from '../../v2base/BaseScene.js';
import { labItems, labTypes } from '../../v2base/assetLab.js';

const SurfaceLab = lazy(() => import('../../v2base/SurfaceLab.js').then(m => ({ default: m.SurfaceLab })));

/**
 * THE ASSET LAB (`?view=asset-lab`; owner 2026-12-09, the asset pipeline): new building models in the game's own light,
 * ground and camera, the truth a Blender render is checked against. `b` = `all` or a comma list of types, `z` = how
 * near (device-independent px a tile: 32 is the base's closest zoom on a 350 px phone, 14 its opening), `cols` = per row.
 * Pinch, drag and turn work as on the base. `lab=1`: the surface lab (owner 2026-12-10), `b` = the model to open.
 */
export function AssetLab() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('lab') === '1') return <Suspense fallback={null}><SurfaceLab initialModel={params.get('b')} /></Suspense>;
  const tierParam = params.get('tier');
  const tier = tierParam === 'all' ? 'all' : tierParam === '2' ? 2 : tierParam === '3' ? 3 : 1;
  const items = labItems(labTypes(params.get('b')), Number(params.get('cols') ?? (tier === 'all' ? 9 : 6)), tier);
  const zoom = Number(params.get('z') ?? 32);
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--v2-void)' }}>
      <BaseScene items={items} focus={{ x: 0, z: 0, zoom }} />
    </div>
  );
}
