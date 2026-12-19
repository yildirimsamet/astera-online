import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { FLOAT_CAP, floatAt, floatShown, floatText, tally, type Float, type Tallied } from './floatNumbers.js';
import { SHIP_H } from './siegeFx.js';

/**
 * THE BATTLE'S NUMBERS (owner 2026-12-06; savaş okunabilirliği R4; timing and tallies in `floatNumbers`): a big
 * moment's damage in white (pale gold when heavy) and a mend's "+N" in green, rising over the ship and fading. The same
 * size on the screen at every zoom, so a number reads from where the player watches (UI-03). Drawn over everything,
 * like the health bars.
 */
const HALF = GRID.size / 2;
/** Over the hull. */
const ABOVE = 0.7;
const INK = { HIT: '#f4f6f8', HEAVY: '#fff2b0', HEAL: '#62f0a0' } as const;
/** The picture's height on the screen, CSS px: its digits are about 0.6 of it, 11 px; a heavy one 1.2 times. */
const TALL_PX = { HIT: 18, HEAL: 17 } as const;
const HEAVY_SCALE = 1.2;
const ASPECT = 128 / 48;

export interface NumbersHandle { add: (t: Tallied, now: number) => void; frame: (now: number) => void }

/** A number as a picture: the digits with a hard dark edge, so they read on any ground. */
function picture(text: string, ink: string): THREE.CanvasTexture | null {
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
  g.strokeStyle = '#05080c';
  g.strokeText(text, 64, 26);
  g.fillStyle = ink;
  g.fillText(text, 64, 26);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function BattleNumbers({ ref }: { ref: Ref<NumbersHandle> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const built = useMemo(() => {
    const group = new THREE.Group();
    const sprites = Array.from({ length: FLOAT_CAP.HIT + FLOAT_CAP.HEAL }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, sizeAttenuation: false }));
      sprite.renderOrder = 12;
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
    add: (t, now) => { built.list = tally(built.list, t, now); },
    frame: (now) => {
      built.list = built.list.filter((f) => floatAt(f, now) !== null);
      const shown = built.list.filter(floatShown);
      // A sprite not shrunk by distance is `scale` high in clip space over the projection's own: this many CSS px a unit.
      const perUnit = camera.projectionMatrix.elements[5] * size.height / 2;
      built.sprites.forEach((sprite, i) => {
        const f = shown[i];
        const at = f && floatAt(f, now);
        if (!f || !at) { sprite.visible = false; return; }
        const text = floatText(f);
        const ink = f.tone === 'HEAL' ? INK.HEAL : f.heavy ? INK.HEAVY : INK.HIT;
        const key = `${ink}${text}`;
        if (!built.pictures.has(key)) built.pictures.set(key, picture(text, ink));
        const map = built.pictures.get(key) ?? null;
        if (sprite.material.map !== map) { sprite.material.map = map; sprite.material.needsUpdate = true; }
        sprite.material.opacity = at.alpha;
        const tall = (TALL_PX[f.tone] * (f.heavy ? HEAVY_SCALE : 1) * at.pop) / perUnit;
        sprite.scale.set(tall * ASPECT, tall, 1);
        sprite.position.set(f.x - HALF, (f.h ?? SHIP_H) + ABOVE + at.rise, f.y - HALF);
        sprite.visible = map !== null;
      });
    },
  }), [built, camera, size]);
  return <primitive object={built.group} />;
}
