/** How long the same refusal stays silent while a finger is held on it. */
const HUSH_MS = 2000;
/** A gap this long between two tries is a new press, not the same held one. */
const NEW_PRESS_MS = 400;

/** A held finger tries seven times a second: it is told why nothing lands once, not seven times a second. */
export class Hush {
  private code = '';
  private told = -Infinity;
  private tried = -Infinity;

  heard(code: string, now: number): boolean {
    const held = code === this.code && now - this.tried < NEW_PRESS_MS;
    this.tried = now;
    if (held && now - this.told < HUSH_MS) return false;
    this.code = code;
    this.told = now;
    return true;
  }
}
