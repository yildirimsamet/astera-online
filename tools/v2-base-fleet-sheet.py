#!/usr/bin/env python3
"""THE v2 FLEET'S PICTURES, STEP 3 (see tools/v2-base-fleet.mjs): the frames in one sheet, two rows for each ship in
`SHIP_TYPES` order, 12 headings across, `apps/web/public/assets/v2base/fleet-sheet.webp`.

    python3 -I tools/v2-base-fleet-sheet.py <dir>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

FRAMES = Path(sys.argv[1]).expanduser() / 'frames'
OUT = Path(__file__).resolve().parent.parent / 'apps/web/public/assets/v2base/fleet-sheet.webp'
SHIPS = ['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'REPAIR', 'ASSASSIN', 'VORTEX', 'EMP']
TURNS, ACROSS, CELL = 24, 12, 160


def shrink(im):
    """To a cell by its light, not its paint: a clear pixel gives its neighbours no colour."""
    a = np.asarray(im.convert('RGBA')).astype('float32') / 255
    a[..., :3] *= a[..., 3:]
    b = np.stack([np.asarray(Image.fromarray(a[..., c]).resize((CELL, CELL), Image.LANCZOS)) for c in range(4)], -1).clip(0, 1)
    b[..., :3] = np.where(b[..., 3:] > 1e-3, b[..., :3] / np.maximum(b[..., 3:], 1e-3), 0).clip(0, 1)
    return Image.fromarray((b * 255 + 0.5).astype('uint8'), 'RGBA')


sheet = Image.new('RGBA', (ACROSS * CELL, len(SHIPS) * TURNS // ACROSS * CELL))
for row, ship in enumerate(SHIPS):
    for k in range(TURNS):
        at = row * TURNS + k
        sheet.paste(shrink(Image.open(FRAMES / f'{ship}_{k:02d}.png')), (at % ACROSS * CELL, at // ACROSS * CELL))
sheet.save(OUT, quality=82, method=6, alpha_quality=90)
print(sheet.size, OUT.stat().st_size)
