"""
The battle decks' material (savaş kalbi §12 Z2), from its source art in assets/source/ground/: scaled to 1024, and a
normal map derived from its brightness (wrap-aware, so it tiles too). The land and the base's floor: tools/moonbase. Out: apps/web/public/assets/v2base/ground/<name>.webp, <name>-n.webp.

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
# name: (source, normal strength). Owner 2026-12-17: the battle deck is calm plates (tools/v2-deck.py), no stripes or
# arrows under the fight.
GROUNDS = {'deck': ('deck-1.png', 7.0)}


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
    for name, (file, strength) in GROUNDS.items():
        if only and name not in only:
            continue
        img = Image.open(SRC / file).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
        a = np.asarray(img).astype(np.float32) / 255
        Image.fromarray((a * 255).round().astype(np.uint8)).save(OUT / f'{name}.webp', quality=86, method=6)
        Image.fromarray((normals(a, strength) * 255).round().astype(np.uint8)).save(OUT / f'{name}-n.webp', quality=90, method=6)
        print(name, 'done')


if __name__ == '__main__':
    main(sys.argv[1:])
