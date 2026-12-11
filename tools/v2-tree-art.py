#!/usr/bin/env python3
"""v2-tree-art.py <art dir> — cut the research tree's painted icons and backdrop (owner 2026-12-06).

Reads <art dir>/raw/TREE_ICONS_1.png, TREE_ICONS_2.png (3 x 3 cells), TREE_ICONS_3.png (2 x 2) and TREE_BACKDROP.png;
writes apps/web/public/assets/v2base/tree/<NODE>.webp (192 px, see-through) and backdrop.webp.
Node ids follow docs/arastirma-agaci-plani-2026-12-06.md.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ART = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'web', 'public', 'assets', 'v2base', 'tree')

SHEETS = {
    'TREE_ICONS_1': (3, ['ORE_YIELD', 'WIDE_STORES', 'BUILD_DRONES', 'THRUSTERS', 'FUEL_CYCLE', 'FAST_PROBE', 'SHIP_GUNS', 'HULL_PLATE', 'WIDE_HOLD']),
    'TREE_ICONS_2': (3, ['FIELD_REPAIR', 'HARD_BUILDINGS', 'BARRIER_POWER', 'TURRET_FIRE', 'TRAP_CHARGE', 'SCRAMBLE', 'EARLY_WARNING', 'BURIED_VAULTS', None]),
    'TREE_ICONS_3': (2, ['SIEGE_MASTER', 'FORTRESS_SHIELD', 'BRANCH_ATTACK', 'BRANCH_DEFENCE']),
}
SIZE = 192


def keyed(cell):
    """RGBA off the flat magenta: alpha from how magenta a pixel is, the magenta light taken off the edge."""
    rgb = np.asarray(cell.convert('RGB')).astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mag = np.clip((np.minimum(r, b) - g - 70) / 110, 0, 1) * np.clip((np.minimum(r, b) - 120) / 80, 0, 1)
    alpha = 1 - mag
    edge = np.asarray(Image.fromarray(((alpha < 0.95) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
    spill = np.clip(np.minimum(r, b) - g, 0, None) * edge
    rgb[..., 0] -= spill
    rgb[..., 2] -= spill
    a = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)))
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a]).astype(np.uint8), 'RGBA')


def main():
    os.makedirs(OUT, exist_ok=True)
    for sheet, (cols, names) in SHEETS.items():
        img = Image.open(os.path.join(ART, 'raw', sheet + '.png'))
        w, h = img.width // cols, img.height // cols
        for i, name in enumerate(names):
            if name is None:
                continue
            cell = keyed(img.crop(((i % cols) * w, (i // cols) * h, (i % cols + 1) * w, (i // cols + 1) * h)))
            box = cell.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
            if box is None:
                raise SystemExit(f'{sheet} cell {i} ({name}) is empty')
            part = cell.crop(box)
            side = int(max(part.size) * 1.08)
            square = Image.new('RGBA', (side, side))
            square.paste(part, ((side - part.width) // 2, (side - part.height) // 2))
            square.resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, name + '.webp'), quality=88, method=6)
            print(name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')
    back = Image.open(os.path.join(ART, 'raw', 'TREE_BACKDROP.png')).convert('RGB')
    back.resize((720, round(720 * back.height / back.width)), Image.LANCZOS).save(os.path.join(OUT, 'backdrop.webp'), quality=82, method=6)
    print('backdrop', os.path.getsize(os.path.join(OUT, 'backdrop.webp')) // 1024, 'KB')


if __name__ == '__main__':
    main()
