import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { bottomCover, rightCover, topCover } from '../lib/cover.js';

/** How much of the remaining gap one frame closes: a quarter-second glide, no bounce. */
const EASE = 0.18;

/**
 * THE CAMERA'S SUBJECT STAYS IN WHAT IS STILL OPEN. E11 · K10.
 *
 * On a wide screen a page docks as a column over the right of the galaxy, and the camera
 * kept centring its subject on the full width: the selected world, or home, sat under the
 * page's edge. This shifts the view — the projection, not the camera — by half of what a
 * right-docked page covers (`rightCover`), so the subject sits in the middle of the open
 * part. Taps, labels and the composer read the same projection, so they stay true.
 *
 * The pages are found in the DOM (both sheet kits mark `data-sheet-panel`), because they
 * are opened from the shell, from the galaxy and from inside other pages alike. Reads are
 * batched to one per animation frame. Cosmetic trials also reserve the bottom control
 * area, so the inspected world stays in the open part of a phone's sky; a pirate fleet's
 * card does the same, since the fleet is wider than any one world. `overCard`: so does
 * whichever card is open, for a subject that fills the width.
 */
export function ViewOffset({ overCard = false }: { overCard?: boolean }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const target = useRef(0);
  const current = useRef(0);
  const bottomTarget = useRef(0);
  const bottomCurrent = useRef(0);
  const applied = useRef<{ width: number; height: number; offset: number; offsetY: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    const read = (): void => {
      frame = 0;
      const pages = document.querySelectorAll('[data-sheet-panel]');
      const trialPanels = document.querySelectorAll(overCard ? '[data-cosmetic-trial], .gk-focus' : '[data-cosmetic-trial], .gk-focus:has(.pirate-card__art)');
      // Nothing can cover the galaxy: no box to read, and no layout forced on every DOM change.
      const open = pages.length > 0 || trialPanels.length > 0;
      const canvas = open ? gl.domElement.getBoundingClientRect() : null;
      const next = canvas ? rightCover(canvas, [...pages].map((panel) => panel.getBoundingClientRect())) : 0;
      const covered = canvas ? bottomCover(canvas, [...trialPanels].map((panel) => panel.getBoundingClientRect())) : 0;
      // A subject that fills the width stands in the middle between the marks at the top and the card.
      const marks = canvas && overCard && covered > 0 ? document.querySelector("[data-hud-tour='status']") : null;
      const nextBottom = canvas && marks ? covered - topCover(canvas, marks.getBoundingClientRect()) : covered;
      if (next !== target.current || nextBottom !== bottomTarget.current) {
        target.current = next;
        bottomTarget.current = nextBottom;
        invalidate();
      }
    };
    const schedule = (): void => {
      if (frame === 0) frame = requestAnimationFrame(read);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [gl, invalidate, overCard]);

  useFrame(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const goal = target.current;
    const gap = goal - current.current;
    current.current = Math.abs(gap) < 0.5 ? goal : current.current + gap * EASE;
    const offset = current.current / 2;
    const bottomGap = bottomTarget.current - bottomCurrent.current;
    bottomCurrent.current = Math.abs(bottomGap) < .5 ? bottomTarget.current : bottomCurrent.current + bottomGap * EASE;
    const offsetY = bottomCurrent.current / 2;
    const last = applied.current;
    // Re-applied on a resize too: the offset is in pixels of a size that has changed.
    if (last?.offset === offset && last.offsetY === offsetY && last.width === size.width && last.height === size.height) return;
    if (offset === 0 && offsetY === 0) camera.clearViewOffset();
    else camera.setViewOffset(size.width, size.height, offset, offsetY, size.width, size.height);
    applied.current = { width: size.width, height: size.height, offset, offsetY };
    if (current.current !== goal || bottomCurrent.current !== bottomTarget.current) invalidate();
  });

  return null;
}
