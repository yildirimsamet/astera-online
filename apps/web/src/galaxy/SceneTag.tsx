import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { glyphPath, type GlyphId } from '../game-ui/icons.js';
import { TAG } from './tagSize.js';

/** With the hulls' own numbers, over the hulls (999). */
const ORDER = 999 + 2;
/** Picture pixels per screen pixel at the tag's largest: a phone's own three. */
const SHARP = 3;
const FONT = '700 12px Saira, system-ui, sans-serif';
/** The kit's own colours (`tokens.css`): hostile, metal, outline, ink. */
const COLOUR = { rim: '#ff4d5e', skull: '#ff8a96', ground: '#0e1526', edge: '#02040a', name: '#eef3ff', time: '#b4c0da' } as const;

function drawEmblem(g: CanvasRenderingContext2D, wide: number, emblem: GlyphId): void {
  const left = (wide - TAG.mark) / 2 + 0.75, size = TAG.mark - 1.5, cut = 6;
  g.beginPath();
  g.moveTo(left + cut, 0.75); g.lineTo(left + size, 0.75); g.lineTo(left + size, 0.75 + size - cut); g.lineTo(left + size - cut, 0.75 + size); g.lineTo(left, 0.75 + size); g.lineTo(left, 0.75 + cut);
  g.closePath();
  g.fillStyle = COLOUR.ground;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = COLOUR.rim;
  g.stroke();
  g.save();
  g.translate((wide - 18) / 2, (TAG.mark - 18) / 2);
  g.scale(18 / 24, 18 / 24);
  g.fillStyle = COLOUR.skull;
  g.fill(new Path2D(glyphPath(emblem)), 'evenodd');
  g.restore();
}

/** A foe's emblem on its cut plate, if it has one, and under it the thing's name and its time. */
function draw(canvas: HTMLCanvasElement, name: string, time: string, emblem: GlyphId | undefined): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.font = FONT;
  const words = g.measureText(name).width, clock = time === '' ? 0 : 8 + g.measureText(time).width, wide = Math.ceil(words + clock + 18);
  const top = emblem ? TAG.mark + TAG.gap : 0;
  canvas.width = wide * SHARP;
  canvas.height = (top + TAG.plate) * SHARP;
  g.scale(SHARP, SHARP);
  if (emblem) drawEmblem(g, wide, emblem);
  g.beginPath();
  g.roundRect(0.5, top + 0.5, wide - 1, TAG.plate - 1, 3);
  g.fillStyle = COLOUR.ground;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = COLOUR.edge;
  g.stroke();
  // Setting the size cleared the font.
  g.font = FONT;
  g.textBaseline = 'middle';
  g.fillStyle = COLOUR.name;
  g.fillText(name, 9, top + TAG.plate / 2 + 0.5);
  g.fillStyle = COLOUR.time;
  g.fillText(time, 9 + words + 8, top + TAG.plate / 2 + 0.5);
}

/**
 * A THING'S TAG, IN THE SCENE (owner 2026-12-31). As text over the picture a tag lay on every ship in front of it and stayed as
 * large as near when the camera went away. Here a ship or a world in front hides it and it shrinks with its thing, as the
 * numbers on the ships do; who draws the thing places and sizes it in every frame (`tagSize.ts`).
 */
export function SceneTag({ sprite, name, time, emblem, onPointerUp }: {
  sprite: RefObject<THREE.Sprite | null>; name: string; time: string; emblem?: GlyphId; onPointerUp: (event: ThreeEvent<PointerEvent>) => void;
}) {
  const material = useMemo(() => new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: 0 }), []);
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    draw(canvas, name, time, emblem);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    material.map = texture;
    // The first picture brings the map into the program; the later ones only change it.
    material.needsUpdate = true;
    material.userData.aspect = canvas.width / canvas.height;
    return () => { texture.dispose(); };
  }, [material, name, time, emblem]);
  useEffect(() => () => { material.dispose(); }, [material]);
  return <sprite ref={sprite} material={material} renderOrder={ORDER} visible={false} name="scene-tag" onPointerUp={onPointerUp} />;
}
