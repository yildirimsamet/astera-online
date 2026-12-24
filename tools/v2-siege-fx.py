#!/usr/bin/env python3
"""THE SIEGE'S EFFECT SHEET (owner 2026-12-03, 7-8). Packs the library flipbooks and marks the battle draws into one
picture, `apps/web/public/assets/v2base/siege-fx.webp` (shelves of cells, each art its own size), and writes their places to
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
SIDE, PAD = 2048, 3
F = 'flipbooks/'
T = 'textures/'
# Astera's own effects, rendered in Blender for the battle (savaş kalbi B1, assets/source/battle-fx); absolute, so the library root is not prefixed.
B = str(ROOT.parent.parent / 'assets/source/battle-fx') + '/'
K = T + 'space-combat-kit/universalvehiclecombat--demoassets--effects--'
# name: (file, columns, rows, frames to keep, keep brightness, pixels a frame)
SHEETS = {
    'SPARK': (F + 'unique-projectiles-v1/textures--spritesheets--t-impact02-3x3.png', 3, 3, range(9), False, 112),
    'FLAME': (F + 'unique-projectiles-v3/textures--spritesheets--impactflame01-3x3.png', 3, 3, range(9), False, 112),
    'RING': (F + 'unique-projectiles-v3/textures--spritesheets--impactring01-2x2.png', 2, 2, range(4), False, 144),
    'DUST': (F + 'unique-aoe-magic-v1/textures--spritesheets--whiteshockwave01-4x4.png', 4, 4, range(16), False, 128),
    'BOOM': (F + 'space-combat-kit/universalvehiclecombat--demoassets--effects--explosions--art--explosionanimated.png', 8, 7, range(0, 52, 3), True, 176),
    'SMOKE': (F + 'unique-magic-abilities-v2-urp/textures--spritesheets--t-smoke01-6x6.png', 6, 6, range(0, 36, 3), True, 144),
    'ELECTRIC': (F + 'unique-aoe-magic-v1/textures--spritesheets--electricline01-4x4.png', 4, 4, range(1, 13), False, 128),
    'GLINT': (T + 'vfx-graph-hits-impacts-v2/textures--flash-3x2.png', 3, 2, range(6), False, 112),
    'DEATH': (B + 'ship-death/ship-death-atlas.png', 8, 8, range(0, 64, 3), True, 128),
    'HULL': (B + 'hull-hit/hull-hit-atlas.png', 4, 4, range(16), True, 96),
    'HEX': (B + 'shield-hit/shield-hit-atlas.png', 4, 4, range(16), True, 112),
    'ARC': (B + 'emp-arc/emp-arc-atlas.png', 4, 4, range(16), True, 96),
    'BURST': (F + 'unique-aoe-magic-v1/textures--spritesheets--circlewave02-5x5.png', 5, 5, range(0, 25, 2), False, 144),
    'SPIKES': (T + 'vfx-graph-hits-impacts-v2/textures--t-impact-2x2.png', 2, 2, range(4), False, 128),
    'TONGUE': (F + 'unique-aoe-magic-v1/textures--spritesheets--whiteflames01-3x3.png', 3, 3, range(9), False, 128),
    # A repair field's plates and its collar (fx-lab `show=heal`, 2026-12-24: picked over `spiralwhite01` and `fire-flarering`, soft glows).
    'CELL': (T + 'unique-scifi-pack-v1/textures--t-hexagon-1x2.png', 1, 2, range(1), False, 72),
}
ONES = {
    'BOLT': 'trails/unique-projectiles-v1/textures--trails--laserbeam02.png',
    'LINE': 'trails/unique-projectiles-v2/textures--trails--laserbeam06.png',
    'LOCK': '../icons/ui-glyphs/military-combat-hud/interfacemilitarycombathud--sprites--cursors--spr-mousecursor-militarycombat-crosshair-01.png',
    'BLADE': T + 'unique-stylized-explosions-v1/textures--flare02.png',
    'CRESCENT': T + 'unique-stylized-explosions-v1/textures--flare01.png',
    'CRACK': T + 'unique-stylized-explosions-v1/textures--groundcracklarge01.png',
    'PLUS': T + 'vfx-graph-hits-impacts-v2/textures--t-heal-01.png',
    'VORTEX': T + 'vfx-graph-hits-impacts-v2/textures--t-vortex-1.png',
    'STAR': T + 'vfx-graph-hits-impacts-v2/textures--t-star02.png',
    'DASHES': T + 'polygon-scifi-space/textures--fx--circle-dashes.png',
    'PULSE': K + 'projectile-energy--projectile-energy.png',
    'RAIL': K + 'weapons--beam-gun.png',
    'PLASMA': K + 'weapons--beam.png',
    'COMET': T + 'unique-projectiles-v1/textures--fireball.png',
    'TEAR': T + 'unique-projectiles-v1/textures--trail01.png',
    'STREAK': T + 'polygon-scifi-space/textures--fx--transparent-flash.png',
    'PETALS': T + 'vfx-graph-hits-impacts-v2/textures--t-impact-03.png',
    'SLASH': T + 'unique-projectiles-v2/textures--slash02.png',
    'TWIST': T + 'unique-projectiles-v2/textures--trail06.png',
    'TWIRL': T + 'unique-projectiles-v3/textures--twirl01.png',
    # A blast's pressure wave tearing along the floor (fx-lab 2026-12-15: picked over the soft `explosionshockwave` disc,
    # `circlewave02` and the `impactring01` spikes).
    'WAVE': T + 'stylized-vfx-bundle/stylized-aoe-vfx--shared--textures--t-vfx-ring-burst-01.tga',
    'COUPLER': T + 'unique-scifi-pack-v1/textures--t-circle04v2.png',
    'SCORCH': T + 'unique-stylized-explosions-v1/textures--groundcracksmall01.png',
    'MUZZLE': K + 'muzzleflash--muzzlespit.png',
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


def cut(im: Image.Image, least: int) -> Image.Image:
    """A streak fills its cell from end to end and is cut to its own height."""
    a = np.asarray(im)[..., 3]
    ys = np.where(a.max(axis=1) > least)[0]
    xs = np.where(a.max(axis=0) > least)[0]
    return im.crop((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1)) if len(ys) else im


STREAKS = {'BOLT', 'LINE', 'PULSE', 'RAIL', 'PLASMA', 'COMET', 'TEAR', 'STREAK', 'TWIST', 'MUZZLE'}
LARGE = {'CRACK': 224, 'WAVE': 176, 'RAIL': 256, 'PLASMA': 256, 'TWIST': 256, 'LINE': 256, 'MUZZLE': 128}
# Drawn standing up with the root at the bottom; a beam runs along u, so it is laid on its side, root to the left.
SIDEWAYS = {'MUZZLE'}


def barrier() -> Image.Image:
    """A Shield's front barrier as a shot meets it (owner 2026-12-07, K1): a 200-degree band of hex cells round the top of
    the cell, a hard rim on its outer edge, the cells dimming to nothing at both ends. Red = brightness, alpha = shape."""
    px = 192
    tile = Image.open(LIB / 'textures/unique-scifi-pack-v1/textures--t-hexagongrid02.png').convert('L').resize((px // 3, px // 3), Image.LANCZOS)
    hexes = Image.new('L', (px, px))
    for i in range(3):
        for j in range(3):
            hexes.paste(tile, (i * (px // 3), j * (px // 3)))
    cells = np.clip((0.5 - np.asarray(hexes, dtype=np.float32) / 255) / 0.3, 0, 1)  # the lines between the cells
    yy, xx = np.mgrid[0:px, 0:px].astype(np.float32)
    dx, dy = (xx - px / 2) / (px / 2), (yy - px / 2) / (px / 2)
    r = np.sqrt(dx * dx + dy * dy)
    off = np.degrees(np.arccos(np.clip(-dy / np.maximum(r, 1e-6), -1, 1)))  # 0 at the top of the cell, 180 at its foot
    ends = np.clip((100 - off) / 35, 0, 1)
    band = np.clip((r - 0.62) / 0.06, 0, 1) * np.clip((0.9 - r) / 0.03, 0, 1)
    rim = np.clip(1 - np.abs(r - 0.885) / 0.025, 0, 1)
    shape = ends * np.maximum(band * (0.12 + 0.88 * cells), rim)
    out = np.zeros((px, px, 4), dtype=np.uint8)
    out[..., 0] = out[..., 1] = out[..., 2] = np.clip(255 * (0.55 + 0.45 * np.maximum(rim, cells)), 0, 255)
    out[..., 3] = np.clip(shape * 255, 0, 255)
    return Image.fromarray(out)


def main() -> None:
    cells: list[tuple[str, Image.Image]] = []
    for name, (file, cols, rows, keep, bright, px) in SHEETS.items():
        im = Image.open(LIB / file).convert('RGBA')
        w, h = im.width // cols, im.height // rows
        for k in keep:
            c = im.crop(((k % cols) * w, (k // cols) * h, (k % cols + 1) * w, (k // cols + 1) * h))
            c.thumbnail((px * 2, px * 2), Image.LANCZOS)
            m = Image.fromarray(mask(c, bright))
            if name == 'ELECTRIC':
                cells.append((name, m.crop((0, m.height // 4, m.width, m.height * 3 // 4)).resize((px, px // 2), Image.LANCZOS)))
                continue
            # Cells are square whatever the flipbook's were.
            side = max(m.size)
            sq = Image.new('RGBA', (side, side))
            sq.paste(m, ((side - m.width) // 2, (side - m.height) // 2))
            cells.append((name, sq.resize((px, px), Image.LANCZOS)))
    for name, file in ONES.items():
        im = Image.open(LIB / file).convert('RGBA')
        im.thumbnail((1024, 1024), Image.LANCZOS)
        m = Image.fromarray(mask(im, False))
        if name in SIDEWAYS:
            m = m.rotate(-90, expand=True)
        px = LARGE.get(name, 144)
        if name in STREAKS:
            m = cut(m, 120 if name == 'LINE' else 40)
            cells.append((name, m.resize((px, max(24, min(px // 2, round(px * m.height / m.width)))), Image.LANCZOS)))
        else:
            cells.append((name, m.resize((px, px), Image.LANCZOS)))
    cells.append(('BARRIER', barrier()))
    # Tallest first, shelf by shelf; the frames of one art stay in their order.
    order = sorted(range(len(cells)), key=lambda i: (-cells[i][1].height, i))
    atlas = Image.new('RGBA', (SIDE, SIDE))
    place: dict[int, list[int]] = {}
    x = y = shelf = 0
    for i in order:
        im = cells[i][1]
        if x + im.width + PAD * 2 > SIDE:
            x, y, shelf = 0, y + shelf, 0
        if y + im.height + PAD * 2 > SIDE:
            raise SystemExit('the cells do not fit')
        atlas.paste(im, (x + PAD, y + PAD))
        place[i] = [x + PAD, y + PAD, im.width, im.height]
        x += im.width + PAD * 2
        shelf = max(shelf, im.height + PAD * 2)
    high = y + shelf
    art: dict[str, list[list[int]]] = {}
    for i, (name, _) in enumerate(cells):
        art.setdefault(name, []).append(place[i])
    out = ROOT / 'public/assets/v2base/siege-fx.webp'
    atlas = atlas.crop((0, 0, SIDE, high))
    atlas.save(out, quality=86, method=6, exact=True)
    lines = [f"  {k}: {json.dumps(v)}," for k, v in art.items()]
    (ROOT / 'src/v2base/siegeFxArt.generated.ts').write_text(
        '// Written by tools/v2-siege-fx.py: each effect\'s frames in siege-fx.webp, [x, y, w, h] in pixels.\n'
        f'export const FX_SIZE = [{SIDE}, {high}] as const;\n'
        'export const FX_ART = {\n' + '\n'.join(lines) + '\n} as const;\nexport type FxArt = keyof typeof FX_ART;\n')
    print(len(cells), 'cells,', atlas.size, out.stat().st_size, 'bytes')


main()
