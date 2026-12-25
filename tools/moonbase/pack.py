"""
The moon's shipped files (owner 2026-12-25), from what land.py, colony.py, rocks.py and floor.py made in the work dir:

  python3 -I tools/moonbase/pack.py <work dir>

public/assets/v2base/land/land.webp (the lit land) and land.bin (its rocks, its heights: moonLand.ts `parseLand`),
colony.webp, rocks.webp (their paint; in alpha what shines), floor.webp; src/v2base/moonRoads.generated.ts.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

WORK, ROOT = Path(sys.argv[1]), Path(__file__).resolve().parents[2]
OUT = ROOT / 'apps/web/public/assets/v2base/land'
SRC = (ROOT / 'apps/web/src/v2base/moonLand.ts').read_text()
NODES = re.findall(r"node: '(\w+)'", SRC)
HALF, NEAR = 128, 56
near, far = (int(v) for v in re.search(r'STEPS = \{ near: (\d+), far: (\d+) \}', SRC).groups())
side = np.concatenate([NEAR * np.arange(near + 1) / near, NEAR + (HALF - NEAR) * np.arange(1, far + 1) / far])
lines = np.concatenate([-side[:0:-1], side])

H = np.load(WORK / 'land-height.npy')
n = H.shape[0]
at = np.clip((lines + HALF) / (2 * HALF) * n - 0.5, 0, n - 1)
lo = np.minimum(at.astype(int), n - 2)
f = (at - lo).astype(np.float32)
rows = H[lo] * (1 - f)[:, None] + H[lo + 1] * f[:, None]
grid = rows[:, lo] * (1 - f) + rows[:, lo + 1] * f
placed = json.loads((WORK / 'land-rocks.json').read_text())
rocks = placed['rocks']


def ground(x, z):  # the height the mesh itself has there, so a rock stands on what is drawn
    j, i = (min(len(lines) - 2, int(np.searchsorted(lines, v, 'right')) - 1) for v in (x, z))
    u, v = (x - lines[j]) / (lines[j + 1] - lines[j]), (z - lines[i]) / (lines[i + 1] - lines[i])
    return (grid[i, j] * (1 - u) + grid[i, j + 1] * u) * (1 - v) + (grid[i + 1, j] * (1 - u) + grid[i + 1, j + 1] * u) * v


rows = np.array([[NODES.index(q['node']), q['x'], ground(q['x'], q['z']) - q['sink'], q['z'], q['yaw'], q['scale'], q['lit']] for q in rocks], '<f4')
(OUT / 'land.bin').write_bytes(np.uint32(len(rocks)).tobytes() + rows.tobytes() + np.round(grid * 1000).astype('<i2').tobytes())
Image.open(WORK / 'land-light.png').save(OUT / 'land.webp', quality=92, method=6)
for name in ('colony', 'rocks'):
    Image.fromarray(np.load(WORK / f'{name}-paint.npy')).save(OUT / f'{name}.webp', quality=80, method=6, exact=True)
Image.open(WORK / 'floor.png').save(OUT / 'floor.webp', quality=95, method=6)

roads = placed['roads']
row = lambda p: ', '.join(f'[{x}, {z}]' for x, z in p)
body = '\n'.join('  [' + ',\n   '.join(row(p[i:i + 8]) for i in range(0, len(p), 8)) + '],' for p in (roads[k] for k in ('ring', 'crystal', 'mine', 'solar', 'wreck')))
(ROOT / 'apps/web/src/v2base/moonRoads.generated.ts').write_text(f"""// Written by tools/moonbase/pack.py from the land's own roads: do not edit by hand.
import type {{ Road }} from './moonLand.js';

/** The roads, each closed (it ends where it begins): round the deck, then round the crystals, the mine, the solar field, the wreck. */
export const LAND_ROADS: readonly Road[] = [
{body}
];
""")
for f in sorted(OUT.iterdir()):
    print(f.name, round(f.stat().st_size / 1024), 'KB')
