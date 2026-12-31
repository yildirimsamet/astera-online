/** Its longest side in the galaxy's own units. */
export const SIGNAL_SIZE = 0.62;
/** How far out its echo runs, in its own size; and how far away still, in pixels: the smallest mark an eye and a finger find. */
const ECHO_REACH = 2.4;
const ECHO_LEAST = 24;
const HIT_LEAST = 40;
/** How large a signal's echo and its place to touch stand on the screen (px), for a thing drawn `thing` pixels long. */
export const signalSizes = (thing: number): { echo: number; hit: number } => ({ echo: Math.max(ECHO_LEAST, thing * ECHO_REACH), hit: Math.max(HIT_LEAST, thing * 1.2) });
