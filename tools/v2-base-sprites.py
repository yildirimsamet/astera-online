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

from v2_base_metal import floor, metal, neon, step, stone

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
SPILL_INSIDE = {('BUILDER_DOCK', 3), *((f'CRYSTAL_STORAGE_{t}', n) for t in (2, 3) for n in range(4)), *((f'DEUTERIUM_STORAGE_{t}', n) for t in (2, 3) for n in range(4)),
                ('CRYSTAL_STORAGE_1', 3), ('DEUTERIUM_STORAGE_1', 0), ('DEUTERIUM_STORAGE_1', 1), ('DEUTERIUM_STORAGE_1', 2)}
# Sheets whose light was painted with a soft halo over the key: cut to the thing itself (no halo in the game).
HALO = {'OBSTACLES_1', 'OBSTACLES_2', 'ARC_PYLON', 'LAND_ROCKS'}  # RESEARCH_LAB left 2026-12-06: the new sheet has no halo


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
    if sheet in HALO:
        c[..., 3] = step(190, 245, c[..., 3]) * 255
    c[..., 3] *= biggest(c[..., 3])
    if sheet in DESKEW:
        c = deskew(c, DESKEW[sheet])
    return c


# Sheets painted with a little perspective (owner 2026-12-06: "sol arka çapraza doğru basıklaşıyorlar"): the plate's far
# edges fall at this slope while the near edges keep the true one. Measured on the bare hangar pad (0.555 far, 0.65 near);
# the shipyard came from the same painter and plate.
DESKEW = {'FLEET_HANGAR': 0.555, 'SHIPYARD': 0.555}


def deskew(c, far):
    """Lift the plate's far corner so its far edges run parallel to its near ones (one projective warp, the side corners
    and the near corner stay put). Rows are added on top first so tall parts lifted with it are not cut off."""
    pad = 64
    c = np.concatenate([np.zeros((pad, c.shape[1], 4), np.float32), c], axis=0)
    solid = c[..., 3] > 128
    ys, xs = np.nonzero(solid)
    x0, x1 = xs.min(), xs.max()
    yl, yr = ys[xs <= x0 + 2].mean(), ys[xs >= x1 + -2].mean()
    yb = ys.max()
    xb = xs[ys >= yb - 2].mean()
    mid, half, side = (x0 + x1) / 2, (x1 - x0) / 2, (yl + yr) / 2
    lo = [(x, np.nonzero(solid[:, x])[0].max()) for x in range(x0 + 8, x1 - 8, 3)]
    near = (np.polyfit(*zip(*[p for p in lo if p[0] < mid - 40]), 1)[0] - np.polyfit(*zip(*[p for p in lo if p[0] > mid + 40]), 1)[0]) / 2
    src = [(x0, yl), (x1, yr), (xb, yb), (mid, side - far * half)]
    dst = [(x0, yl), (x1, yr), (xb, yb), (mid, side - near * half)]
    rows = []
    for (u, v), (x, y) in zip(src, dst):            # output (x, y) -> input (u, v), as PIL's PERSPECTIVE wants
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); rows.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    coef = np.linalg.solve(np.array(rows, np.float64), np.array([q for p in src for q in p], np.float64))
    img = Image.fromarray(np.clip(c + 0.5, 0, 255).astype(np.uint8), 'RGBA')
    return np.asarray(img.transform(img.size, Image.PERSPECTIVE, tuple(coef), Image.BICUBIC)).astype(np.float32)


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


# The colour of a foundation plate's lamps: a refinery's own molten alloy, a tower's own shot.
LAMPS = {
    'COMMAND_CENTER': (40, 235, 210), 'ALLOY_REFINERY': (255, 130, 40), 'ALLOY_STORAGE': (255, 130, 40), 'CRYSTAL_EXTRACTOR': (40, 200, 255), 'CRYSTAL_STORAGE': (40, 200, 255),
    'DEUTERIUM_DRILL': (80, 255, 90), 'DEUTERIUM_STORAGE': (80, 255, 90), 'SHIPYARD': (255, 190, 40), 'FLEET_HANGAR': (60, 150, 255), 'REPAIR_YARD': (255, 190, 40),
    'RESEARCH_LAB': (190, 80, 255), 'CLAN_HANGAR': (190, 80, 255), 'BUILDER_DOCK': (255, 190, 40), 'BASTION': (60, 150, 255), 'HARPOON': (190, 80, 255),
    'MORTAR': (255, 70, 120), 'THORN': (255, 60, 50), 'ARC_PYLON': (40, 200, 255),
    'RADAR_STATION': (40, 235, 210), 'PROBE_BATTERY': (190, 80, 255), 'MINING_DOCK': (255, 190, 40), 'WEAPONS_WORKSHOP': (255, 70, 60), 'INTERCEPT_RAMP': (90, 215, 255),
    'LAUNCH_PAD': (255, 190, 40),
}


# The sheets painted in the owner's aggressive style (2026-12-06: dark gunmetal, lamps PAINTED into the foundation plate).
# They get neither generated plate lamps (`neon`: it would double the painted ones) nor the metal coat (`metal` blew the
# gunmetal out to bright steel and dulled the painted amber and green). More names join as their sheets are repainted;
# the old-style sheets keep their coat and lamps. These are type names (`ALLOY_STORAGE`), not per-tier sheet names.
NEW_STYLE = {'ALLOY_REFINERY', 'ALLOY_STORAGE', 'COMMAND_CENTER', 'SITE', 'CRYSTAL_EXTRACTOR', 'CRYSTAL_STORAGE', 'DEUTERIUM_DRILL',
             'DEUTERIUM_STORAGE', 'FLEET_HANGAR', 'LAUNCH_PAD', 'RADAR_STATION', 'ENERGY_WALL', 'SHIPYARD', 'RESEARCH_LAB'}


def finish(name, f, p, ax, ay, half):
    """A frame's last coat: steel and shine; a standing building's plate lamps. A wreck is dull and dark."""
    if name in NEW_STYLE:
        return p
    if f == 'RUIN':
        return metal(p, .45)
    p = metal(p, .9, (.52, .66)) if name == 'SITE' else metal(p)
    return neon(p, ax, ay, half, LAMPS[name]) if name in LAMPS else p


def half_tank(frames):
    """The half-full deuterium tank was painted as full as the full one: the full tank's liquid up to the middle, the empty glass over it."""
    for t in (1, 2, 3):
        if f'T{t}_FULL' not in frames:
            continue
        full, empty = frames[f'T{t}_FULL'], frames[f'T{t}_EMPTY']
        h, w = full.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        green = full[..., 1] - np.maximum(full[..., 0], full[..., 2]) > 45
        # The liquid's own rows: a few green pixels of lamp glow above and below it do not count (the new art has some).
        rows = np.nonzero((green & (full[..., 3] > 200)).sum(axis=1) >= 30)[0]
        top, bottom = rows.min(), rows.max()
        # Its width where only the liquid is green: the first rows under its surface.
        xs = np.nonzero((green & (full[..., 3] > 200))[top:top + 20].any(axis=0))[0]
        cx, a, cy = (xs.min() + xs.max()) / 2, (xs.max() - xs.min()) / 2, (top + bottom) / 2
        e = ((xx - cx) / a) ** 2
        brim = cy + a * .30 * np.sqrt(np.clip(1 - e, 0, 1))
        back = cy - a * .30 * np.sqrt(np.clip(1 - e, 0, 1))
        half = full.copy()
        over = green & (yy < brim)
        half[over] = empty[over]
        top = over & (yy > back)
        half[top, :3] = full[top, :3] * .55 + np.array([150, 255, 160]) * .45
        frames[f'T{t}_HALF'] = half


def plated(name, size, cells, cols=4, mend=None):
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
    if mend:
        mend(frames)
    frames = {f: finish(name, f, p, ax, ay, half) for f, p in frames.items()}
    return pack(name, frames, cols, round(size * PX, 1), ax, ay, w, h)


def loose(name, cells, width, cols=4, foot=0.16, coat=lambda f, p: metal(p)):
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
    return pack(name, {f: coat(f, resample(c, cx, cy, s, s, w, h, ax, ay)) for f, (c, cx, cy, s) in cut.items()}, cols, PX, ax, ay, w, h)


# The land's painted rocks: kind → (sheet, cell). `LAND_PROPS` joins when it is painted.
LAND = {'CLUSTER': [('LAND_ROCKS', 0), ('LAND_ROCKS_2', 1)], 'BOULDER': [('LAND_ROCKS', 0), ('LAND_ROCKS', 1)], 'SPIRE': [('LAND_ROCKS_2', 0)],
        'CRYSTAL': [('LAND_ROCKS', 2), ('LAND_ROCKS', 3)], 'CRATER': [('LAND_ROCKS_2', 2)], 'MOUNTAIN': [('LAND_ROCKS_2', 3), ('LAND_ROCKS', 1), ('LAND_ROCKS_2', 0)]}
LAND_CELL = 336


def land():
    """The rocks round the field in one atlas (`art/LAND.webp`); returns its size and where each kind's pictures are."""
    cells = list(dict.fromkeys(c for kind in LAND.values() for c in kind))
    cols = 3
    sheet = np.zeros((-(-len(cells) // cols) * LAND_CELL, cols * LAND_CELL, 4), np.float32)
    at = {}
    for i, (name, n) in enumerate(cells):
        c = cell_of(name, n)
        x0, y0, x1, y1 = box_of(c, 60)
        s = (LAND_CELL - 12) / max(x1 - x0, y1 - y0)
        w, h = int(np.ceil((x1 - x0) * s)), int(np.ceil((y1 - y0) * s))
        x, y = (i % cols) * LAND_CELL + 6, (i // cols) * LAND_CELL + 6
        p = stone(resample(c, x0, y0, s, s, w, h, 0, 0), warm=(.9, .99))
        sheet[y:y + h, x:x + w] = bleed(p)
        at[(name, n)] = [x, y, w, h]
    Image.fromarray(np.clip(sheet + 0.5, 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'LAND.webp'), quality=86, method=6, alpha_quality=95, exact=True)
    print('LAND', sheet.shape[1::-1], os.path.getsize(os.path.join(OUT, 'LAND.webp')) // 1024, 'KB')
    return [sheet.shape[1], sheet.shape[0]], {kind: [at[c] for c in cs] for kind, cs in LAND.items()}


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
        if name == 'GROUND_FIELD':
            a = floor(a)
        else:  # the wild land's grain alone, even about the middle grey: the mineral map colours it
            g = a @ np.array([.3, .59, .11], np.float32)
            a = np.repeat((128 + (g - g.mean()) * 1.5)[..., None], 3, axis=2)
        Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB').save(os.path.join(OUT, name + '.webp'), quality=86, method=6)
        print(name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')
    return found


def main():
    floors = grounds()
    out = {}
    tiers = ('T1', 'T2', 'T3', 'RUIN')
    for name, size in (('COMMAND_CENTER', 4), ('ALLOY_REFINERY', 3), ('CRYSTAL_EXTRACTOR', 3), ('DEUTERIUM_DRILL', 3), ('SHIPYARD', 3), ('FLEET_HANGAR', 4),
                       ('RESEARCH_LAB', 3), ('CLAN_HANGAR', 3), ('REPAIR_YARD', 3), ('MORTAR', 3), ('THORN', 3), ('ARC_PYLON', 2),
                       ('RADAR_STATION', 3), ('PROBE_BATTERY', 2), ('MINING_DOCK', 3), ('WEAPONS_WORKSHOP', 3), ('INTERCEPT_RAMP', 3), ('LAUNCH_PAD', 3)):
        if have(name):
            out[name] = plated(name, size, {f: (name, i) for i, f in enumerate(tiers)})
    for name in ('ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE'):
        painted = [t for t in (1, 2, 3) if os.path.exists(os.path.join(ART, 'raw', f'{name}_{t}.jpg'))]
        if not painted:
            print('missing', name)
            continue
        cells = {f'T{t}_{s}': (f'{name}_{t}', i) for t in painted for i, s in enumerate(('EMPTY', 'HALF', 'FULL'))}
        out[name] = plated(name, 3, {**cells, 'RUIN': (f'{name}_{painted[-1]}', 3)}, cols=3, mend=half_tank if name == 'DEUTERIUM_STORAGE' else None)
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
        # Each post stands on its own 1-tile plate (the new sheet), so a chain of them reads as one armoured wall base.
        out['ENERGY_WALL'] = plated('ENERGY_WALL', 1, {f: ('WALL_POSTS', i) for i, f in enumerate(tiers)})
    if have('OBSTACLES_1', 'OBSTACLES_2'):
        out['OBSTACLES'] = loose('OBSTACLES', {'DEBRIS': ('OBSTACLES_1', 0), 'WRECK': ('OBSTACLES_1', 1), 'ICE_SHARD': ('OBSTACLES_1', 2), 'SPORE': ('OBSTACLES_1', 3), 'ASTEROID': ('OBSTACLES_2', 0), 'STONES': ('OBSTACLES_2', 3)},
                                 {'DEBRIS': 180, 'WRECK': 190, 'ICE_SHARD': 170, 'SPORE': 170, 'ASTEROID': 270, 'STONES': 180}, cols=3, foot=0.24,
                                 coat=lambda f, p: metal(p * np.array([.8, .8, .84, 1], np.float32)) if f in ('DEBRIS', 'WRECK') else stone(p))
    icons(out)
    land_px, land_art = land()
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
    lines.append('/** The land\'s rocks (`art/LAND.webp`): its size, and each kind\'s pictures, [x, y, w, h]. */')
    lines.append(f'export const LAND_PX = {json.dumps(land_px)} as const;')
    lines.append(f'export const LAND_ART = {json.dumps(land_art)} as const;')
    open(os.path.join(WEB, 'src', 'v2base', 'spriteArt.generated.ts'), 'w').write('\n'.join(lines) + '\n')
    for n, s in out.items():
        print(n, s['sheet'], s['cell'], s['foot'], os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')


main()
