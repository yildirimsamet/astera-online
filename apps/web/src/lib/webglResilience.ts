/**
 * WHAT A PHONE DOES TO THE GPU, AND HOW THE GAME RIDES IT OUT (Sentry WEB-N/P/Q/R, iOS 18.7, 2026-12-21).
 *
 * Whether a canvas's WebGL context is gone right now. The flag is set the moment the browser takes the
 * context; its `webglcontextlost` event runs later, as a separate task, so this is the only honest check.
 */
export function contextLost(canvas: HTMLCanvasElement): boolean {
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  return gl?.isContextLost() === true;
}

/**
 * A RESTORE THAT FINDS THE CONTEXT LOST AGAIN NEVER REACHES THE SCENE (WEB-Q/R). Safari can hand the
 * context back and take it again before the `webglcontextrestored` event runs; three.js's re-init and the
 * scenes' light bakes then run on a dead context and throw. Caught on the way down (capture on the
 * window runs before the canvas's own listeners) and stopped: the second loss's event follows and three
 * marks the context lost; the next real restore goes through. Returns how to take it off again.
 */
export function installContextRestoreGuard(target: Window): () => void {
  const guard = (event: Event): void => {
    if (event.target instanceof HTMLCanvasElement && contextLost(event.target)) event.stopImmediatePropagation();
  };
  target.addEventListener('webglcontextrestored', guard, { capture: true });
  return () => { target.removeEventListener('webglcontextrestored', guard, { capture: true }); };
}
