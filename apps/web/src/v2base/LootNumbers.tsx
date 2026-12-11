import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CHUNK_LOOK } from './lootCargo.js';
import { NUMBER_S, numberAt, numberText, type LootNumber } from './lootNumbers.js';
import { ROCKET_H, SCALE } from './rocket.js';

/**
 * THE LOOT NUMBERS, DRAWN (timing and sums in `lootNumbers.ts`): "+1,2K" in the ore's colour with a hard dark edge, over the
 * rocket's nose, rising a tile and fading. Six sprites at most, one text picture per figure, drawn over everything like the bars.
 */
const MOST = 6;
const OVER = ROCKET_H * SCALE + 0.6;

/** A figure as a picture: the ore's colour with a hard dark edge, so it reads on any ground. */
function picture(text: string, color: string): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.font = '700 46px Saira, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 8;
  g.strokeStyle = '#07090c';
  g.strokeText(text, 96, 34);
  g.fillStyle = color;
  g.fillText(text, 96, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export interface LootNumbersHandle { group: THREE.Group; add: (n: LootNumber) => void; frame: (now: number) => void; clear: () => void }

export function useLootNumbers(): LootNumbersHandle {
  const built = useMemo(() => {
    const group = new THREE.Group();
    const sprites = Array.from({ length: MOST }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
      sprite.renderOrder = 12;
      sprite.scale.set(3.3, 1.1, 1);
      sprite.visible = false;
      group.add(sprite);
      return sprite;
    });
    return { group, sprites, pictures: new Map<string, THREE.CanvasTexture | null>(), list: [] as LootNumber[] };
  }, []);
  useLayoutEffect(() => () => {
    for (const s of built.sprites) s.material.dispose();
    for (const t of built.pictures.values()) t?.dispose();
  }, [built]);
  return useMemo(() => ({
    group: built.group,
    add: (n) => { built.list = [...built.list, n].slice(-MOST); },
    clear: () => { built.list = []; for (const s of built.sprites) s.visible = false; },
    frame: (now) => {
      built.list = built.list.filter((n) => now - n.born < NUMBER_S);
      built.sprites.forEach((sprite, i) => {
        const n = built.list[i];
        const at = n && numberAt(n, now);
        if (!n || !at) { sprite.visible = false; return; }
        const text = numberText(n.amount);
        const key = `${n.kind}:${text}`;
        if (!built.pictures.has(key)) built.pictures.set(key, picture(text, CHUNK_LOOK.vein[n.kind]));
        const map = built.pictures.get(key) ?? null;
        if (sprite.material.map !== map) { sprite.material.map = map; sprite.material.needsUpdate = true; }
        sprite.material.opacity = at.alpha;
        sprite.position.set(n.x, OVER + at.rise, n.z);
        sprite.visible = map !== null;
      });
    },
  }), [built]);
}
