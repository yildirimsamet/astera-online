#!/usr/bin/env python3
"""
v2-base-sprites.py <art dir> — cut the painted building sheets into the game's sprites.

The raw sheets (1024², 2 × 2 cells on a flat key colour, painted with agy; briefs beside them) live
outside the repo. Each cell is keyed, squared up on its foundation plate (the plate's corners become
the footprint's) and packed with its type's other frames into `apps/web/public/assets/v2base/art/<TYPE>.webp`;
`apps/web/src/v2base/spriteArt.generated.ts` says where every frame is and where its ground centre stands.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ART = sys.argv[1]
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'web')
OUT = os.path.join(WEB, 'public', 'assets', 'v2base', 'art')
ISO = 1 / np.sqrt(3)
# Pixels a tile's diagonal half takes: a plate of `size` tiles is 2 · size · PX wide.
PX = 50
# How much of its footprint a plate covers: neighbours keep a seam.
PLATE = 0.95


# Cells whose see-through parts (smoke, glass) took the key's colour inside, not only on the outline:
# they are cleaned all over. Never a cell whose own art is violet or pink (the Clan Hangar's pennants).
SPILL_INSIDE = {('BUILDER_DOCK', 3), ('CRYSTAL_STORAGE_1', 3)}


def key(img, inside=False):
    """The picture's own colour and its alpha, off the corner's key colour."""
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    corner = np.median(a[2:14, 2:14].reshape(-1, 3), axis=0)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if corner[1] < 128:  # magenta
        k = np.minimum(r, b) - g
        full = min(corner[0], corner[2]) - corner[1]
    else:  # green
        k = g - np.maximum(r, b)
        full = corner[1] - max(corner[0], corner[2])
    k = np.clip(k / full, 0, 1)
    # A cold violet or a warm pink is never this close to the key: only what is mostly key goes.
    alpha = 1 - np.clip((k - 0.30) / 0.55, 0, 1)
    back = np.clip((a - (1 - alpha[..., None]) * corner) / np.maximum(alpha[..., None], 0.08), 0, 255)
    # The key's light on the outline: taken out within a few pixels of the edge, left alone inside (violet art is violet).
    edge = np.asarray(Image.fromarray(((alpha < 0.9) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    if inside:
        edge = np.ones_like(edge)
    if corner[1] < 128:
        m = np.clip(np.minimum(back[..., 0], back[..., 2]) - back[..., 1], 0, 255) * edge
        back[..., 0] -= m
        back[..., 2] -= m
    else:
        back[..., 1] -= np.clip(back[..., 1] - np.maximum(back[..., 0], back[..., 2]), 0, 255) * edge
    return np.dstack([np.clip(back, 0, 255), alpha * 255]).astype(np.float32)


def biggest(alpha, floor=60):
    """Drop specks: keep rows/columns that belong to the cell's main blob (flood from its centre of mass by dilation)."""
    solid = alpha > floor
    small = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).resize((solid.shape[1] // 4, solid.shape[0] // 4), Image.BOX)) > 40
    seen = np.zeros_like(small)
    best = None
    h, w = small.shape
    for y0, x0 in zip(*np.nonzero(small)):
        if seen[y0, x0]:
            continue
        stack, blob = [(y0, x0)], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            blob.append((y, x))
            for dy in (-2, -1, 0, 1, 2):
                for dx in (-2, -1, 0, 1, 2):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and small[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        if best is None or len(blob) > len(best):
            best = blob
    mask = np.zeros_like(small)
    for y, x in best or []:
        mask[max(0, y - 1):y + 2, max(0, x - 1):x + 2] = True
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((solid.shape[1], solid.shape[0]), Image.NEAREST)) > 0


def cell_of(sheet, n):
    img = Image.open(os.path.join(ART, 'raw', sheet + '.jpg'))
    w, h = img.width // 2, img.height // 2
    c = key(img.crop(((n % 2) * w, (n // 2) * h, (n % 2 + 1) * w, (n // 2 + 1) * h)), (sheet, n) in SPILL_INSIDE)
    c[..., 3] *= biggest(c[..., 3])
    return c


def box_of(c, floor=100):
    ys, xs = np.nonzero(c[..., 3] > floor)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def plate_of(c):
    """The plate's corners: its left and right ends, its bottom, and how thick its rim is."""
    solid = c[..., 3] > 128
    x0, _, x1, y1 = box_of(c)
    def run(x):
        ys = np.nonzero(solid[:, x])[0]
        return ys.min(), ys.max() + 1
    # The plate's lower edge runs straight from each end to the bottom corner; fit it where nothing stands over it.
    lo = [(x, run(x)[1]) for x in range(x0 + 8, x1 - 8, 4)]
    mid = (x0 + x1) / 2
    left = np.polyfit([x for x, _ in lo if x < mid - 24], [y for x, y in lo if x < mid - 24], 1)
    right = np.polyfit([x for x, _ in lo if x > mid + 24], [y for x, y in lo if x > mid + 24], 1)
    slope = (left[0] - right[0]) / 2
    ends = [run(x0 + 6), run(x1 - 7)]
    rim = max(2.0, min(e[1] - e[0] for e in ends) - 12 * slope)
    cx, half = mid, (x1 - x0) / 2
    deep = half * slope
    return cx, y1 - rim - deep, half, deep, rim


def resample(c, ax, ay, sx, sy, w, h, ox, oy):
    """Scale the cell by (sx, sy) so its (ax, ay) lands on (ox, oy) of a w × h picture (premultiplied, box filtered)."""
    a = c[..., 3:] / 255
    pre = np.dstack([c[..., :3] * a, c[..., 3:]])
    out = []
    for k in range(4):
        im = Image.fromarray(pre[..., k])
        out.append(np.asarray(im.transform((w * 2, h * 2), Image.AFFINE, (1 / (2 * sx), 0, ax - ox / sx, 0, 1 / (2 * sy), ay - oy / sy), Image.BICUBIC)))
    big = np.dstack(out).reshape(h, 2, w, 2, 4).mean(axis=(1, 3))
    alpha = np.clip(big[..., 3:], 0, 255)
    rgb = np.clip(big[..., :3] / np.maximum(alpha / 255, 1e-3), 0, 255)
    # Bleed the colour out past the edge so mip levels do not pull in black.
    return np.dstack([rgb, alpha])


def bleed(p, steps=6):
    rgb, a = p[..., :3].copy(), p[..., 3] > 8
    for _ in range(steps):
        acc, n = np.zeros_like(rgb), np.zeros(a.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(a, (dy, dx), (0, 1))
            acc += np.roll(rgb, (dy, dx), (0, 1)) * s[..., None]
            n += s
        grow = ~a & (n > 0)
        rgb[grow] = acc[grow] / n[grow][:, None]
        a = a | grow
    return np.dstack([rgb, p[..., 3:]])


def pack(name, frames, cols, half, ax, ay, w, h):
    rows = -(-len(frames) // cols)
    sheet = np.zeros((rows * h, cols * w, 4), np.float32)
    where = {}
    for i, (f, p) in enumerate(frames.items()):
        x, y = (i % cols) * w, (i // cols) * h
        sheet[y:y + h, x:x + w] = bleed(p)
        rows_seen = np.nonzero(p[..., 3].max(axis=1) > 60)[0]
        where[f] = [x, y, int(ay - rows_seen.min())]
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(np.clip(sheet + 0.5, 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name + '.webp'), quality=88, method=6, alpha_quality=95, exact=True)
    return {'sheet': [cols * w, rows * h], 'cell': [w, h], 'foot': [ax, ay], 'half': half, 'frames': where}


def plated(name, size, cells, cols=4):
    """`cells`: frame name → (sheet, cell). The plate's half width becomes size · PX · PLATE pixels."""
    half = size * PX * PLATE
    cut = {}
    up = 0.0
    for f, (sheet, n) in cells.items():
        c = cell_of(sheet, n)
        cx, cy, ph, pd, _ = plate_of(c)
        sx, sy = half / ph, half * ISO / pd
        top = box_of(c, 24)[1]
        up = max(up, (cy - top) * sy)
        cut[f] = (c, cx, cy, sx, sy)
    w = int(np.ceil(half * 2 + 8)) // 2 * 2
    ax, ay = w // 2, int(np.ceil(up)) + 4
    h = int(ay + np.ceil(half * ISO) + 12) // 2 * 2
    frames = {f: resample(c, cx, cy, sx, sy, w, h, ax, ay) for f, (c, cx, cy, sx, sy) in cut.items()}
    return pack(name, frames, cols, round(size * PX, 1), ax, ay, w, h)


def loose(name, cells, width, cols=4, foot=0.16):
    """Things with no plate: cropped, `width` pixels across, standing `foot` of their width above their lowest point. `width` may differ by frame."""
    cut, W, H, up = {}, 0, 0, 0
    for f, (sheet, n) in cells.items():
        c = cell_of(sheet, n)
        x0, y0, x1, y1 = box_of(c, 40)
        wide = width[f] if isinstance(width, dict) else width
        s = wide / (x1 - x0)
        low = wide * foot
        cut[f] = (c, (x0 + x1) / 2, y1 - low / s, s)
        W = max(W, wide + 8)
        up = max(up, (y1 - y0) * s - low)
        H = max(H, low)
    w, ax, ay = int(W) // 2 * 2, int(W) // 4 * 2, int(np.ceil(up)) + 4
    h = int(ay + np.ceil(H) + 4) // 2 * 2
    return pack(name, {f: resample(c, cx, cy, s, s, w, h, ax, ay) for f, (c, cx, cy, s) in cut.items()}, cols, PX, ax, ay, w, h)


def rock_obstacles():
    """Until the debris is painted: the land's own painted rocks, each in its mineral's colour."""
    atlas = np.asarray(Image.open(os.path.join(WEB, 'public', 'assets', 'v2base', 'moon-rocks.webp')).convert('RGBA')).astype(np.float32)
    pick = {  # [x, y, w, h] in the atlas (`ROCK_KINDS`), the colour it is multiplied by, its width (px)
        'DEBRIS': ([625, 704, 177, 154], (0.86, 0.72, 0.62), 150),
        'WRECK': ([821, 704, 193, 154], (0.62, 0.6, 0.62), 150),
        'ICE_SHARD': ([452, 866, 116, 154], (0.74, 0.95, 1.12), 110),
        'SPORE': ([10, 866, 184, 154], (0.9, 0.7, 1.0), 150),
        'ASTEROID': ([4, 707, 196, 151], (0.78, 0.66, 0.58), 230),
    }
    cut, W, H, up = {}, 0, 0, 0
    for f, ((x, y, w, h), tint, wide) in pick.items():
        c = atlas[y:y + h, x:x + w].copy()
        c[..., :3] *= np.array(tint)
        s = wide / w
        cut[f] = (c, w / 2, h - 6, s)
        W = max(W, wide + 8)
        up = max(up, h * s)
    w, ax, ay = int(W) // 2 * 2, int(W) // 4 * 2, int(np.ceil(up)) + 4
    hh = int(ay + 12) // 2 * 2
    return pack('OBSTACLES', {f: resample(c, cx, cy, s, s, w, hh, ax, ay) for f, (c, cx, cy, s) in cut.items()}, 3, PX, ax, ay, w, hh)


def have(*sheets):
    missing = [s for s in sheets if not os.path.exists(os.path.join(ART, 'raw', s + '.jpg'))]
    if missing:
        print('missing', *missing)
    return not missing


ICON = {'ALLOY_STORAGE': '_HALF', 'CRYSTAL_STORAGE': '_HALF', 'DEUTERIUM_STORAGE': '_HALF', 'BASTION': '_DL', 'HARPOON': '_DL'}


def icons(out):
    """A 192 px picture of each tier for the shop, the cards and the sheets."""
    folder = os.path.join(WEB, 'public', 'assets', 'v2base', 'icons')
    for name, s in out.items():
        sheet = Image.open(os.path.join(OUT, name + '.webp')).convert('RGBA')
        if name == 'TRAPS':
            frames = {f: f for f in ('PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP')}
        elif name == 'BUILDER_DOCK':
            frames = {f'{name}_{t}': 'HOME' for t in (1, 2, 3)}
        elif f'T1{ICON.get(name, "")}' in s['frames']:
            frames = {f'{name}_{t}': f'T{t}{ICON.get(name, "")}' for t in (1, 2, 3)}
        else:
            continue
        for icon, f in frames.items():
            x, y, _ = s['frames'][f]
            pic = sheet.crop((x, y, x + s['cell'][0], y + s['cell'][1]))
            pic = pic.crop(pic.getchannel('A').point(lambda v: 255 if v > 30 else 0).getbbox())
            side = int(max(pic.size) * 1.04)
            square = Image.new('RGBA', (side, side))
            square.alpha_composite(pic, ((side - pic.width) // 2, (side - pic.height) // 2))
            square.resize((192, 192), Image.LANCZOS).save(os.path.join(folder, icon + '.webp'), quality=88, method=6)


def grounds():
    """The painted floors (GROUND_FIELD: the levelled base floor; GROUND_WILD: the land around it): straight-down
    textures, kept square, evened out so one tile of it does not show a bright corner when repeated."""
    found = []
    for name in ('GROUND_FIELD', 'GROUND_WILD'):
        raw = os.path.join(ART, 'raw', f'{name}.jpg')
        if not os.path.exists(raw):
            continue
        found.append(name)
        img = Image.open(raw).convert('RGB')
        side = min(img.size)
        img = img.crop(((img.width - side) // 2, (img.height - side) // 2, (img.width + side) // 2, (img.height + side) // 2)).resize((1024, 1024), Image.LANCZOS)
        a = np.asarray(img).astype(np.float32)
        # Flatten the light: divide by a very blurred copy, keep the mean, so the repeat has no hot spot.
        low = np.asarray(img.filter(ImageFilter.GaussianBlur(160))).astype(np.float32) + 1.0
        a = a / low * low.mean(axis=(0, 1))
        Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB').save(os.path.join(OUT, name + '.webp'), quality=86, method=6)
        print(name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')
    return found


def main():
    floors = grounds()
    out = {}
    tiers = ('T1', 'T2', 'T3', 'RUIN')
    for name, size in (('COMMAND_CENTER', 4), ('ALLOY_REFINERY', 3), ('CRYSTAL_EXTRACTOR', 3), ('DEUTERIUM_DRILL', 3), ('SHIPYARD', 3), ('FLEET_HANGAR', 4),
                       ('RESEARCH_LAB', 3), ('CLAN_HANGAR', 3), ('GARRISON_BAY', 3), ('MORTAR', 3), ('THORN', 3), ('ARC_PYLON', 2)):
        if have(name):
            out[name] = plated(name, size, {f: (name, i) for i, f in enumerate(tiers)})
    for name in ('ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE'):
        painted = [t for t in (1, 2, 3) if os.path.exists(os.path.join(ART, 'raw', f'{name}_{t}.jpg'))]
        if not painted:
            print('missing', name)
            continue
        cells = {f'T{t}_{s}': (f'{name}_{t}', i) for t in painted for i, s in enumerate(('EMPTY', 'HALF', 'FULL'))}
        out[name] = plated(name, 3, {**cells, 'RUIN': (f'{name}_{painted[-1]}', 3)}, cols=3)
        # A tier not painted yet wears the nearest one under it.
        for t in (1, 2, 3):
            if t not in painted:
                near = max([p for p in painted if p < t] or [painted[0]])
                for st in ('EMPTY', 'HALF', 'FULL'):
                    out[name]['frames'][f'T{t}_{st}'] = out[name]['frames'][f'T{near}_{st}']
    if have('BASTION_STYLE', 'BASTION_A', 'HARPOON_B'):
        out['BASTION'] = plated('BASTION', 3, {'T1_DL': ('BASTION_A', 0), 'T1_UL': ('BASTION_A', 1), 'T2_DL': ('BASTION_STYLE', 0), 'T2_UL': ('BASTION_STYLE', 2),
                                               'T3_DL': ('BASTION_A', 2), 'T3_UL': ('BASTION_A', 3), 'RUIN': ('HARPOON_B', 3)})
    if have('HARPOON_A', 'HARPOON_B'):
        out['HARPOON'] = plated('HARPOON', 3, {'T1_DL': ('HARPOON_A', 0), 'T1_UL': ('HARPOON_A', 1), 'T2_DL': ('HARPOON_A', 2), 'T2_UL': ('HARPOON_A', 3),
                                               'T3_DL': ('HARPOON_B', 0), 'T3_UL': ('HARPOON_B', 1), 'RUIN': ('HARPOON_B', 2)})
    if have('BUILDER_DOCK'):
        out['BUILDER_DOCK'] = plated('BUILDER_DOCK', 2, {'HOME': ('BUILDER_DOCK', 0), 'AWAY': ('BUILDER_DOCK', 1), 'RUIN': ('BUILDER_DOCK', 3)}, cols=3)
        out['DRONE'] = loose('DRONE', {'DRONE': ('BUILDER_DOCK', 2)}, 90, cols=1, foot=0.5)
    if have('CONSTRUCTION'):
        out['SITE'] = plated('SITE', 3, {'START': ('CONSTRUCTION', 0), 'FRAME': ('CONSTRUCTION', 1)}, cols=2)
    if have('TRAPS'):
        out['TRAPS'] = loose('TRAPS', {f: ('TRAPS', i) for i, f in enumerate(('PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP', 'SPENT'))}, 96, foot=0.3)
    if have('WALL_POSTS'):
        out['ENERGY_WALL'] = loose('ENERGY_WALL', {f: ('WALL_POSTS', i) for i, f in enumerate(tiers)}, 84, foot=0.28)
    if not os.path.exists(os.path.join(ART, 'raw', 'OBSTACLES_1.jpg')):
        out['OBSTACLES'] = rock_obstacles()
    if have('OBSTACLES_1', 'OBSTACLES_2'):
        out['OBSTACLES'] = loose('OBSTACLES', {'DEBRIS': ('OBSTACLES_1', 0), 'WRECK': ('OBSTACLES_1', 1), 'ICE_SHARD': ('OBSTACLES_1', 2), 'SPORE': ('OBSTACLES_1', 3), 'ASTEROID': ('OBSTACLES_2', 0), 'STONES': ('OBSTACLES_2', 3)},
                                 {'DEBRIS': 180, 'WRECK': 190, 'ICE_SHARD': 170, 'SPORE': 170, 'ASTEROID': 270, 'STONES': 180}, cols=3, foot=0.24)
    icons(out)
    lines = ['// Written by tools/v2-base-sprites.py: where each painted frame is in its sheet (px), and its ground centre in the cell.',
             'export interface SpriteSheet {',
             '  /** The whole picture, and one frame of it. */',
             '  sheet: readonly [number, number];', '  cell: readonly [number, number];',
             '  /** The ground centre inside a frame. */', '  foot: readonly [number, number];',
             '  /** Pixels from the footprint\'s centre to its left or right corner (a loose thing: pixels a half-diagonal of a tile). */',
             '  half: number;', '  frames: Readonly<Record<string, readonly [number, number, number]>>;', '}',
             'export const SPRITES = {']
    for n, s in out.items():
        lines.append(f'  {n}: {json.dumps(s)},')
    lines.append('} as const satisfies Record<string, SpriteSheet>;')
    lines.append('/** The painted floors made so far (`art/<name>.webp`). */')
    lines.append(f'export const GROUNDS: readonly string[] = {json.dumps(floors)};')
    open(os.path.join(WEB, 'src', 'v2base', 'spriteArt.generated.ts'), 'w').write('\n'.join(lines) + '\n')
    for n, s in out.items():
        print(n, s['sheet'], s['cell'], s['foot'], os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')


main()
