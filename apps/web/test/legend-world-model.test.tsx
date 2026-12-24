import { act } from '@testing-library/react';
import type * as Fiber from '@react-three/fiber';
import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { PlanetSkinModel } from '../src/galaxy/PlanetSkinModel.js';

vi.mock('@react-three/fiber', async (load) => {
  const fiber = await load<typeof Fiber>();
  return { ...fiber, useLoader: (_loader: unknown, urls: readonly string[]) => urls.map(() => new THREE.Texture()) };
});

extend({ InstancedMesh: THREE.InstancedMesh, SphereGeometry: THREE.SphereGeometry, MeshBasicMaterial: THREE.MeshBasicMaterial });

const world = (id: string, intel: 'RESOLVED' | 'UNKNOWN', z: number) => ({ id, position: [0, 0, z] as [number, number, number], radius: 1, stance: 'self' as const, intel });
const bodies = (scene: THREE.Scene): THREE.InstancedMesh[] => {
  const found: THREE.InstancedMesh[] = [];
  const isInstanced = (node: THREE.Object3D): node is THREE.InstancedMesh => node instanceof THREE.InstancedMesh;
  scene.traverse(node => { if (isInstanced(node) && node.name.startsWith('planet-skin-models')) found.push(node); });
  return found;
};

afterEach(() => { vi.restoreAllMocks(); });

async function stage() {
  const scene = new THREE.Scene(), canvas = document.createElement('canvas');
  const root = createRoot(canvas);
  await root.configure({
    scene, frameloop: 'never', size: { width: 100, height: 100, top: 0, left: 0 },
    gl: () => ({ render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas }),
  });
  return { scene, root };
}

it('draws a legendary world near and far with one shape each and lets its materials go when it leaves', async () => {
  const { scene, root } = await stage();
  try {
    let store: ReturnType<typeof root.render> | undefined;
    await act(async () => {
      store = root.render(<PlanetSkinModel skinId="planet-helios" status="NORMAL" galaxyLod
        nodes={[world('near', 'RESOLVED', -5), world('far', 'RESOLVED', -300)]} />);
      await Promise.resolve();
    });
    act(() => { store?.getState().advance(1000); });
    const drawn = bodies(scene);
    // Star, cage and light: each once near, once far.
    expect(drawn).toHaveLength(6);
    expect(drawn.map(mesh => mesh.count)).toEqual([1, 1, 1, 1, 1, 1]);
    const released = drawn.map(mesh => vi.spyOn(mesh.material as THREE.Material, 'dispose'));
    const shapes = drawn.map(mesh => vi.spyOn(mesh.geometry, 'dispose'));
    await act(async () => { root.render(null); await Promise.resolve(); });
    for (const dispose of released) expect(dispose).toHaveBeenCalled();
    for (const dispose of shapes) expect(dispose).not.toHaveBeenCalled();
  } finally {
    await act(async () => { root.unmount(); await Promise.resolve(); });
  }
});

it('draws seen and unseen worlds apart, so only the unseen one is grey', async () => {
  const { scene, root } = await stage();
  try {
    await act(async () => {
      root.render(<PlanetSkinModel skinId="planet-tempest" status="NORMAL" galaxyLod nodes={[world('a', 'RESOLVED', -5), world('b', 'UNKNOWN', -6)]} />);
      await Promise.resolve();
    });
    const grey = bodies(scene).map(mesh => (mesh.material as THREE.Material).userData.unseenGrey === true);
    expect(grey.filter(Boolean)).toHaveLength(2);
    expect(grey.filter(value => !value)).toHaveLength(2);
  } finally {
    await act(async () => { root.unmount(); await Promise.resolve(); });
  }
});
