/** The page has had nothing to do for a moment (or 4 s have gone): `run` once. Returns the way to call it off. */
export function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback !== 'function') {
    const timer = window.setTimeout(run, 1500);
    return () => { window.clearTimeout(timer); };
  }
  const id = window.requestIdleCallback(run, { timeout: 4000 });
  return () => { window.cancelIdleCallback(id); };
}
