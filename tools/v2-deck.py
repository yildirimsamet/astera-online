"""
The battle deck's source picture (savaş okunabilirliği R9, owner 2026-12-17): large steel plates laid from one calm metal
material (agy, assets/source/ground/deck-metal.jpg), each plate turned and toned a little, a thin dark seam between them.
The seams lie on the picture's own edges, so the deck tiles with no blend. Out: assets/source/ground/deck-1.png, which
tools/v2-ground.py turns into the game's deck.webp and its normal map.

  python3 -I tools/v2-deck.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/source/ground'
# The picture covers 24 tiles (Ground.tsx SPAN.deck); 3 plates a side, so each plate is 8 tiles.
PLATES = 3
PLATE_PX = 1024
TILE_PX = PLATES * PLATE_PX / 24
# Seam: dark at its middle, fading out over its half width; a faint lighter lip where the plate's edge is cut.
SEAM_HALF = 0.035 * TILE_PX
SHOULDER = 0.03 * TILE_PX
SEAM_DARK = 0.45
LIP = 1.05
# Laid out at a full material per plate, kept at this size (tools/v2-ground.py makes the game's 1024 from it).
SAVE_PX = 2048
# Each plate's tone, at most this far off the material's.
TONE = 0.04


def plate(material: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    a = np.rot90(material, int(rng.integers(4)))
    if rng.random() < 0.5:
        a = a[:, ::-1]
    return a * (1 + rng.uniform(-TONE, TONE))


def seam_profile(size: int) -> np.ndarray:
    """How much of the plate's light each pixel keeps, by its distance from the nearest plate edge."""
    x = np.arange(size) + 0.5
    d = np.minimum(x, size - x)
    seam = np.where(d < SEAM_HALF, SEAM_DARK + (1 - SEAM_DARK) * (1 - np.cos(np.pi * d / SEAM_HALF)) / 2, 1.0)
    lip = np.where((d >= SEAM_HALF) & (d < SEAM_HALF + SHOULDER), LIP, 1.0)
    return seam * lip


def main() -> None:
    material = np.asarray(Image.open(SRC / 'deck-metal.jpg').convert('RGB').resize((PLATE_PX, PLATE_PX), Image.LANCZOS)).astype(np.float32) / 255
    rng = np.random.default_rng(17)
    rows = [np.concatenate([plate(material, rng) for _ in range(PLATES)], 1) for _ in range(PLATES)]
    deck = np.concatenate(rows, 0)
    p = seam_profile(PLATE_PX)
    edge = p[:, None] * p[None, :]
    deck *= np.tile(edge, (PLATES, PLATES))[..., None]
    out = Image.fromarray((np.clip(deck, 0, 1) * 255).round().astype(np.uint8)).resize((SAVE_PX, SAVE_PX), Image.LANCZOS)
    out.save(SRC / 'deck-1.png')
    print('deck-1.png', SAVE_PX, 'x', SAVE_PX)


if __name__ == '__main__':
    main()
