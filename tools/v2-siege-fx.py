#!/usr/bin/env python3
"""THE SIEGE'S EFFECT SHEET (owner 2026-12-03, 7-8). Packs the library flipbooks and marks the battle draws into one
picture, `apps/web/public/assets/v2base/siege-fx.webp` (10 x 10 cells), and writes their places to
`apps/web/src/v2base/siegeFxArt.generated.ts`. Red = brightness, alpha = shape; the colour is given when it is drawn.

    python3 -I tools/v2-siege-fx.py ~/Desktop/Coding/MyProjects/game-assets/library/vfx
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
LIB = Path(sys.argv[1]).expanduser()
ROOT = Path(__file__).resolve().parent.parent / 'apps/web'
GRID, CELL, PAD = 10, 102, 3
F = 'flipbooks/'
T = 'textures/'
# name: (file, columns, rows, frames to keep, keep brightness)
SHEETS = {
    'SPARK': (F + 'unique-projectiles-v1/textures--spritesheets--t-impact02-3x3.png', 3, 3, range(9), False),
    'FLAME': (F + 'unique-projectiles-v3/textures--spritesheets--impactflame01-3x3.png', 3, 3, range(9), False),
    'RING': (F + 'unique-projectiles-v3/textures--spritesheets--impactring01-2x2.png', 2, 2, range(4), False),
    'DUST': (F + 'unique-aoe-magic-v1/textures--spritesheets--whiteshockwave01-4x4.png', 4, 4, range(16), False),
    'BOOM': (F + 'space-combat-kit/universalvehiclecombat--demoassets--effects--explosions--art--explosionanimated.png', 8, 7, range(0, 52, 3), True),
    'SMOKE': (F + 'unique-magic-abilities-v2-urp/textures--spritesheets--t-smoke01-6x6.png', 6, 6, range(0, 36, 3), True),
    'ELECTRIC': (F + 'unique-aoe-magic-v1/textures--spritesheets--electricline01-4x4.png', 4, 4, range(1, 13), False),
}
ONES = {
    'BOLT': 'trails/unique-projectiles-v1/textures--trails--laserbeam02.png',
    'LINE': 'trails/unique-projectiles-v2/textures--trails--laserbeam06.png',
    'WAVE': 'trails/unique-projectiles-v3/textures--trails--stylizedtrail09.png',
    'BLADE': T + 'unique-stylized-explosions-v1/textures--flare02.png',
    'CRESCENT': T + 'unique-stylized-explosions-v1/textures--flare01.png',
    'CRACK': T + 'unique-stylized-explosions-v1/textures--groundcracklarge01.png',
    'PLUS': T + 'vfx-graph-hits-impacts-v2/textures--t-heal-01.png',
    'VORTEX': T + 'vfx-graph-hits-impacts-v2/textures--t-vortex-1.png',
    'STAR': T + 'vfx-graph-hits-impacts-v2/textures--t-star02.png',
    'SCORCH': T + 'unique-stylized-explosions-v1/textures--groundcracksmall01.png',
}


def mask(im: Image.Image, bright: bool) -> np.ndarray:
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    lum = a[..., :3].max(axis=2)
    alpha = a[..., 3]
    if alpha.min() > 250:
        alpha = lum.copy()
    out = np.zeros(a.shape[:2] + (4,), np.uint8)
    out[..., 0] = out[..., 1] = out[..., 2] = np.clip(lum, 0, 255) if bright else 255
    out[..., 3] = np.clip(alpha if bright else alpha * lum / 255, 0, 255)
    return out


def trim_wide(im: Image.Image, least: int) -> Image.Image:
    """A streak fills its cell from end to end and is cut to its own height."""
    a = np.asarray(im)[..., 3]
    ys = np.where(a.max(axis=1) > least)[0]
    return im.crop((0, ys[0], im.width, ys[-1] + 1)) if len(ys) else im


def main() -> None:
    atlas = Image.new('RGBA', (GRID * CELL, GRID * CELL))
    art, n = {}, 0

    def put(im: Image.Image) -> list[int]:
        nonlocal n
        inner = CELL - PAD * 2
        x, y = (n % GRID) * CELL + PAD, (n // GRID) * CELL + PAD
        atlas.paste(im.resize((inner, inner), Image.LANCZOS), (x, y))
        n += 1
        return [x, y, inner, inner]

    for name, (file, cols, rows, keep, bright) in SHEETS.items():
        im = Image.open(LIB / file).convert('RGBA')
        w, h = im.width // cols, im.height // rows
        cells = []
        for k in keep:
            c = im.crop(((k % cols) * w, (k // cols) * h, (k % cols + 1) * w, (k // cols + 1) * h))
            c.thumbnail((256, 256), Image.LANCZOS)
            m = Image.fromarray(mask(c, bright))
            if name == 'ELECTRIC':
                m = m.crop((0, m.height // 4, m.width, m.height * 3 // 4))
                cells.append(put(m))
                continue
            # Cells are square whatever the flipbook's were.
            side = max(m.size)
            sq = Image.new('RGBA', (side, side))
            sq.paste(m, ((side - m.width) // 2, (side - m.height) // 2))
            cells.append(put(sq))
        art[name] = cells
    for name, file in ONES.items():
        im = Image.open(LIB / file).convert('RGBA')
        im.thumbnail((512, 512), Image.LANCZOS)
        m = Image.fromarray(mask(im, False))
        art[name] = [put(trim_wide(m, 120 if name == 'LINE' else 8) if name in ('BOLT', 'LINE', 'WAVE') else m)]
    if n > GRID * GRID:
        raise SystemExit(f'{n} cells do not fit')
    out = ROOT / 'public/assets/v2base/siege-fx.webp'
    atlas.save(out, quality=88, method=6, exact=True)
    lines = [f"  {k}: {json.dumps(v)}," for k, v in art.items()]
    (ROOT / 'src/v2base/siegeFxArt.generated.ts').write_text(
        '// Written by tools/v2-siege-fx.py: each effect\'s frames in siege-fx.webp, [x, y, w, h] in pixels.\n'
        f'export const FX_PX = {GRID * CELL};\n'
        'export const FX_ART = {\n' + '\n'.join(lines) + '\n} as const;\nexport type FxArt = keyof typeof FX_ART;\n')
    print(n, 'cells,', out.stat().st_size, 'bytes')


main()
