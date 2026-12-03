"""THE v2 INTERFACE'S PAINTED ICONS (owner 2026-12-03, 1.2: "yarı-cosy yeni iconlar ürettir").

    python3 tools/v2-ui-icons.py <art dir>     # reads <art dir>/raw/*.jpg, writes apps/web/public/assets/v2base/ui

agy paints each sheet on flat magenta; every icon is cut by its own box (fractions of the sheet), keyed by hue,
freed of the magenta that bled into its edge, trimmed, padded 6 % and set on a square.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'apps/web/public/assets/v2base/ui'
SIZE = 160


def grid(names, columns, rows, inset=0.012):
    return {n: (c / columns + inset, r / rows + inset, (c + 1) / columns - inset, (r + 1) / rows - inset)
            for i, n in enumerate(names) for c, r in [(i % columns, i // columns)]}


SHEETS = {
    'RESOURCES': grid(['alloy', 'crystal', 'deuterium', 'gem'], 2, 2),
    'ACTIONS': grid(['info', 'upgrade', 'finish', 'clear', 'row', 'army', 'research', 'garrison', 'repair'], 3, 3),
    'WEAPONS': {'weapons': (0, 0, 1, 1)}, 'RAMP': {'ramp': (0, 0, 1, 1)},
    'VICTORY': grid(['star', 'star-empty', 'victory', 'defeat'], 2, 2),
    'HUD': {
        'attack': (0.015, 0.02, 0.25, 0.24), 'build': (0.385, 0.005, 0.71, 0.245), 'log': (0.76, 0.01, 0.99, 0.245),
        'clan': (0.04, 0.505, 0.225, 0.73), 'base': (0.28, 0.265, 0.485, 0.485), 'galaxy': (0.755, 0.27, 0.99, 0.48),
        'universe': (0.005, 0.765, 0.25, 0.975), 'trophy': (0.515, 0.765, 0.74, 0.985), 'layout': (0.755, 0.76, 0.995, 0.985),
    },
}


# One set for the whole game's HUD (owner 2026-12-04, K5): the buildings' own armour, gunmetal and lamps. <art dir>/../icons2.
HUD_SHEETS = {
    'HUD_A': grid(['attack', 'build', 'log', 'clan', 'base', 'galaxy', 'universe', 'army', 'layout'], 3, 3, 0.004),
    'HUD_B': grid(['intel', 'shop', 'rewards', 'daily', 'signals', 'chat', 'home', 'view', 'rift'], 3, 3, 0.004),
}


def freed(sheet, box):
    """An icon cut off its flat ground: what is purely ground-coloured, and the soft edge round it."""
    w, h = sheet.size
    tile = np.asarray(sheet.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))).convert('RGB')).astype(np.float32)
    ground = np.median(np.concatenate([tile[:4].reshape(-1, 3), tile[-4:].reshape(-1, 3)]), axis=0)
    off = np.sqrt(((tile - ground) ** 2).sum(axis=-1))
    # The pure ground, grown into its own soft edge: a green gem on green is never pure, so it stays.
    bg = off < 60
    for _ in range(5):
        bg = np.asarray(Image.fromarray((bg * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
        bg &= off < 150
    alpha = Image.fromarray((~bg * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    # The rim's leftover ground colour is pulled down to the other channels.
    near = np.asarray(alpha.filter(ImageFilter.MinFilter(9))).astype(np.float32) / 255
    keyed = ground > 128
    top = tile[..., keyed].min(axis=-1) - tile[..., ~keyed].max(axis=-1)
    spill = np.clip(top, 0, None) * (1 - near)
    rgb = tile - spill[..., None] * keyed
    return rgb.clip(0, 255).astype(np.uint8), alpha


def cut(sheet, box):
    w, h = sheet.size
    tile = sheet.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))).convert('RGB')
    a = np.asarray(tile).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    bleed = np.clip(np.minimum(r, b) - g, 0, None)
    # The sheet's magenta: red and blue both high, green nearly none.
    key = np.clip((np.minimum(r, b) - g - 70) / 110, 0, 1) * np.clip((np.minimum(r, b) - 120) / 80, 0, 1)
    alpha = Image.fromarray(((1 - key) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    near = np.asarray(alpha.filter(ImageFilter.MinFilter(9))).astype(np.float32) / 255
    # Only the rim is freed of magenta: a purple inside an icon is its own.
    spill = bleed * (1 - near)
    return framed(np.stack([r - spill, g, b - spill], axis=-1).clip(0, 255).astype(np.uint8), alpha)


def framed(rgb, alpha):
    """Trimmed, padded and set on its square."""
    img = Image.fromarray(np.dstack([rgb, np.asarray(alpha)]), 'RGBA')
    bounds = alpha.point(lambda v: 255 if v > 40 else 0).getbbox()
    img = img.crop(bounds)
    side = int(max(img.size) * 1.12)
    square = Image.new('RGBA', (side, side))
    square.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    # Premultiplied resize, so the cut-away magenta never comes back at the rim.
    p = np.asarray(square).astype(np.float32)
    p[..., :3] *= p[..., 3:] / 255
    small = np.asarray(Image.fromarray(p.astype(np.uint8), 'RGBA').resize((SIZE, SIZE), Image.Resampling.LANCZOS)).astype(np.float32)
    small[..., :3] = np.where(small[..., 3:] > 0, small[..., :3] * 255 / np.maximum(small[..., 3:], 1), 0).clip(0, 255)
    return Image.fromarray(small.astype(np.uint8), 'RGBA')


def main():
    art = Path(sys.argv[1]) / 'raw'
    OUT.mkdir(parents=True, exist_ok=True)
    for name, boxes in SHEETS.items():
        sheet = Image.open(art / f'{name}.jpg')
        for icon, box in boxes.items():
            path = OUT / f'{icon}.webp'
            cut(sheet, box).save(path, quality=88, method=6)
            print(path.name, path.stat().st_size // 1024, 'KB')
    for name, boxes in HUD_SHEETS.items():
        sheet = Image.open(art.parent.parent / 'icons2' / 'raw' / f'{name}.jpg')
        for icon, box in boxes.items():
            framed(*freed(sheet, box)).save(OUT / f'hud-{icon}.webp', quality=88, method=6)


main()
