"""
THE BASE'S OWN FLOOR (owner 2026-12-25). A raised deck of cast alloy plates, seen from above and lit once by the game's
sun: large calm plates (6 to 9 tiles) in the land's own navy, their seams barely there (owner, second round: "büyük levha
çizgileri biraz daha sakin"), a few small hatches, a kerb round the land that can be built on. No roads, no stripes: a
player builds anywhere on it, so it may not say where (owner 2026-12-17: calm under what stands on it).

  python3 -I tools/moonbase/floor.py <work dir>        → floor.png (2048², ±HALF tiles, the deck's top)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

WORK = Path(sys.argv[1])
HALF, OUT, SS = 19.5, 2048, 2
N = OUT * SS
PX = N / (2 * HALF)
rng = np.random.default_rng(5)
axis = ((np.arange(N) + 0.5) / PX - HALF).astype(np.float32)
X, Z = np.meshgrid(axis, axis)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fbm(seed, longest, shortest, beta):
    r = np.random.default_rng(seed)
    f = np.hypot(np.fft.fftfreq(N, 1 / PX)[:, None], np.fft.rfftfreq(N, 1 / PX)[None, :]).astype(np.float32)
    amp = np.where((f >= 1 / longest) & (f <= 1 / shortest), np.maximum(f, 1e-6) ** (-beta / 2), 0).astype(np.float32)
    out = np.fft.irfft2(amp * np.exp(2j * np.pi * r.random(f.shape, np.float32)), s=(N, N)).astype(np.float32)
    return (out - out.mean()) / out.std()


H = np.zeros((N, N), np.float32)       # relief, tiles
tone = np.ones((N, N), np.float32)     # each plate's own shade
seam = np.full((N, N), 9.0, np.float32)  # distance to the nearest plate's edge


def cells(x0, z0, w, h):
    s = lambda v: int(round((v + HALF) * PX))
    return slice(s(z0), s(z0 + h)), slice(s(x0), s(x0 + w))


def plate(x0, z0, w, h, shade, cut=0.0):
    c = cells(x0, z0, w, h)
    x, z = X[c], Z[c]
    d = np.minimum(np.minimum(x - x0, x0 + w - x), np.minimum(z - z0, z0 + h - z))
    if cut:  # its corners cut off, as armour plates are
        cx, cz = np.minimum(x - x0, x0 + w - x), np.minimum(z - z0, z0 + h - z)
        d = np.minimum(d, (cx + cz - cut) * 0.7071)
    seam[c] = d
    tone[c] = shade
    return c, d


# The plates: squares of 9, some whole, most cut into halves, thirds and quarters, always on the tiles' own lines.
def split(x, z, w, h, depth):
    if depth and max(w, h) > 3 and rng.random() < (0.55 if depth == 2 else 0.12):
        if (w >= h and w > 3) or h <= 3:
            a = 3 * int(rng.integers(1, max(2, w // 3)))
            split(x, z, a, h, depth - 1), split(x + a, z, w - a, h, depth - 1)
        else:
            a = 3 * int(rng.integers(1, max(2, h // 3)))
            split(x, z, w, a, depth - 1), split(x, z + a, w, h - a, depth - 1)
        return
    plate(x, z, w, h, 1 + 0.035 * rng.normal())


for gx in range(4):
    for gz in range(4):
        split(-18 + 9 * gx, -18 + 9 * gz, 9, 9, 2)
# The kerb round it: long lighter blocks, their joints every three tiles.
for side in range(4):
    for i in range(12):
        a = -18 + 3 * i
        box = [(a, -HALF, 3, 1.5), (a, 18, 3, 1.5), (-HALF, a, 1.5, 3), (18, a, 1.5, 3)][side]
        plate(*box, 1.32 + 0.03 * rng.normal(), 0.0)
for x, z in ((-HALF, -HALF), (18, -HALF), (-HALF, 18), (18, 18)):
    plate(x, z, 1.5, 1.5, 1.36, 0.0)

GAP, LIP = 0.028, 0.10
kerbed = smooth(17.9, 18.0, np.maximum(np.abs(X), np.abs(Z)))  # the kerb keeps its edge, the plates only a hint of one
H += (-0.10 * smooth(GAP + 0.02, GAP - 0.01, seam) + 0.035 * smooth(GAP, LIP, seam)) * (0.16 + 0.6 * kerbed)
wear = np.exp(-((seam - 0.075) / 0.035) ** 2)
dark = smooth(GAP + 0.012, GAP - 0.004, seam) * (0.30 + 0.5 * kerbed)

grate = np.zeros_like(H)


def hatch(x, z, w, h):
    """A service hatch let into a plate: a rim, slats across it."""
    c = cells(x - w / 2, z - h / 2, w, h)
    u, v = X[c] - x, Z[c] - z
    d = np.minimum(w / 2 - np.abs(u), h / 2 - np.abs(v))
    along = u if w > h else v
    slats = 0.5 + 0.5 * np.cos(along * 2 * np.pi / 0.16)
    inside = smooth(0.085, 0.1, d)
    H[c] = np.where(d > 0, 0.03 - 0.09 * inside + 0.06 * inside * smooth(0.35, 0.65, slats), H[c])
    grate[c] = np.maximum(grate[c], inside * (1 - 0.75 * smooth(0.35, 0.65, slats)))


taken = set()
while len(taken) < 9:
    i, j = int(rng.integers(-5, 6)), int(rng.integers(-5, 6))
    if (i, j) in taken:
        continue
    taken.add((i, j))
    x, z = 3 * i + rng.choice([-1, 1]), 3 * j + rng.choice([-1, 1])
    w, h = (1.3, 0.55) if rng.random() < 0.5 else (0.55, 1.3)
    hatch(float(x), float(z), w, h)

# ── the sun on that relief, and the shade its seams hold ────────────────────────────────────────────────────────────
gz, gx = np.gradient(H, 1 / PX)
sun = np.array([-16, 24]) / np.hypot(16, 24)
face = (-gx * sun[0] * 0.84 - gz * sun[1] * 0.84 + 0.545) / np.sqrt(gx * gx + gz * gz + 1) / 0.545
light = 0.3 + 0.7 * np.clip(face, 0, 2.1)

# ── what it is made of ──────────────────────────────────────────────────────────────────────────────────────────────
big, mid = fbm(1, 16, 4, 3.0), fbm(2, 5, 1.0, 2.8)
base = 0.080 * tone * (1 + 0.05 * big + 0.035 * mid)
rgb = np.stack([base * 0.65, base * 0.86, base * 1.16], -1)
# Worn lips, only where feet pass.
k = np.clip(wear * smooth(0.2, 1.6, mid + 0.6 * big), 0, 1)[..., None] * (0.14 + 0.35 * kerbed[..., None])
rgb = rgb * (1 - k) + np.array([0.20, 0.25, 0.32]) * k
rgb *= (1 - 0.72 * dark - 0.5 * np.clip(grate, 0, 1))[..., None] * light[..., None]

out = rgb.reshape(OUT, SS, OUT, SS, 3).mean((1, 3))
srgb = np.where(out <= 0.0031308, out * 12.92, 1.055 * np.clip(out, 1e-9, None) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(WORK / 'floor.png')
print('floor mean', out.mean((0, 1)).round(4), 'middle', out[600:1400, 600:1400].mean((0, 1)).round(4))
