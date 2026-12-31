// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { COMMANDER_HULLS, type CommanderHull } from '@astera/rules/base2d';
import { GALAXY_COMMANDER_SHIPS } from '../src/arena/hangar/shipModels.js';
import { createCommanderHull } from '../src/galaxy/commanderAppearance.js';
import { COMMANDER_ENGINES } from '../src/v2base/commanderEngines.js';
import { COMMANDER_LIGHT_MODEL } from '../src/v2base/commanderRunway.js';
import { bakeHull } from '../src/v2base/hullModel.js';
import { TEAM_MARK, commanderBorder } from '../src/v2base/shipLook.js';

/**
 * THE COMMANDER SHIPS' ENGINES AND PAINT (owner 2026-12-31): the fire comes out of the engines' own mouths from every side,
 * and a ship wears the same paint at the base, in the galaxy and in the fight.
 */
const scenes = {} as Record<CommanderHull, THREE.Object3D>;
beforeAll(async () => {
  await MeshoptDecoder.ready;
  for (const hull of COMMANDER_HULLS) {
    const file = readFileSync(`public${COMMANDER_LIGHT_MODEL[hull]}`), length = file.readUInt32LE(12);
    // The shape alone: its pictures need a browser.
    const json = JSON.parse(file.subarray(20, 20 + length).toString('utf8')) as Record<string, unknown>;
    json.images = json.textures = json.samplers = undefined;
    json.extensionsUsed = json.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
    json.materials = [{ name: 'skin' }];
    const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
    const bin = file.subarray(20 + length), glb = Buffer.alloc(20 + head.length + bin.length);
    glb.writeUInt32LE(0x46546c67, 0); glb.writeUInt32LE(2, 4); glb.writeUInt32LE(glb.length, 8); glb.writeUInt32LE(head.length, 12); glb.writeUInt32LE(0x4e4f534a, 16);
    head.copy(glb, 20); bin.copy(glb, 20 + head.length);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    scenes[hull] = (await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')).scene;
  }
});

/** Every corner of the hull, in the space of `fit`. */
function corners(scene: THREE.Object3D, fit = new THREE.Matrix4()): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const at = (part.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < at.count; i += 1) out.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(part.matrixWorld).applyMatrix4(fit));
  });
  return out;
}

/** The mouth sits in a ring of the hull: metal on all four sides of it, its rim at most a hair behind it. */
function sitsInANozzle(hull: readonly THREE.Vector3[], mouth: THREE.Vector3, radius: number, back: 1 | -1): void {
  const near = hull.filter((p) => Math.hypot(p.x - mouth.x, p.y - mouth.y) < radius * 1.8 && Math.abs(p.z - mouth.z) < radius);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    expect(near.some((p) => (p.x - mouth.x) * dx + (p.y - mouth.y) * dy > radius * 0.6)).toBe(true);
  }
  const rim = Math.max(...near.map((p) => (p.z - mouth.z) * back));
  expect(rim).toBeGreaterThanOrEqual(0);
  expect(rim).toBeLessThan(radius * 0.6);
}

describe('the fire comes out of the engines', () => {
  it.each(COMMANDER_HULLS)('%s burns at every mouth its model has', (hull) => {
    const { mouths, radius } = COMMANDER_ENGINES[hull];
    expect(mouths).toHaveLength({ AKINCI: 2, HISAR: 6, KILAVUZ: 3 }[hull]);
    const metal = corners(scenes[hull]);
    for (const at of mouths) sitsInANozzle(metal, new THREE.Vector3(...at), radius, 1);
  });

  it.each(COMMANDER_HULLS)('%s keeps them in the fight, where its hull is baked to another size and turned round', (hull) => {
    const { geometry, fit } = bakeHull(scenes[hull], '-z');
    const { mouths, radius } = COMMANDER_ENGINES[hull];
    const at = geometry.getAttribute('position'), metal: THREE.Vector3[] = [];
    for (let i = 0; i < at.count; i += 1) metal.push(new THREE.Vector3().fromBufferAttribute(at, i));
    for (const mouth of mouths) sitsInANozzle(metal, new THREE.Vector3(...mouth).applyMatrix4(fit), radius * fit.getMaxScaleOnAxis(), -1);
  });

  it('and in the galaxy, on the ship as it is drawn there', () => {
    for (const [ship, hull] of [['akinci', 'AKINCI'], ['muhafiz', 'HISAR'], ['kilavuz', 'KILAVUZ']] as const) {
      const model = GALAXY_COMMANDER_SHIPS[ship];
      const fit = new THREE.Matrix4().makeRotationY(model.normalize?.yaw ?? 0).scale(new THREE.Vector3().setScalar(model.normalize?.scale ?? 1));
      expect(model.engines).toHaveLength(COMMANDER_ENGINES[hull].mouths.length);
      for (const at of model.engines) sitsInANozzle(corners(scenes[hull], fit), new THREE.Vector3(...at), model.nozzle, -1);
    }
  });
});

describe('one paint everywhere', () => {
  it('mine is bordered in its own paint in the fight as on its pad, a rival’s in red', () => {
    for (const hull of COMMANDER_HULLS) {
      expect(commanderBorder(hull, true).getHexString()).toBe(new THREE.Color(TEAM_MARK.DEFENSE).getHexString());
      expect(commanderBorder(hull, false).getHexString()).not.toBe(new THREE.Color(TEAM_MARK.ATTACK).getHexString());
    }
    expect(new Set(COMMANDER_HULLS.map((hull) => commanderBorder(hull, false).getHexString())).size).toBe(3);
  });

  it('the galaxy paints nothing over the hull’s own marks', () => {
    const source = new THREE.Group();
    source.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#c0392b' })));
    const { scene } = createCommanderHull(source, { lift: 0.8 });
    const skin = (scene.children[0] as THREE.Mesh).material as THREE.Material;
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <emissivemap_fragment>' };
    skin.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('uLift');
    expect(shader.fragmentShader).not.toContain('diffuseColor.rgb =');
  });
});
