import { act } from '@testing-library/react';
import type * as Fiber from '@react-three/fiber';
import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { WorldCosmeticRing } from '../src/galaxy/CosmeticEffects.js';
import { initialHomeCameraPosition } from '../src/galaxy/follow.js';
import { ringStance } from '../src/galaxy/legendRings/LegendRing.js';
import { LEGEND_RINGS } from '../src/galaxy/legendRings/legendRingLooks.js';

vi.mock('@react-three/fiber', async (load) => {
  const fiber = await load<typeof Fiber>();
  return { ...fiber, useLoader: (_loader: unknown, urls: readonly string[]) => urls.map(() => new THREE.Texture()) };
});

extend({ Group: THREE.Group, Mesh: THREE.Mesh });
afterEach(() => { vi.restoreAllMocks(); });

const node = (z: number, intel: 'RESOLVED' | 'STALE' = 'RESOLVED') => ({ id: 'a', position: [0, 0, z] as [number, number, number], radius: 1, stance: 'self' as const, intel, ringId: 'ring-blades' });
async function stage() {
  const scene = new THREE.Scene(), canvas = document.createElement('canvas'), root = createRoot(canvas);
  await root.configure({
    scene, frameloop: 'never', camera: { position: [0, 0, 0] }, size: { width: 100, height: 100, top: 0, left: 0 },
    gl: () => ({ render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas }),
  });
  let at = 0;
  const show = async (world: ReturnType<typeof node> | null) => {
    let store: ReturnType<typeof root.render> | undefined;
    await act(async () => { store = root.render(world && <WorldCosmeticRing node={world as never} />); await Promise.resolve(); });
    act(() => { store?.getState().advance(at += 1000); });
    const found: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
    scene.traverse(part => { if (part instanceof THREE.Mesh) found.push(part as (typeof found)[number]); });
    return found;
  };
  return { root, show };
}

it('draws a legendary ring in full near its world, simply from afar, and moves it by the clock', async () => {
  const { root, show } = await stage();
  const [part] = LEGEND_RINGS.blades.build([], []);
  try {
    const [near] = await show(node(-5));
    expect(near?.geometry).toBe(part?.shape.full);
    expect(near?.material.uniforms.uTime?.value).toBeGreaterThan(0);
    const [far] = await show(node(-60));
    expect(far?.geometry).toBe(part?.shape.low);
  } finally { await act(async () => { root.unmount(); await Promise.resolve(); }); }
});

it('turns it black and white outside live sight', async () => {
  const { root, show } = await stage();
  try {
    const [seen] = await show(node(-5));
    expect(seen?.material.userData.unseenGrey).toBeUndefined();
    const [unseen] = await show(node(-5, 'STALE'));
    expect(unseen?.material.userData.unseenGrey).toBe(true);
  } finally { await act(async () => { root.unmount(); await Promise.resolve(); }); }
});

it('lets its material go when it leaves, and keeps the shape every other world shares', async () => {
  const { root, show } = await stage();
  try {
    const [mesh] = await show(node(-5));
    const material = vi.spyOn(mesh!.material, 'dispose'), shape = vi.spyOn(mesh!.geometry, 'dispose');
    await show(null);
    expect(material).toHaveBeenCalled();
    expect(shape).not.toHaveBeenCalled();
  } finally { await act(async () => { root.unmount(); await Promise.resolve(); }); }
});

/** A ring that lay flat in the galaxy was seen edge-on from most homes, so its owner never saw what the shop had shown. */
it.each([[0, 0, 0], [9, 0, 0], [-6, 4, 7], [5, -8, -6], [0, 12, 0], [1, -12, 0.5]] as const)('opens to the camera that comes home to a world at %d, %d, %d as it does to the shop', (x, y, z) => {
  const at = [x, y, z] as const;
  const stance = ringStance(at), seen = new THREE.Vector3(...initialHomeCameraPosition(...at)).sub(new THREE.Vector3(...at)).normalize();
  const shop = new THREE.Vector3(0, 2.2, 4.6).normalize();
  expect(seen.applyQuaternion(stance.clone().invert()).distanceTo(shop)).toBeCloseTo(0, 6);
  // Level: it is turned to the eye, never rolled.
  expect(new THREE.Vector3(1, 0, 0).applyQuaternion(stance).y).toBeCloseTo(0, 6);
});

it('turns only a legendary ring to its home view', async () => {
  const { root, show } = await stage();
  try {
    const [mesh] = await show(node(-5));
    let world = mesh?.parent;
    while (world?.parent?.parent) world = world.parent;
    expect(world?.quaternion.angleTo(ringStance([0, 0, -5]))).toBeCloseTo(0, 5);
  } finally { await act(async () => { root.unmount(); await Promise.resolve(); }); }
});
