const KEY = 'astera:share:sent';
/** The server takes no older post (`RECENT_MS`). */
const KEPT_MS = 7 * 86_400_000;

/** X was opened with a battle: until its link is brought back, the Rewards page takes it, beside sharing again (X may have been left without a post). Kept on this phone. */
export const keepSent = (): void => { localStorage.setItem(KEY, String(Date.now())); };
export const forgetSent = (): void => { localStorage.removeItem(KEY); };
/** When X was opened with it (ms); 0: it was not. */
export const sentAt = (): number => Number(localStorage.getItem(KEY));
export function sentWaiting(): boolean {
  const at = sentAt();
  return at > 0 && Date.now() - at < KEPT_MS;
}
/** X was opened by the game's last run, moments before this one began. */
const JUST_MS = 30 * 60_000;
export function sentBeforeStart(): boolean {
  const ago = performance.timeOrigin - sentAt();
  return ago > 0 && ago < JUST_MS;
}
