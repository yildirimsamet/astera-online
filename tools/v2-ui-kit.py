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
    # The stepped frames (owner 2026-12-06: "hafif zig-zag'lı kenarlıklar"): a thin and a thick frame, see-through inside,
    # and the crests that sit on the middle of a top and a bottom edge (cut apart so a stretched edge never squashes them).
    'UI_FRAMES_STEPPED': ['frame', 'frame-thick', 'crest-top', 'crest-top-thick', 'crest-bottom', 'crest-bottom-thick'],
}
# Parts made from the thin stepped frame with their inside filled (top colour, bottom colour): they replace the flat
# UI_PANELS / UI_FORMS takes of the same names.
BAR_LAMP = slice(96, 156)  # the window's upper side lamp with a little metal round it
BAR_RIM = 95  # rows of the window's rim kept above and below: the corner and its step, not the lamps
FILLED = {'window': ((16, 26, 46), (11, 18, 34)), 'dialog': ((16, 26, 46), (11, 18, 34)), 'card': ((22, 34, 58), (18, 28, 48))}
# Sheets the painter split into cells with drawn lines: cut into quarters first, a margin inside each.
QUARTERED: set[str] = set()  # the 2026-12-06 toggles sheet is in plain reading order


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


def rim_band(img):
    """(start, length) of the metal rim along the image's TOP edge, read down its middle column: from the first opaque
    row to where the inside begins (the fill's own colour, or see-through)."""
    h, w = img.shape[:2]
    col = img[:, w // 2].astype(np.float32)
    start = int(np.argmax(col[:, 3] > 128))
    inside = col[h // 3:h // 2]
    fill = np.median(inside[:, :3], axis=0)
    see_through = np.median(inside[:, 3]) < 128
    for y in range(start + 2, h // 3):
        if (col[y, 3] < 128) if see_through else (np.abs(col[y, :3] - fill).max() < 14 and np.abs(col[y + 3, :3] - fill).max() < 14):
            return start, y - start
    return start, 0


def thicken(img, add):
    """The painted rims read about 1.5 px on a phone (owner 2026-12-06: "neredeyse gözükmüyor, 2px kalınlaşsın"). Widen each
    edge's rim band by `add` source pixels, the corners with it, so the 9-slice corners keep their size in the game."""
    for turn in range(4):
        img = np.rot90(img).copy()
        start, r = rim_band(img)
        if r < 2:
            continue
        band = Image.fromarray(img[start:start + r]).resize((img.shape[1], r + add), Image.LANCZOS)
        img[start:start + r + add] = np.asarray(band)
    return img


# Source pixels added to each rim, from the part's game scale (border-image width / slice): about +1.5 to +2 px on screen.
THICKEN = {'window': 7, 'dialog': 7, 'card': 7, 'row': 6, 'field': 6, 'tab': 10, 'key-square': 8, 'tile': 9, 'tile-on': 9,
           'tile-locked': 9, 'dock': 7, 'hud-top': 12, 'title': 6}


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
            if name in THICKEN:
                img = thicken(img, THICKEN[name])
            path = OUT / f'{name}.webp'
            Image.fromarray(img, 'RGBA').save(path, quality=90, method=6)
            print(f'{name:18} {img.shape[1]:4} x {img.shape[0]:4}  {path.stat().st_size // 1024} KB')
    frame = np.asarray(Image.open(OUT / 'frame.webp').convert('RGBA'))
    for name, (top, bottom) in FILLED.items():
        img = filled(frame, top, bottom)
        path = OUT / f'{name}.webp'
        Image.fromarray(img, 'RGBA').save(path, quality=90, method=6)
        print(f'{name:18} {img.shape[1]:4} x {img.shape[0]:4}  {path.stat().st_size // 1024} KB (stepped, filled)')
    # the top bar and the dock (owner 2026-12-07): the window's top and bottom rims joined round one of its amber side
    # lamps (rows 105-147, centred in BAR_LAMP), which the bar's 9-slice stretches a little to the bar's middle.
    # The owner reworked bar.webp by hand in Photoshop (2026-12-07): it is made here only when it is missing, so a rerun
    # never overwrites the owner's edit. Keep it 580 x 250 with rims 95 / 176 / 95 / 178 (the CSS slices).
    if not (OUT / 'bar.webp').exists():
        win = np.asarray(Image.open(OUT / 'window.webp').convert('RGBA'))
        bar = np.concatenate([win[:BAR_RIM], win[BAR_LAMP], win[-BAR_RIM:]])
        Image.fromarray(bar, 'RGBA').save(OUT / 'bar.webp', quality=90, method=6)
        print(f'bar                {bar.shape[1]:4} x {bar.shape[0]:4}  (window rims)')


def filled(frame, top, bottom):
    """The see-through inside of a frame (everything clear joined to its centre) painted top-to-bottom from `top` to `bottom`."""
    from PIL import ImageDraw
    mask = Image.fromarray(((frame[..., 3] < 128) * 255).astype(np.uint8)).copy()  # fromarray shares the buffer; floodfill on it silently does nothing
    ImageDraw.floodfill(mask, (frame.shape[1] // 2, frame.shape[0] // 2), 128)
    reach = Image.fromarray(((np.asarray(mask) == 128) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    inside = (np.asarray(reach) > 0) & (frame[..., 3] < 250)
    out = frame.astype(np.float32).copy()
    t = np.linspace(0, 1, frame.shape[0])[:, None, None]
    paint = np.array(top, np.float32) * (1 - t) + np.array(bottom, np.float32) * t
    a = out[..., 3:4] / 255
    under = np.broadcast_to(paint, out[..., :3].shape)
    out[..., :3] = np.where(inside[..., None], out[..., :3] * a + under * (1 - a), out[..., :3])
    out[..., 3] = np.where(inside, 255, out[..., 3])
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


if __name__ == '__main__':
    main()
