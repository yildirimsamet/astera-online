/**
 * Walls in v2 are hidden for the first release (owner 2026-12-17: "Sur'u silmek istemiyorum ama önce sur olmadan
 * yayınlamak istiyorum. Yani silmeden gizleyelim. Begenmezsem geri açarız."): none is sold, placed or built into a
 * template, and what speaks of them is not shown. Flip to `true` to bring them back: no wall rule was deleted.
 */
const V2_WALL_FLAGS: Readonly<{ enabled: boolean }> = { enabled: false };
export const V2_WALLS_ENABLED = V2_WALL_FLAGS.enabled;
