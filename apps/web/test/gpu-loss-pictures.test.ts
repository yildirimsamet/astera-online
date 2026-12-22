import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { installModelPictures, losesBitmapsWithGpu } from '../src/lib/modelPictures.js';
import { bakeLight, renewLights } from '../src/v2base/bakedLight.js';
import { renewBaseLights } from '../src/v2base/BuildingModels.js';

/**
 * AN IPHONE'S BASE STOOD PITCH BLACK (a player's screenshot, 2026-12-22). Safari keeps an ImageBitmap's pixels in its
 * GPU process: when the phone takes the GPU back they are gone, and three.js then uploads the models' pictures again
 * as zeros. The ground, whose pictures are plain images, stayed right. The reflections baked on the lost GPU went too.
 */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.2 Mobile/15E148 Safari/604.1';
const IPHONE_IN_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.0.0 Mobile/15E148 Safari/604.1';
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0';

describe('which browsers lose a bitmap with the GPU', () => {
  it.each([IPHONE, IPHONE_IN_APP, IPHONE_CHROME, MAC_SAFARI])('Safari and every browser on an iPhone: %s', (ua) => {
    expect(losesBitmapsWithGpu(ua)).toBe(true);
  });
  it.each([ANDROID, FIREFOX])('not the others: %s', (ua) => {
    expect(losesBitmapsWithGpu(ua)).toBe(false);
  });
});

describe('the models keep their pictures where a lost GPU cannot reach them', () => {
  const { parse } = GLTFLoader.prototype; // eslint-disable-line @typescript-eslint/unbound-method -- put back as it was
  afterEach(() => { GLTFLoader.prototype.parse = parse; vi.unstubAllGlobals(); });

  const pictureLoader = async (ua: string): Promise<unknown> => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('unused')));
    vi.stubGlobal('navigator', { userAgent: ua });
    installModelPictures();
    const seen: GLTFParser[] = [];
    const loader = new GLTFLoader().register((parser) => { seen.push(parser); return { name: 'seen' }; });
    await loader.parseAsync(JSON.stringify({ asset: { version: '2.0' }, scenes: [{}], scene: 0 }), '');
    return seen[0]?.textureLoader;
  };

  it('on an iPhone they are plain images', async () => {
    expect(await pictureLoader(IPHONE)).toBeInstanceOf(THREE.TextureLoader);
  });
  it('elsewhere they stay bitmaps, decoded off the main thread', async () => {
    expect(await pictureLoader(ANDROID)).toBeInstanceOf(THREE.ImageBitmapLoader);
  });
});

describe('the reflections are baked again when the GPU comes back', () => {
  const gl = {} as THREE.WebGLRenderer; // the bakes below never touch it
  const target = () => new THREE.WebGLRenderTarget(4, 4);
  const mesh = (envMap: THREE.Texture | null) => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ envMap }));

  it('every material in the scene gets the new bake of its own light, each light baked once', () => {
    const room = vi.fn(target), sky = vi.fn(target);
    const roomLight = bakeLight(gl, room), skyLight = bakeLight(gl, sky);
    const a = mesh(roomLight), b = mesh(roomLight), ship = mesh(skyLight), plain = mesh(null);
    const shared = new THREE.Mesh(new THREE.BufferGeometry(), a.material);
    const scene = new THREE.Scene().add(a, b, shared, ship, plain);
    const renewed = renewLights(gl, scene);
    expect(room).toHaveBeenCalledTimes(2);
    expect(sky).toHaveBeenCalledTimes(2);
    expect(a.material.envMap).not.toBe(roomLight);
    expect(a.material.envMap).toBe(renewed.get(roomLight));
    expect(b.material.envMap).toBe(a.material.envMap);
    expect(ship.material.envMap).toBe(renewed.get(skyLight));
    expect(plain.material.envMap).toBeNull();
  });

  it('a second loss bakes them again', () => {
    const room = vi.fn(target);
    const a = mesh(bakeLight(gl, room));
    const scene = new THREE.Scene().add(a);
    renewLights(gl, scene);
    const second = a.material.envMap;
    renewLights(gl, scene);
    expect(room).toHaveBeenCalledTimes(3);
    expect(a.material.envMap).not.toBe(second);
  });

  it('a reflection that is not one of these bakes is left alone', () => {
    const picture = new THREE.Texture();
    const a = mesh(picture);
    expect(renewLights(gl, new THREE.Scene().add(a)).size).toBe(0);
    expect(a.material.envMap).toBe(picture);
  });
});

describe('the shadows are drawn again when the GPU comes back', () => {
  it('a base with nothing moving asks for them once more: their map was on the lost GPU', () => {
    const shadowMap = { needsUpdate: false };
    const gl = { shadowMap } as unknown as THREE.WebGLRenderer;
    renewBaseLights(gl, new THREE.Scene());
    expect(shadowMap.needsUpdate).toBe(true);
  });
});

describe('both are where the scenes are', () => {
  const source = (path: string): string => readFileSync(resolve(__dirname, '../src', path), 'utf8');
  it('the base and the galaxy ask for lasting model pictures', () => {
    expect(source('v2base/BaseScene.tsx')).toMatch(/^installModelPictures\(\);$/m);
    expect(source('galaxy/GalaxyCanvas.tsx')).toMatch(/^installModelPictures\(\);$/m);
  });
  it('the base renews its lights on every restore, not only after a throw', () => {
    expect(source('v2base/BaseScene.tsx')).toMatch(/addEventListener\('webglcontextrestored', renew\)/);
  });
  it('what the base, its ships and its rocket mirror can be baked again', () => {
    for (const file of ['BuildingModels.tsx', 'Hulls.tsx', 'rocketLook.ts']) {
      expect(source(`v2base/${file}`)).toMatch(/bakeLight\(gl, /);
      expect(source(`v2base/${file}`)).not.toMatch(/new THREE\.PMREMGenerator/);
    }
  });
});
