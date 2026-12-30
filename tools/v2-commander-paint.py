#!/usr/bin/env python3
"""
THE THREE COMMANDER SHIPS' OWN PAINT (design audit A3, owner 2026-12-30: "üç gemi aynı gri"): each hull wears one colour,
the ability's, on its plates: Akıncı red-orange wings and cowls, Hisar steel-blue armour and prows, Kılavuz purple prongs
and wings. Paint, not light: the colour goes into the albedo, over the plates' own seams and wear, and the painted metal
turns into coated metal in the orm map (less mirror, so the sky no longer greys the colour).

Which plate is painted is told by where it stands on the ship (`PLATES`), not by where it lies in the atlas: every texel is
first given its place on the hull. The runway (`pad`) has its white deck painted graphite (A2): a grey ship stood on
white plates and was not found. Called by `tools/v2-commander-lods.mjs`.

Usage: python3 -I tools/v2-commander-paint.py <dir> <hull>   (akinci, hisar, kilavuz or pad; <dir>/mesh.bin, albedo.webp, orm.webp -> albedo.png, orm.png)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

DIR, HULL = Path(sys.argv[1]), sys.argv[2]


def places(size: int) -> np.ndarray:
    """For every texel: along the hull (nose 1, tail -1), out from its middle (0..1), up; NaN off the atlas."""
    tris = np.frombuffer((DIR / 'mesh.bin').read_bytes(), dtype='<f4').reshape(-1, 3, 5)
    out = np.full((size, size, 3), np.nan, dtype=np.float32)
    for tri in tris:
        uv = tri[:, 3:5] * size - 0.5
        lo, hi = np.floor(uv.min(0)).astype(int) - 1, np.ceil(uv.max(0)).astype(int) + 2
        lo, hi = np.maximum(lo, 0), np.minimum(hi, size)
        if (hi <= lo).any():
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
        a, b, c = uv
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-6:
            continue
        v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
        w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
        inside = (v >= -0.08) & (w >= -0.08) & (v + w <= 1.08)
        at = tri[0, :3] + v[..., None] * (tri[1, :3] - tri[0, :3]) + w[..., None] * (tri[2, :3] - tri[0, :3])
        part = out[lo[1]:hi[1], lo[0]:hi[0]]
        part[inside] = np.stack([-at[..., 2], np.abs(at[..., 0]), at[..., 1]], -1)[inside]
    # The atlas's gutters take the nearest plate's place, so a seam shows no bare edge once the picture is made small.
    for _ in range(6):
        for shift, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            near, bare = np.roll(out, shift, axis), np.isnan(out[..., 0])
            out[bare] = near[bare]
    return out


def srgb(hexed: str) -> np.ndarray:
    return np.array([int(hexed[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255


albedo = np.asarray(Image.open(DIR / 'albedo.webp').convert('RGB'), dtype=np.float32) / 255
size = albedo.shape[0]
at = places(size)
along, out, up = at[..., 0], at[..., 1], at[..., 2]
# The green of the Kılavuz's old trim is paler than the other two's.
TRIM_FROM = 0.09 if HULL == 'kilavuz' else 0.16
light = albedo @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
vivid = albedo.max(-1) - albedo.min(-1)
trim = np.asarray(Image.fromarray(((vivid > TRIM_FROM) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0
pale = (light > 0.46) & ~trim

# Where each hull is painted, its paint, and what its old trim turns into.
PLATES = {
    'akinci': {
        'paint': '#e64e18', 'trim': '#f1ece2',
        'dark': (out > 0.30) & (along < 0.2), 'pale': (along > 0.42) | (out > 0.42),
    },
    'hisar': {
        'paint': '#3d6f9e', 'trim': '#dfe7ec',
        'dark': (along > 0.46) | (out > 0.36) & (along < 0.12), 'pale': (along > 0.42),
    },
    'kilavuz': {
        'paint': '#7a3fc4', 'trim': '#4a2283',
        'dark': (out > 0.40) & (along < 0.3) | (along > 0.30) & (out > 0.13), 'pale': (along > 0.16) & (out > 0.13) | (out > 0.45),
    },
    # The runway lies along x: its deck's two white strips, not the arrows between them or the rims round them.
    'pad': {
        'paint': '#2b333d', 'trim': None,
        'dark': np.zeros_like(pale), 'pale': (np.abs(along) > 0.115) & (np.abs(along) < 0.325) & (up < -0.045),
    },
}[HULL]
if PLATES['trim'] is None:
    trim = np.zeros_like(trim)

paint = srgb(PLATES['paint'])
painted = ((PLATES['dark'] & ~pale) | (PLATES['pale'] & pale)) & ~trim & ~np.isnan(along)
# The plate's own drawing stays: seams darker, scuffed edges lighter than the plate round them.
soft = np.asarray(Image.fromarray((light * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(size / 64)), dtype=np.float32) / 255
# The deck's strips are plain: against the dark plates round them the blur would find wear all along their edges.
flat = float(np.median(light[painted])) if HULL == 'pad' else soft
detail = np.clip(light / np.maximum(flat, 0.08), 0.35, 1.5)
tone = np.where(pale, 1.0, 0.8) * detail
coat = np.clip(paint * np.minimum(tone, 1.12)[..., None], 0, 1)
# On an edge far lighter than its plate the paint is worn through to the metal: tinting it made the edges look lit.
worn = np.clip((detail - 1.22) / 0.25, 0, 0.6)[..., None]
coat = coat * (1 - worn) + albedo * worn
result = np.where(painted[..., None], coat, albedo)
if PLATES['trim'] is not None:
    trim_tone = np.clip(light / max(float(np.median(light[trim])), 0.1), 0.5, 1.15)
    result = np.where(trim[..., None], np.clip(srgb(PLATES['trim']) * trim_tone[..., None], 0, 1), result)
Image.fromarray((result * 255).round().astype('uint8')).save(DIR / 'albedo.png')

orm_image = Image.open(DIR / 'orm.webp').convert('RGB')
orm = np.asarray(orm_image, dtype=np.float32).copy()
cover = np.asarray(Image.fromarray(((painted | trim) * 255).astype('uint8')).resize(orm_image.size, Image.BOX), dtype=np.float32) / 255
orm[..., 2] = orm[..., 2] * (1 - cover) + 90 * cover
orm[..., 1] = orm[..., 1] * (1 - cover) + np.clip(orm[..., 1], 95, 150) * cover
Image.fromarray(orm.round().astype('uint8')).save(DIR / 'orm.png')
print(f'{HULL}: {painted.mean() * 100:.0f}% of the atlas painted')
