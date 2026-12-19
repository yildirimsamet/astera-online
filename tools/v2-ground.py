"""
The v2 ground's materials (savaş kalbi §12 Z2), from the owner's source art in assets/source/ground/:
each picture made seamless (a half-turned copy blended in over its edges), scaled to 1024, and a normal map derived
from its brightness (wrap-aware, so it tiles too). Out: apps/web/public/assets/v2base/ground/<name>.webp, <name>-n.webp.

  python3 -I tools/v2-ground.py [name ...]   (only these grounds; all when none is named)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/source/ground'
OUT = ROOT / 'apps/web/public/assets/v2base/ground'
SIZE = 1024
# name: (source, blend the edges?, normal strength). The decks' seams already meet; their plates must not ghost.
# Owner 2026-12-08: the first pebbly ground read as mud and shimmered at phone zoom; these are calm, wide surfaces.
GROUNDS = {
    'wild': ('dust-1.png', True, 3.0), 'wild2': ('dust-2.png', True, 3.0),
    # The base waits for a calmer, gridless ground (slab-1 until then). Owner 2026-12-17: the battle deck is calm plates
    # (tools/v2-deck.py), no stripes or arrows under the fight.
    'build': ('slab-1.png', False, 7.0), 'deck': ('deck-1.png', False, 7.0),
}
EDGE = 0.14


def seamless(a: np.ndarray) -> np.ndarray:
    """Blend in a copy turned half over (its seams lie in the middle) where the picture nears its own edges."""
    h, w = a.shape[:2]
    rolled = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    u = np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w * EDGE)
    v = np.minimum(np.arange(h), h - 1 - np.arange(h)) / (h * EDGE)
    k = 1 - np.clip(np.minimum(u[None, :], v[:, None]), 0, 1)
    k = (k * k * (3 - 2 * k))[..., None]
    return a * (1 - k) + rolled * k


def normals(a: np.ndarray, strength: float) -> np.ndarray:
    lum = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
    b = (lum + np.roll(lum, 1, 0) + np.roll(lum, -1, 0) + np.roll(lum, 1, 1) + np.roll(lum, -1, 1)) / 5
    dx = (np.roll(b, -1, 1) - np.roll(b, 1, 1)) * 0.5
    dy = (np.roll(b, -1, 0) - np.roll(b, 1, 0)) * 0.5
    n = np.stack([-dx * strength, dy * strength, np.ones_like(b)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def main(only: list[str]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (file, blend, strength) in GROUNDS.items():
        if only and name not in only:
            continue
        img = Image.open(SRC / file).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
        a = np.asarray(img).astype(np.float32) / 255
        if blend:
            a = seamless(a)
        Image.fromarray((a * 255).round().astype(np.uint8)).save(OUT / f'{name}.webp', quality=86, method=6)
        Image.fromarray((normals(a, strength) * 255).round().astype(np.uint8)).save(OUT / f'{name}-n.webp', quality=90, method=6)
        print(name, 'done')


if __name__ == '__main__':
    main(sys.argv[1:])
