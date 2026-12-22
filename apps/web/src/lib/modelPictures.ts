import * as THREE from 'three';
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js';

/**
 * THE MODELS' PICTURES OUTLIVE A LOST GPU (a player's black base on an iPhone, 2026-12-22). three.js decodes them as
 * ImageBitmaps, and Safari holds a bitmap's pixels in its GPU process: when the phone takes the GPU back they are
 * gone, and the restored context gets zeros, a black model. A plain image keeps its file in the page and is decoded
 * again, and it does not hold a second full-size copy next to the texture. Elsewhere bitmaps stay: they decode off
 * the main thread and survive.
 */
export const losesBitmapsWithGpu = (userAgent: string): boolean => userAgent.includes('AppleWebKit/') && !userAgent.includes('Chrome/');

/** A GLTFLoader plugin: this model's pictures load as images. */
const asImages = (parser: GLTFParser): { name: string } => {
  const images = new THREE.TextureLoader(parser.options.manager);
  images.setCrossOrigin(parser.options.crossOrigin);
  images.setRequestHeader(parser.options.requestHeader);
  parser.textureLoader = images;
  return { name: 'model-pictures-as-images' };
};

let installed = false;
/** Every GLTFLoader's pictures, where the browser needs it. Safe to call from every scene. */
export function installModelPictures(): void {
  if (installed || !losesBitmapsWithGpu(navigator.userAgent)) return;
  installed = true;
  const { parse } = GLTFLoader.prototype; // eslint-disable-line @typescript-eslint/unbound-method -- re-bound with apply below
  GLTFLoader.prototype.parse = function lasting(this: GLTFLoader, ...args) {
    this.register(asImages);
    parse.apply(this, args);
  };
}
