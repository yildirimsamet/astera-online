"""
The painted base's finish (owner 2026-12-03: "yarı cosy, yarı keskin, biraz daha metalik, biraz daha parlak; yer yer
ufak neonlar"). The paintings stay as they are; `metal` flattens their soft airbrush, cuts their edges sharp and turns
their creams and greys to steel that shines, `neon` lets lamps into a foundation plate's front edges, `stone` cools a
rock. Used by `v2-base-sprites.py`.
"""
import numpy as np


def box(a, r):
    """Mean over a (2r+1)² window (edges repeat)."""
    p = np.pad(a, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (a.ndim - 2), 'edge').astype(np.float64)
    c = p.cumsum(0).cumsum(1); n = 2 * r + 1
    return ((c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)).astype(np.float32)


def guided(L, r, eps):
    m = box(L, r); v = box(L * L, r) - m * m
    k = v / (v + eps)
    return box(k, r) * L + box(m * (1 - k), r)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


RAMP_AT = np.array([0, .18, .38, .55, .72, .86, 1.0])
RAMP = np.array([[8, 11, 18], [30, 37, 50], [78, 90, 110], [122, 138, 160], [176, 194, 214], [226, 238, 250], [255, 255, 255]], np.float32) / 255


def metal(p, amount=1.0, plain=(.22, .46)):
    """p: (h, w, 4) 0–255; `plain`: how coloured a thing may be and still be steel (wooden crates become steel ones). Its planes flattened, its edges cut sharp, its greys and creams turned to steel that shines; its colours kept."""
    rgb = p[..., :3] / 255; a = p[..., 3]
    hi = rgb.max(-1); lo = rgb.min(-1); L = rgb @ np.array([.3, .59, .11], np.float32)
    sat = (hi - lo) / np.maximum(hi, 1e-3)
    lit = step(.62, .9, sat) * step(.45, .7, hi)
    flat = guided(L, 3, .004)                       # the soft airbrush goes, the edges stay
    fine = L - box(L, 2)
    Ln = np.clip(flat + 1.15 * fine, 0, 1)
    # bevels: the side of an edge that faces the sun (upper left) catches it, the other drops
    sh = np.roll(np.roll(flat, 1, 0), 1, 1)
    bev = np.clip(flat - sh, -.25, .25)
    Ln = np.clip(Ln + .55 * np.maximum(bev, 0) + .25 * np.minimum(bev, 0), 0, 1)
    # metal tone: deep shade, a bright band with a darker one under it
    M = Ln + .16 * np.exp(-((Ln - .70) / .085) ** 2) - .10 * np.exp(-((Ln - .50) / .07) ** 2) + .05 * step(.8, 1, Ln) - .05 * step(.35, .05, Ln) * (Ln > 0)
    # wide pale walls come down to brushed steel, and carry the sky's streaks (a polished face is never one flat white)
    wide = step(.55, .82, box(L * (a > 128), 9))
    h, w = L.shape
    yy, xx = np.mgrid[0:h, 0:w]
    streak = np.maximum(0, np.sin((xx * .5 + yy * .87) * (2 * np.pi / 58))) ** 6
    M = M - .20 * wide * step(.45, .8, M) + .15 * streak * step(.22, .5, M)
    M = np.clip(M, 0, 1)
    steel = np.stack([np.interp(M, RAMP_AT, RAMP[:, k]) for k in range(3)], -1)
    grey = 1 - step(*plain, sat)
    # pale violet and cyan light (a hologram, a crystal's shine) is light, not metal
    grey = np.where((rgb[..., 2] > rgb[..., 0] + .04) & (sat > .10) & (hi > .62), grey * .3, grey)
    grey = grey[..., None] * .82
    # colours: deeper, with a white edge of light where they are brightest
    k = (M / np.maximum(L, .04))[..., None]
    col = np.clip(rgb * np.clip(k, .55, 1.7), 0, 1)
    g = col @ np.array([.3, .59, .11], np.float32)
    col = np.clip(g[..., None] + (col - g[..., None]) * 1.14, 0, 1)
    spec = step(.70, .95, M)[..., None] * (1 - lit[..., None]) * .38
    col = col + (1 - col) * spec
    out = col * (1 - grey) + steel * grey
    out = out * (1 - lit[..., None]) + np.clip(rgb * 1.10, 0, 1) * lit[..., None]
    out = rgb + (out - rgb) * amount
    return np.dstack([np.clip(out, 0, 1) * 255, a]).astype(np.float32)


def neon(p, ax, ay, half, colour, iso=1 / np.sqrt(3)):
    """Lamps let into the foundation plate's two front edges (only where the plate itself shows)."""
    h, w = p.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xx - ax) / half; v = (yy - ay) / (half * iso)
    rgb = p[..., :3] / 255
    L = rgb @ np.array([.3, .59, .11], np.float32); hi = rgb.max(-1); sat = (hi - rgb.min(-1)) / np.maximum(hi, 1e-3)
    plate = (L < .42) & (sat < .5) & (p[..., 3] > 200)
    out = p.copy()
    c = np.array(colour, np.float32)
    for s in (-1, 1):
        d = (1 - (s * u + v)) / np.sqrt(2) * half * .62      # px in from this front edge
        along = (v - s * u + 1) / 2                        # 0 at the side corner, 1 at the front corner
        for lo, to in ((.16, .40), (.60, .84)):
            core = (along > lo) & (along < to) & (np.abs(d - 9) < 1.1)
            rim = (along > lo) & (along < to) & (np.abs(d - 9) < 2.4) & ~core
            if (core & plate).sum() < .7 * core.sum():
                continue                                   # something stands on it: no broken lamps
            core, rim = core & plate, rim & plate
            out[core, :3] = np.clip(c + 40, 0, 255)
            out[rim, :3] = out[rim, :3] * .45 + c * .42
    return out


def stone(p, cool=(.82, .93, 1.12), amount=.8, warm=(.62, .8)):
    """A rock of a colder world: its browns drawn to slate, its planes flattened, its edges cut; crystals keep their light
    (`warm`: how bright an orange must be to be light and not rust)."""
    rgb = p[..., :3] / 255
    hi = rgb.max(-1); lo = rgb.min(-1); L = rgb @ np.array([.3, .59, .11], np.float32)
    sat = (hi - lo) / np.maximum(hi, 1e-3)
    light = np.maximum(step(.2, .4, sat) * step(.05, .2, rgb[..., 2] - rgb[..., 0]), step(.45, .62, sat) * step(*warm, hi))
    flat = guided(L, 3, .003)
    Ln = np.clip(flat + 1.0 * (L - box(L, 2)), 0, 1)
    bev = np.clip(flat - np.roll(np.roll(flat, 1, 0), 1, 1), -.25, .25)
    Ln = np.clip(Ln + .4 * np.maximum(bev, 0) + .2 * np.minimum(bev, 0), 0, 1)
    k = (Ln / np.maximum(L, .04))[..., None]
    col = np.clip(rgb * np.clip(k, .55, 1.6), 0, 1)
    g = (col @ np.array([.3, .59, .11], np.float32))[..., None]
    slate = np.clip((g + (col - g) * .38) * np.array(cool, np.float32), 0, 1)
    out = col + (slate - col) * amount
    out = out * (1 - light[..., None]) + np.clip(rgb * 1.08, 0, 1) * light[..., None]
    return np.dstack([np.clip(out, 0, 1) * 255, p[..., 3]]).astype(np.float32)


def floor(a):
    """A floor of a colder world ((h, w, 3) 0–255): slate with its rust left in it, its cracks cut sharper."""
    rgb = a / 255
    hi = rgb.max(-1); lo = rgb.min(-1); L = rgb @ np.array([.3, .59, .11], np.float32)
    rust = step(.45, .7, (hi - lo) / np.maximum(hi, 1e-3))[..., None]
    g = np.clip(L + .8 * (L - box(L, 2)) + .15 * (L - box(L, 24)), 0, 1)[..., None]
    slate = (g + (rgb - L[..., None]) * .22) * np.array([.86, .97, 1.16], np.float32)
    return np.clip(slate * (1 - rust * .55) + rgb * rust * .55, 0, 1) * 255
