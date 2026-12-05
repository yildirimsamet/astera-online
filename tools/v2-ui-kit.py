"""THE PAINTED UI KIT (owner 2026-12-04, D1: "oyunu komple bu şekilde tasarlamak").

    python3 tools/v2-ui-kit.py <ui-kit dir>     # reads <ui-kit dir>/raw/UI_*.png, writes apps/web/public/assets/v2base/kit

The owner's agent paints the parts on flat magenta, several to a sheet. Each part is found by cutting the sheet
along rows and columns that are magenta all the way (an XY cut), keyed by hue like the icons, freed of the magenta
that bled into its rim and saved at its painted size. Frames are stretched by CSS `border-image` (9-slice), so an
ornament in the middle of an edge would stretch: the two that have one are patched over with their plain edge.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'apps/web/public/assets/v2base/kit'

# Parts in reading order (top to bottom, left to right) per sheet.
SHEETS = {
    'UI_PANELS': ['window', 'card', 'chip', 'title'],
    'UI_BUTTONS_A': ['btn-primary', 'btn-primary-down', 'btn-disabled', 'btn-steel'],
    'UI_BUTTONS_B': ['btn-danger', 'btn-self', 'key-square', 'key-round'],
    'UI_TABS_BADGES': ['tab', 'tab-on', 'level', 'pill'],
    'UI_BARS': ['bar-track', 'plate-lock', 'dot', 'divider'],
    'UI_STAGE': ['stage-back', 'plinth'],
    'UI_TILES': ['tile', 'tile-on', 'tile-locked', 'close'],
    'UI_HUD': ['hud-slot', 'hud-top', 'dock', 'dock-tab'],
    'UI_FORMS': ['field', 'row', 'banner', 'dialog'],
    'UI_TOGGLES': ['toggle-off', 'toggle-on', 'slider-track', 'slider-knob'],
    'UI_BANNERS_TALL': ['banner-info', 'banner-good', 'banner-hostile', 'banner-neutral'],
    'UI_BANNERS_SHORT': ['strip-info', 'strip-good', 'strip-hostile', 'strip-neutral'],
    # The screen's side frame (owner 2026-12-04, N2; of two takes the second, its joints read as corners): the rails,
    # then the top and bottom joints stacked, left out (None): the owner took the corners off the same night.
    'UI_FRAMES_2': [None, None, None, None],  # the side rails were dropped (owner 2026-12-05)
}
# Sheets the painter split into cells with drawn lines: cut into quarters first, a margin inside each.
QUARTERED = {'UI_TOGGLES'}


def matte(rgb):
    """1 where the sheet's magenta is, 0 on a part."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return np.clip((np.minimum(r, b) - g - 70) / 110, 0, 1) * np.clip((np.minimum(r, b) - 120) / 80, 0, 1)


def runs(full):
    """[start, end) spans where `full` is False (a part is there), split by spans where it is True."""
    spans, start = [], None
    for i, empty in enumerate(full):
        if not empty and start is None:
            start = i
        if empty and start is not None:
            spans.append((start, i))
            start = None
    if start is not None:
        spans.append((start, len(full)))
    return spans


def parts(key):
    """Boxes (x0, y0, x1, y1) of the parts, top to bottom then left to right. A column holding parts stacked one over
    another (the frame's joints, beside its full-height rails) is cut again along its own empty rows."""
    solid = key < 0.5
    boxes = []
    for y0, y1 in runs(~solid.any(axis=1)):
        if y1 - y0 < 8:
            continue
        band = solid[y0:y1]
        for x0, x1 in runs(~band.any(axis=0)):
            if x1 - x0 < 8:
                continue
            rows = [(a, b) for a, b in runs(~band[:, x0:x1].any(axis=1)) if b - a >= 8]
            for a, b in rows:
                boxes.append((x0, y0 + a, x1, y0 + b))
    return boxes


def cut(sheet, box):
    x0, y0, x1, y1 = box
    m = 2
    tile = sheet[max(0, y0 - m):y1 + m, max(0, x0 - m):x1 + m].astype(np.float32)
    r, g, b = tile[..., 0], tile[..., 1], tile[..., 2]
    key = matte(tile)
    alpha = Image.fromarray(((1 - key) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    near = np.asarray(alpha.filter(ImageFilter.MinFilter(9))).astype(np.float32) / 255
    spill = np.clip(np.minimum(r, b) - g, 0, None) * (1 - near)
    rgb = np.stack([r - spill, g, b - spill], axis=-1).clip(0, 255).astype(np.uint8)
    return np.dstack([rgb, np.asarray(alpha)])


def plain_sides(img, keep=0.24, rim=0.10):
    """Cover the middle of the left and right edges with a plain stretch of the same edge (the window's mid lamps).
    Only the rim columns are patched: the fill between them keeps its own top-to-bottom shade, or a band of the
    lighter upper fill would end in a hard step half way down (owner 2026-12-04, L5)."""
    h, w = img.shape[:2]
    src0, src1 = int(h * keep), int(h * keep) + int(h * 0.06)
    a, b = int(h * 0.40), int(h * 0.60)
    edge = int(w * rim)
    for cols in (slice(0, edge), slice(w - edge, w)):
        strip = img[src0:src1, cols].copy()
        for y in range(a, b, strip.shape[0]):
            n = min(strip.shape[0], b - y)
            img[y:y + n, cols] = strip[:n]
    return img


def plain_bottom(img):
    """Cover the middle of the bottom edge with a plain stretch (the dock plate's notch)."""
    w = img.shape[1]
    src0, src1 = int(w * 0.14), int(w * 0.20)
    a, b = int(w * 0.30), int(w * 0.70)
    strip = img[:, src0:src1]
    for x in range(a, b, strip.shape[1]):
        n = min(strip.shape[1], b - x)
        img[:, x:x + n] = strip[:, :n]
    return img


PATCH = {'window': plain_sides, 'dock': plain_bottom}


def main():
    raw = Path(sys.argv[1]) / 'raw'
    OUT.mkdir(parents=True, exist_ok=True)
    for sheet_name, names in SHEETS.items():
        sheet = np.asarray(Image.open(raw / f'{sheet_name}.png').convert('RGB'))
        if sheet_name in QUARTERED:
            h, w = sheet.shape[:2]
            m = 12
            boxes = []
            for qy in (0, h // 2):
                for qx in (0, w // 2):
                    quarter = matte(sheet[qy + m:qy + h // 2 - m, qx + m:qx + w // 2 - m].astype(np.float32))
                    (x0, y0, x1, y1), = parts(quarter)
                    boxes.append((qx + m + x0, qy + m + y0, qx + m + x1, qy + m + y1))
        else:
            boxes = parts(matte(sheet.astype(np.float32)))
        if len(boxes) != len(names):
            raise SystemExit(f'{sheet_name}: found {len(boxes)} parts, expected {len(names)}')
        for name, box in zip(names, boxes):
            if name is None:
                continue
            img = cut(sheet, box)
            if name in PATCH:
                img = PATCH[name](img)
            path = OUT / f'{name}.webp'
            Image.fromarray(img, 'RGBA').save(path, quality=90, method=6)
            print(f'{name:18} {img.shape[1]:4} x {img.shape[0]:4}  {path.stat().st_size // 1024} KB')


main()
