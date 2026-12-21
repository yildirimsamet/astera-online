import * as THREE from 'three';

const IMAGE_RETRY_MS = 1000;
type ImageLoad = THREE.ImageLoader['load'];

/**
 * AN IMAGE THAT FAILS ONCE IS FETCHED AGAIN (WEB-P). A phone's network or memory can drop one texture
 * that is fine on the server, and a failed texture throws the whole scene. One more try after a second;
 * a second failure is told as before.
 */
export function retryImageOnce(load: ImageLoad, wait: (again: () => void) => void = (again) => { setTimeout(again, IMAGE_RETRY_MS); }): ImageLoad {
  return function retrying(this: THREE.ImageLoader, url, onLoad, onProgress, onError) {
    return load.call(this, url, onLoad, onProgress, () => {
      wait(() => { load.call(this, url, onLoad, onProgress, onError); });
    });
  };
}

let imagesRetry = false;
/** Every three.js image (and so every `TextureLoader` texture) gets its one retry. Safe to call from every scene. */
export function installImageRetry(): void {
  if (imagesRetry) return;
  imagesRetry = true;
  const { load } = THREE.ImageLoader.prototype; // eslint-disable-line @typescript-eslint/unbound-method -- re-bound with call in retryImageOnce
  THREE.ImageLoader.prototype.load = retryImageOnce(load);
}
