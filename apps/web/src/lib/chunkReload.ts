const KEY = 'astera:chunk-reload-at';
const WINDOW_MS = 60_000;

/**
 * A CODE CHUNK THAT DID NOT ARRIVE IS FETCHED AGAIN BY A FRESH PAGE (Sentry WEB-7/9/A–E).
 *
 * Vite announces every failed dynamic import, and every failed CSS or module preload behind one, as
 * `vite:preloadError`. The files were on the server; the phone's network had dropped the fetch, and
 * Safari keeps a failed module failed, so only a new page load tries again. One reload a minute: a
 * second failure inside that is left to the crash floor and its own reload control.
 */
export function installChunkReload(target: EventTarget, storage: Storage, reload: () => void, now: () => number = Date.now): void {
  target.addEventListener('vite:preloadError', event => {
    const last = Number(storage.getItem(KEY));
    if (Number.isFinite(last) && last > 0 && now() - last < WINDOW_MS) return;
    storage.setItem(KEY, String(now()));
    event.preventDefault();
    reload();
  });
}
