"""The battle ground's soft relief (owner 2026-12-31: "eski hali ile şu anki halinin ortası"): a tile of low swells and worn
craters under a faint roughness, no stones. Red and green hold the slope, blue the height; MoonLand.tsx lights it over a battle.

    python3 -I tools/moonbase/relief.py    -> apps/web/public/assets/v2base/land/relief.webp
Then put its new stamp in apps/web/src/v2base/landFiles.ts.
"""
from pathlib import Path

import numpy as np
from PIL import Image

N = 768
OUT = Path(__file__).resolve().parents[2] / 'apps/web/public/assets/v2base/land/relief.webp'
rng = np.random.default_rng(11)
fx = np.fft.fftfreq(N)[:, None] * N
fy = np.fft.fftfreq(N)[None, :] * N
f = np.hypot(fx, fy)
f[0, 0] = 1


def band(lo, hi, fall):
    """Noise that repeats at the tile's edges, its waves between `lo` and `hi` across the tile."""
    spectrum = np.fft.fft2(rng.standard_normal((N, N)))
    h = np.fft.ifft2(spectrum * f ** -fall / (1 + (lo / f) ** 4) / (1 + (f / hi) ** 6)).real
    return h / h.std()


height = 0.8 * band(2, 9, 1.6) + 0.30 * band(8, 40, 1.3) + 0.17 * band(36, 150, 1.0)
yy, xx = np.mgrid[0:N, 0:N]
for r, deep, many in ((44, 1.2, 4), (17, 0.9, 18), (7, 0.5, 60)):
    for _ in range(many):
        cx, cy, size = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0.7, 1.3) * r
        q = np.hypot((xx - cx + N / 2) % N - N / 2, (yy - cy + N / 2) % N - N / 2) / size
        # A worn bowl and its low lip.
        height += deep * (0.5 * np.exp(-((q - 1.0) / 0.26) ** 2) - np.where(q < 1, 1 - q ** 2, 0))
sx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
sy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
steep = 0.24 / np.percentile(np.hypot(sx, sy), 98)
rgb = np.dstack([sx * steep + 0.5, sy * steep + 0.5, 0.5 + height / 9])
Image.fromarray((np.clip(rgb, 0, 1) * 255).round().astype('uint8')).save(OUT, quality=78, method=6)
print(OUT.name, OUT.stat().st_size // 1024, 'KB')
