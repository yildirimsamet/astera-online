import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { FLOAT_MOST, addFloat, floatAt, type Float } from './floatNumbers.js';
import { SHIP_H } from './siegeFx.js';

/**
 * THE REPAIR NUMBERS (owner 2026-12-06; timing in `floatNumbers`): a green "+N" over the ship that was mended, rising and
 * fading. A few small sprites, one text picture per number, drawn over everything like the health bars.
 */
const HALF = GRID.size / 2;
/** The ally green, the same as the health bars. */
const GREEN = '#62f0a0';
/** Over the hull it mended. */
const ABOVE = 0.7;

export interface HealHandle { add: (f: Float) => void; frame: (now: number) => void }

/** A number as a picture: the green digits with a hard dark edge, so they read on any ground. */
function picture(text: string): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.font = '700 34px Saira, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 6;
  g.strokeStyle = '#06100b';
  g.strokeText(text, 64, 26);
  g.fillStyle = GREEN;
  g.fillText(text, 64, 26);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function HealNumbers({ ref }: { ref: Ref<HealHandle> }) {
  const built = useMemo(() => {
    const group = new THREE.Group();
    const sprites = Array.from({ length: FLOAT_MOST }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
      sprite.renderOrder = 12;
      sprite.scale.set(1.3, 0.49, 1);
      sprite.visible = false;
      group.add(sprite);
      return sprite;
    });
    return { group, sprites, pictures: new Map<string, THREE.CanvasTexture | null>(), list: [] as Float[] };
  }, []);
  useLayoutEffect(() => () => {
    for (const s of built.sprites) s.material.dispose();
    for (const t of built.pictures.values()) t?.dispose();
  }, [built]);
  useImperativeHandle(ref, () => ({
    add: (f) => { built.list = addFloat(built.list, f); },
    frame: (now) => {
      built.list = built.list.filter((f) => floatAt(f, now) !== null);
      built.sprites.forEach((sprite, i) => {
        const f = built.list[i];
        const at = f && floatAt(f, now);
        if (!f || !at) { sprite.visible = false; return; }
        if (!built.pictures.has(f.text)) built.pictures.set(f.text, picture(f.text));
        const map = built.pictures.get(f.text) ?? null;
        if (sprite.material.map !== map) { sprite.material.map = map; sprite.material.needsUpdate = true; }
        sprite.material.opacity = at.alpha;
        sprite.position.set(f.x - HALF, (f.h ?? SHIP_H) + ABOVE + at.rise, f.y - HALF);
        sprite.visible = map !== null;
      });
    },
  }), [built]);
  return <primitive object={built.group} />;
}
