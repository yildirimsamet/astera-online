"""
THE LAND ROUND THE BASE (owner 2026-12-25, second round: "biraz fazla gerçekçi, biraz karanlık... savaş alanları da görünsün,
bir bütünün parçası gibi, doğal filo iniş alanı... üs ekranı ve savaş ekranı aynı olsun... zemin gri kalmasın"). One land for
the base and its battles, in the buildings' painted style: four level grounds where fleets land and fight, a sunken road
round the deck that bridges cross, and in the four corners between the grounds a site each (crystals, mine, solar field,
wreck) among stepped blue bluffs. Made once, offline, sun and all: a phone draws one picture on one mesh.

  python3 -I tools/moonbase/land.py <work dir> [px a tile]

World units are tiles, x east, z south, the base's centre at the origin. Reads <work>/rocks.npz, rocks.json, props.npz;
writes <work>/land-light.png (laid with more pixels near the base: `warp`), land-height.npy, land-rocks.json, land-preview.png.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

WORK = Path(sys.argv[1])
PX = int(sys.argv[2]) if len(sys.argv) > 2 else 12
HALF = 128
N = HALF * 2 * PX
LOW, FIELD, BASIN = -1.7, -0.05, -1.5  # the sunken road, the landing grounds, the corners between them
DECK = 19.5
WALL = 25.0  # the sunken road's outer wall
ARM = (24.0, WALL, 89.0)  # a landing ground: half its width, where it begins, where it ends
SITE = 34.0
SITES = {'crystal': (-SITE, -SITE), 'mine': (-SITE, SITE), 'solar': (SITE, -SITE), 'wreck': (SITE, SITE)}
rng = np.random.default_rng(71)

axis = (np.arange(N, dtype=np.float32) + 0.5) / PX - HALF
X, Z = np.meshgrid(axis, axis)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fbm(seed: int, longest: float, shortest: float, beta: float) -> np.ndarray:
    """Random relief between two wavelengths (tiles), its power falling as f^−beta; mean 0, deviation 1."""
    r = np.random.default_rng(seed)
    f = np.hypot(np.fft.fftfreq(N, 1 / PX)[:, None], np.fft.rfftfreq(N, 1 / PX)[None, :]).astype(np.float32)
    amp = np.where((f >= 1 / longest) & (f <= 1 / shortest), np.maximum(f, 1e-6) ** (-beta / 2), 0).astype(np.float32)
    out = np.fft.irfft2(amp * np.exp(2j * np.pi * r.random(f.shape, np.float32)), s=(N, N)).astype(np.float32)
    return (out - out.mean()) / out.std()


warpA, warpB = fbm(1, 60, 10, 3.0), fbm(2, 9, 2, 3.0)


def cells(seed: int, size: float, wobble: float, own_ones=(0,)):
    """Cut stone: for each place its cell's own random numbers (`own_ones` of the 4) and how far it lies from the cell's edge."""
    r = np.random.default_rng(seed)
    n = int(2 * HALF / size) + 4
    at, own = r.random((n, n, 2), np.float32), r.random((n, n, 4), np.float32)
    u, v = (X + HALF + wobble * warpB) / size + 1, (Z + HALF + wobble * warpA) / size + 1
    i, j = v.astype(np.int32), u.astype(np.int32)
    best, second = np.full_like(X, 9), np.full_like(X, 9)
    bi, bj = i.copy(), j.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            a, b = np.clip(i + di, 0, n - 1), np.clip(j + dj, 0, n - 1)
            d = np.hypot(b + at[a, b, 0] - u, a + at[a, b, 1] - v)
            nearer = d < best
            second = np.where(nearer, best, np.minimum(second, d))
            best = np.where(nearer, d, best)
            bi, bj = np.where(nearer, a, bi), np.where(nearer, b, bj)
    return [own[..., k][bi, bj] for k in own_ones], (second - best) * size / 2


# ── where everything lies ───────────────────────────────────────────────────────────────────────────────────────────
ax, az = np.abs(X), np.abs(Z)
P = (ax ** 3 + az ** 3) ** (1 / 3)
edge = np.maximum(ax, az)


def off(a, b):
    return np.hypot(np.maximum(a - ARM[0], 0), np.maximum(np.maximum(ARM[1] - b, b - ARM[2]), 0))


arm = np.minimum(off(ax, az), off(az, ax))  # how far from the nearest landing ground
from_site = np.min([np.hypot(X - x, Z - z) for x, z in SITES.values()], axis=0)
nearest = np.argmin([np.hypot(X - x, Z - z) for x, z in SITES.values()], axis=0)

# ── its shape: flat grounds, a basin in each corner, bluffs that step up behind it ──────────────────────────────────
(facet0, facet1, facet2), facet_edge = cells(3, 3.4, 0.35, (0, 1, 2))
T = np.minimum(arm - 5.2, from_site - 10.4) + smooth(0.5, 6, arm) * (1.3 * np.clip(warpA, -2, 2) + 2.6 * (facet0 - 0.5))
STEPS = ((0.0, 1.3, 2.3), (7.5, 9.0, 3.0), (16.5, 18.5, 3.6), (30, 33, 4.2))
bluffs = sum(h * smooth(a, b, T) for a, b, h in STEPS)
riser = sum(smooth(a - 0.6, a + 0.2, T) * smooth(b + 0.6, b - 0.2, T) for a, b, _ in STEPS)
H = FIELD + (BASIN - FIELD) * smooth(1.0, 2.5, arm + 0.25 * warpB)
H += bluffs + smooth(0, 3, T) * (0.55 * riser * (facet1 - 0.5) + 0.02 * warpB) + 0.02 * warpB * smooth(2, 5, arm)
# A few old craters soften the corners' floors and the plateaus.
for _ in range(90):
    x, z = rng.uniform(-112, 112, 2)
    r = 0.8 + 3.4 * rng.random() ** 3
    i, j = int((z + HALF) * PX), int((x + HALF) * PX)
    if arm[i, j] < 3 + 1.6 * r or from_site[i, j] < 10 + r or riser[i, j] > 0.1:
        continue
    d = np.hypot(X - x, Z - z) / (r * (1 + 0.06 * np.sin(3 * np.arctan2(Z - z, X - x) + x)))
    H += np.where(d < 1, (d * d - 1) * 0.24 * r + 0.07 * r, 0.07 * r * np.maximum(d, 1) ** -4) * smooth(3, 2, d)

# The mine's open pit: two benches down.
mx, mz = SITES['mine']
dp = np.hypot(X - mx, Z - mz) + 0.25 * warpB
H -= 0.85 * smooth(5.0, 4.4, dp) + 0.8 * smooth(3.3, 2.8, dp)
# The crystals' hollow.
cx, cz = SITES['crystal']
dc = np.hypot(X - cx, Z - cz) + 0.3 * warpB
H += 0.35 * np.exp(-((dc - 5.6) / 0.7) ** 2) - 0.45 * smooth(5.4, 3.0, dc)

# ── the roads: one round the deck, sunk between it and the landing grounds; one round each site ─────────────────────
def even(points, step=0.35):
    """A closed way at one even step, ending where it begins: a truck's turn is as smooth as its steps are even."""
    p = np.array([*points, points[0]], float)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    at = np.linspace(0, run[-1], int(run[-1] / step) + 1)
    return np.stack([np.interp(at, run, p[:, k]) for k in (0, 1)], 1)


def ring(half, r):
    out = []
    for q in range(4):
        sx, sz = [(1, 1), (-1, 1), (-1, -1), (1, -1)][q]
        out += [(sx * (half - r) + r * np.cos(t), sz * (half - r) + r * np.sin(t)) for t in np.linspace(q * np.pi / 2, (q + 1) * np.pi / 2, 24)]
    return out


def round_site(x, z, r, k):
    a = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    q = r * (1 + 0.035 * np.sin(2 * a + k) + 0.02 * np.sin(3 * a + 2 * k))
    return np.stack([x + q * np.cos(a), z + q * np.sin(a)], 1)


paths = {'ring': even(ring(22.25, 3.6)), **{k: even(round_site(x, z, 7.4, i)) for i, (k, (x, z)) in enumerate(SITES.items())}}


def lay(path):
    d = np.full_like(H, 9.0)
    for x, z in path:
        i0, i1 = np.searchsorted(axis, [z - 6, z + 6])
        j0, j1 = np.searchsorted(axis, [x - 6, x + 6])
        d[i0:i1, j0:j1] = np.minimum(d[i0:i1, j0:j1], np.hypot(X[i0:i1, j0:j1] - x, Z[i0:i1, j0:j1] - z))
    return d


ringway = lay(paths['ring'])
tracks = np.min([lay(p) for k, p in paths.items() if k != 'ring'], axis=0)
road = np.minimum(ringway, tracks)


def at(field, x, z):
    return float(field[min(N - 1, max(0, int((z + HALF) * PX))), min(N - 1, max(0, int((x + HALF) * PX)))])


k = smooth(2.1, 1.3, tracks)
H = H * (1 - k) + (BASIN - 0.04) * k + 0.06 * np.exp(-((tracks - 1.55) / 0.2) ** 2)

# ── what the game needs of it: the road's ground level, and nothing in front of the deck or a landing ground ────────
clear = np.minimum(np.hypot(np.maximum(ax - DECK, 0), np.maximum(az - DECK, 0)), arm)
under = np.maximum(LOW + 0.5, -0.3 + clear * 0.62)
melt = 0.8
low = -melt * np.logaddexp(-H / melt, -under / melt) + melt * np.log(2) * np.exp(-np.abs(H - under) / melt)
H = np.where(arm > 2.5, low, H)
H = np.where(edge < ARM[1], LOW, H)  # the sunken road: colony.py's walls stand on both its sides
fade = smooth(124, 98, (ax ** 4 + az ** 4) ** 0.25 * 0.94 + 2 * warpA)
H = BASIN + (H - BASIN) * fade

# ── rocks ───────────────────────────────────────────────────────────────────────────────────────────────────────────
kit = json.loads((WORK / 'rocks.json').read_text())
clouds = np.load(WORK / 'rocks.npz')
gz, gx = np.gradient(H, 1 / PX)
rocks = []


def put(node, x, z, scale, yaw=None, sink=0.12, check=True):
    y, top = at(H, x, z), kit[node]['top']
    if check and (y + top * scale * (1 - sink)) / 1.43 > at(clear, x, z) - scale * 0.55 - 0.1:
        return False  # it would stand in front of the deck or a landing ground
    rocks.append({'node': node, 'x': round(float(x), 2), 'y': round(y - sink * scale * top, 2), 'z': round(float(z), 2),
                  'yaw': round(float(rng.random() * 6.283 if yaw is None else yaw), 3), 'scale': round(float(scale), 2), 'sink': round(sink * scale * top, 3)})
    return True


def free(x, z, r, gap=0.8):
    if not WALL + r < edge[int((z + HALF) * PX), int((x + HALF) * PX)] < 110 or at(arm, x, z) < 0.9 + r * 0.8 or at(road, x, z) < 1.5 + r:
        return False
    if at(from_site, x, z) < 6.4 + r:
        return False
    return all(np.hypot(x - q['x'], z - q['z']) > (r + q['scale']) * gap for q in rocks)


# The landing grounds' borders: long stones half sunk, some missing, a beacon every eight tiles.
def border(across, along, turn):
    """A place on the ground south of the base, taken round to side `turn`."""
    x, z = across, along
    for _ in range(turn):
        x, z = z, -x
    return x, z


for turn in range(4):
    lines = [[(s * 24.62, d) for d in np.arange(26.4, 89.5, 2.12)] for s in (-1, 1)] + [[(a, 89.75) for a in np.arange(-23.4, 24, 2.12)]]
    for n, line in enumerate(lines):
        for i, (a, d) in enumerate(line):
            along = 0 if n == 2 else np.pi / 2
            x, z = border(a, d, turn)
            yaw = along + turn * np.pi / 2
            if i % 4 == 1:
                put('beacon', x, z, 0.30, yaw, 0.02, False)
            elif rng.random() > 0.10:
                put(f'kerb_{int(rng.random() < 0.4)}', x + rng.normal(0, 0.05), z + rng.normal(0, 0.05), rng.uniform(0.92, 1.02), yaw + rng.normal(0, 0.025) + np.pi * (rng.random() < 0.5), rng.uniform(0.05, 0.4), False)
edging = len(rocks)

# Bluffs along each step, the nearest first: crisp cut stone where the mesh itself is soft.
spots = np.argwhere((riser[::4, ::4] > 0.75) & (edge[::4, ::4] < 104)) * 4
rng.shuffle(spots)
for i, j in spots[np.argsort(edge[spots[:, 0], spots[:, 1]] + 14 * rng.random(len(spots)))]:
    if sum(q['node'][:5] in ('bluff', 'sand_') for q in rocks) >= 120:
        break
    x, z = axis[j], axis[i]
    s = (1.9 + 1.5 * rng.random()) * (1 + 0.35 * (T[i, j] > 6) + 0.4 * (T[i, j] > 15))
    if not free(x, z, s, 0.66):
        continue
    sandy = nearest[i, j] == 1 and from_site[i, j] < 24
    put('sand_0' if sandy else f'bluff_{rng.integers(3)}', x, z, s, None, 0.16)
# Loose ore and sandstone, dug out and left at the pit's edge.
mx, mz = SITES['mine']
for n, node in enumerate(('ore_0', 'sand_1') * 5):
    for tries in range(200):
        t, d, r = rng.uniform(0, 2 * np.pi), rng.uniform(9.8, 17), rng.uniform(0.5, 0.95)
        x, z = mx + d * np.cos(t), mz + d * np.sin(t)
        if free(x, z, r) and put(node, x, z, r):
            break
# A few tall marks at the corners' far ends, then boulders and stones at the bluffs' feet.
for (want, lo, hi, far) in ((10, 1.6, 2.6, 84), (90, 0.55, 1.35, 92), (150, 0.18, 0.5, 66)):
    placed = 0
    for tries in range(want * 40):
        if placed >= want:
            break
        x, z = rng.uniform(-far, far, 2)
        t = at(T, x, z)
        if hi > 2 and not 9.5 < t < 16 or hi < 2 and rng.random() > 0.06 + 0.9 * np.exp(-((t + 1.2) / 1.5) ** 2) + 0.5 * np.exp(-((t - 6.3) / 1.2) ** 2):
            continue
        s = lo + (hi - lo) * rng.random() ** 2
        if not free(x, z, s):
            continue
        site = int(nearest[int((z + HALF) * PX), int((x + HALF) * PX)])
        sandy = site == 1 and at(from_site, x, z) < 22
        node = 'spire_0' if hi > 2 else ('sand_1' if s > 0.5 else 'sand_2') if sandy else f'boulder_{rng.integers(3)}' if hi > 0.6 else f'stone_{rng.integers(2)}'
        if sandy and s > 0.6 and rng.random() < 0.35:
            node = 'ore_0'
        placed += put(node, x, z, s)

# ── the light: the scene's own sun and a bright blue sky, so no shadow is black ─────────────────────────────────────
cast = H.copy()
for q in rocks:
    p = clouds[q['node']] * q['scale']
    c, s = np.cos(q['yaw']), np.sin(q['yaw'])
    px, pz = p[:, 0] * c + p[:, 2] * s + q['x'], -p[:, 0] * s + p[:, 2] * c + q['z']
    i, j = ((pz + HALF) * PX).astype(int), ((px + HALF) * PX).astype(int)
    reach = int(np.ceil(q['scale'] * PX / 34)) if q['scale'] > 0.6 else 0  # a big rock's points lie further apart than the pixels
    for di in range(-reach, reach + 1):
        for dj in range(-reach, reach + 1):
            u, v = i + di, j + dj
            ok = (u >= 0) & (v >= 0) & (u < N) & (v < N)
            np.maximum.at(cast, (u[ok], v[ok]), p[ok, 1] + q['y'])
if (WORK / 'props.npz').exists():  # what the colony built out there, as points (colony.py)
    p = np.load(WORK / 'props.npz')['points']
    i, j = ((p[:, 2] + HALF) * PX).astype(int), ((p[:, 0] + HALF) * PX).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < N) & (j < N)
    np.maximum.at(cast, (i[ok], j[ok]), p[ok, 1])
cast[(ax < DECK) & (az < DECK)] = 0  # the deck stands in the sun too
cast[arm == 0] = np.maximum(cast[arm == 0], FIELD)

SUN = np.array([-16.0, 24.0]) / np.hypot(16, 24)  # towards the sun (x, z): the scene's own (BaseScene `Sun`)
RISE = np.degrees(np.arctan2(34, np.hypot(16, 24)))
TAN = np.tan(np.radians(RISE))


def shifted(a, di, dj):
    """`a` read di, dj pixels away (fractions allowed), its edge held."""
    i0, j0 = int(np.floor(di)), int(np.floor(dj))
    fi, fj = np.float32(di - i0), np.float32(dj - j0)
    pad = max(abs(i0), abs(j0)) + 2
    b = np.pad(a, pad, mode='edge')
    o = lambda u, v: b[pad + u:pad + u + a.shape[0], pad + v:pad + v + a.shape[1]]
    return (o(i0, j0) * (1 - fi) * (1 - fj) + o(i0 + 1, j0) * fi * (1 - fj) + o(i0, j0 + 1) * (1 - fi) * fj + o(i0 + 1, j0 + 1) * fi * fj)


def sunlit(turn, tan):
    """Where a point of the sun is seen from: the land sheared so its rays run down the columns, then one sweep away from it."""
    a = np.arctan2(SUN[1], SUN[0]) + turn
    slope, step = np.cos(a) / np.sin(a), 1 / (PX * np.sin(a))  # the sun lies towards +z: columns run to it
    i = np.arange(N, dtype=np.float32)[:, None]
    c0 = -max(0.0, slope * N)
    wide = int(N * (1 + abs(slope))) + 2

    def gather(f, at):
        at = np.clip(at, 0, f.shape[1] - 1.001)
        k = at.astype(np.int32)
        u = (at - k).astype(np.float32)
        return np.take_along_axis(f, k, 1) * (1 - u) + np.take_along_axis(f, k + 1, 1) * u

    to = np.arange(wide, dtype=np.float32)[None, :] + c0 + slope * i
    fall = i * step * tan
    top = np.maximum.accumulate((gather(cast, to) - fall)[::-1], axis=0)[::-1]
    top[:-1] = top[1:]  # what stands nearer the sun, not the place itself
    lit = np.clip(0.5 + (gather(H, to) + 0.05 - (top + fall)) / 0.08, 0, 1)
    lit[-1] = 1
    return gather(lit, np.arange(N, dtype=np.float32)[None, :] - c0 - slope * i)


sun = np.zeros_like(H)
for turn in (-0.02, 0.02):
    for lift in (-1.2, 0, 1.2):
        sun += sunlit(turn, np.tan(np.radians(RISE + lift))) / 6
HZ = 3  # the sky's fill is soft: a third of the pixels do
small = H[:N // HZ * HZ, :N // HZ * HZ].reshape(N // HZ, HZ, N // HZ, HZ).mean((1, 3))
tall = cast[:N // HZ * HZ, :N // HZ * HZ].reshape(N // HZ, HZ, N // HZ, HZ).mean((1, 3))
sky = np.zeros_like(small)
for a in np.linspace(0, 2 * np.pi, 16, endpoint=False):
    top = np.zeros_like(small)
    for d in (0.35, 0.7, 1.2, 2, 3.2, 5, 8):
        top = np.maximum(top, (shifted(tall, np.sin(a) * d * PX / HZ, np.cos(a) * d * PX / HZ) - small) / d)
    sky += 1 - top / np.sqrt(1 + top * top)
sky = np.clip(np.asarray(Image.fromarray(sky / 16).resize((N, N), Image.BILINEAR)), 0, 1)
gz, gx = np.gradient(H, 1 / PX)
n = np.sqrt(gx * gx + gz * gz + 1)
cosE, sinE = np.cos(np.arctan(TAN)), np.sin(np.arctan(TAN))
face = np.clip((-gx * SUN[0] * cosE - gz * SUN[1] * cosE + sinE) / n, 0, None) / sinE  # 1 on level ground

# ── its paint: flat colours laid with a broad brush, nothing finer than a stroke ────────────────────────────────────
NAVY, SLATE, PALE = np.array([0.0455, 0.0595, 0.0805]), np.array([0.098, 0.124, 0.160]), np.array([0.170, 0.206, 0.256])
SANDY, ICE, ASPHALT = np.array([0.215, 0.118, 0.066]), np.array([0.070, 0.165, 0.205]), np.array([0.071, 0.083, 0.101])
soft = (cells(5, 5.5, 1.1)[0][0] - 0.5) * 0.6 + (cells(6, 2.2, 0.7)[0][0] - 0.5) * 0.4
for s in (max(1, PX // 4),):  # a brush's edge is soft
    for axis_ in (0, 1):
        c = np.cumsum(np.pad(soft, [(s + 1, s) if a == axis_ else (0, 0) for a in (0, 1)], mode='edge'), axis=axis_, dtype=np.float64)
        soft = ((c.take(range(2 * s + 1, N + 2 * s + 1), axis_) - c.take(range(0, N), axis_)) / (2 * s + 1)).astype(np.float32)
colour = [c * (1 + 0.26 * soft + 0.06 * warpA) for c in SLATE.astype(np.float32)]


def lay_on(k, want, shade=1):
    """Lays `want` (times `shade`, place by place) over the ground where `k` is, one channel at a time: the pictures are large."""
    k = np.asarray(k, np.float32)
    for c, w in zip(colour, np.asarray(want, np.float32)):
        c += (w * shade - c) * k


# The steps' tops are paler, cut faces darker with a pale lip.
lay_on(0.45 * smooth(1.5, 3, T), PALE, 1 + 0.2 * soft)
slope = np.hypot(gx, gz)
lay_on(0.55 * smooth(0.55, 1.1, slope), SLATE * 0.72)
lay_on(0.45 * smooth(0.10, 0.03, facet_edge) * riser * smooth(0.9, 0.4, slope), SLATE * 0.62)
# The mine's copper earth, the crystals' cold ground, the wreck's scorched furrow.
copper = smooth(15.5, 11.5, np.hypot(X - mx, Z - mz) + 1.6 * warpB + 2.2 * (facet2 - 0.5)) * smooth(1.2, 3.2, arm)
lay_on(0.92 * copper, SANDY, 1 + 0.32 * soft + 0.22 * smooth(0, 2, T))
lay_on(0.5 * copper * smooth(5.0, 4.5, dp), SANDY * 0.55)
lay_on(0.72 * smooth(7.5, 2.5, dc) * smooth(1.2, 3.2, arm), ICE)
wx, wz = SITES['wreck']
u, v = ((X - wx) + (Z - wz)) / np.sqrt(2), ((Z - wz) - (X - wx)) / np.sqrt(2)
lay_on(0.6 * smooth(2.4, 0.8, np.abs(v) + 0.3 * warpB) * smooth(-7, -3, u) * smooth(9, 5, u), SLATE * 0.42)
# The landing grounds: one calm navy, near the old floor's own; only their rims take the land's dust and a few hairline cracks.
flat = np.where(arm > 0, smooth(1.6, 0.4, arm + 0.3 * np.minimum(warpB, 1)), 1).astype(np.float32)
hull_soot = np.clip(0.5 + 0.5 * fbm(9, 40, 14, 3.0), 0, 1)
lay_on(flat, NAVY, 1 + 0.075 * soft + 0.05 * (hull_soot - 0.5))
border_in = np.maximum(ARM[0] - np.minimum(ax, az), 0)
lay_on(0.35 * flat * smooth(2.2, 0.0, border_in + 0.8 * warpB) * smooth(24, 26, edge), SLATE * 0.9)
(crack,), crack_edge = cells(8, 4.6, 1.6, (3,))
lay_on(0.45 * flat * smooth(0.055, 0.02, crack_edge) * smooth(3.4, 1.6, border_in + 0.6 * warpB) * (crack > 0.35), NAVY * 0.6)
# Where fleets come down, time after time. From each bridge a trodden way runs out to three places the jets have swept:
# dust blown off in pointed rays, a paler ring where it settled, the middle burnt. All of it within a tenth of the navy.
LANDINGS = ((-9.5, 41, 7.2), (9.5, 56, 8.0), (-7.5, 73, 7.6))
for turn in range(4):
    r_ = np.random.default_rng(400 + turn)
    x0, z0 = border(-ARM[0], ARM[1], turn)
    x1, z1 = border(ARM[0], ARM[2], turn)
    i0, i1 = np.searchsorted(axis, sorted((z0, z1)))
    j0, j1 = np.searchsorted(axis, sorted((x0, x1)))
    here = np.s_[i0:i1, j0:j1]
    a, d = X[here], Z[here]
    for _ in range(turn):
        a, d = -d, a
    rough = 0.22 * warpB[here] + 0.5 * soft[here]
    pale, burnt = np.zeros_like(a), np.zeros_like(a)
    way = np.full_like(a, 9.0)
    stops = [(0.0, ARM[1]), (0.0, 30.0), *((u * 0.55, v - 3.5) for u, v, _ in LANDINGS)]
    t = np.linspace(0, len(stops) - 1, 130)
    line = np.stack([np.interp(t, range(len(stops)), [p[k] for p in stops]) for k in (0, 1)], 1)
    for _ in range(160):  # a way trodden, not drawn: its corners worn round
        line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
    for u, v in line:
        way = np.minimum(way, np.hypot(a - u, d - v))
    pale = np.maximum(pale, 0.55 * smooth(1.55, 1.25, way + 0.35 * rough))
    burnt = np.maximum(burnt, 0.45 * smooth(0.2, 0.1, np.abs(way - 0.62) + 0.1 * rough))
    for u, v, r in LANDINGS:
        u, v = u + r_.uniform(-1.5, 1.5), v + r_.uniform(-1.5, 1.5)
        q, t = np.hypot(a - u, d - v) / r, np.arctan2(d - v, a - u)
        n = int(r_.integers(30, 38))
        k = (t / (2 * np.pi) + 0.5) * n
        ray = np.clip(k.astype(int), 0, n - 1)
        long, side = 0.86 + 0.75 * r_.random(n)[ray] ** 2.2, np.abs(k - ray - 0.5) * 2  # 0 along a ray's middle, 1 at its side
        tip = np.clip((long - q) / np.maximum(long - 0.72, 0.1), 0, 1)
        pale = np.maximum(pale, np.where(q > 0.72, smooth(0.0, 0.35, tip * 1.05 - side), smooth(0.40, 0.46, q + 0.12 * rough)) * (0.25 + 0.75 * smooth(1.45, 0.7, q)))
        short = r_.uniform(0.24, 0.44, n)[ray]
        burnt = np.maximum(burnt, smooth(0.0, 0.10, (short - q) / short + 0.30 * (1 - side)) * smooth(0.42, 0.30, q))
    edge_in = flat[here] * smooth(0.4, 2.0, np.minimum(ARM[0] - np.abs(a), ARM[2] - d))
    for c, w, b in zip(colour, SLATE.astype(np.float32), NAVY.astype(np.float32)):
        c[here] += (w - c[here]) * 0.17 * pale * edge_in
        c[here] += (b * 0.62 - c[here]) * 0.42 * burnt * edge_in
# The roads: a dark even way with its dashes round the deck, a packed track round each site.
moat = (edge < 25.0) & (edge > DECK - 0.5)
lay_on(moat * 0.9, ASPHALT, 1 + 0.08 * soft)
lay_on(0.7 * smooth(1.45, 1.2, tracks), ASPHALT * 1.25)
lay_on(0.35 * np.exp(-((tracks - 0.55) / 0.12) ** 2), ASPHALT * 0.85)
along = np.where(ax > az, Z, X)
lay_on(0.5 * smooth(0.10, 0.06, np.abs(edge - 22.25)) * smooth(0.62, 0.55, np.abs((along + 1.5) % 3 - 1.5)) * (np.minimum(ax, az) < 18), PALE)
lay_on(0.45 * np.exp(-((ringway - 1.5) / 0.045) ** 2) * (edge < 25), PALE * 0.8)

SUNLIGHT, SKYLIGHT, BOUNCE = np.array([1.0, 0.95, 0.87]) * 2.0, np.array([0.44, 0.56, 0.76]) * 1.45, np.array([0.5, 0.57, 0.70]) * 0.70
FAR = SLATE * (SUNLIGHT + SKYLIGHT)  # past the picture's edge the plain runs on in one tone
day, open_sky = np.float32(sun * face), np.float32(sky ** 1.4)
lit = []
for c, s, k, b, f in zip(colour, *(v.astype(np.float32) for v in (SUNLIGHT, SKYLIGHT, BOUNCE, FAR))):
    lit.append(c * (day * s + open_sky * k + (1 - np.float32(sky)) * b) * np.float32(fade) + f * np.float32(0.8) * (1 - np.float32(fade)))


def warp(size=2048, near=56.0, dense=12.0):
    """Where each of the picture's pixels lies: `dense` a tile out to `near`, the rest thinner (moonLand.ts reads the same)."""
    h = size / 2
    q = np.arange(size) + 0.5 - h
    inner = near * dense
    a = np.abs(q)
    return np.sign(q) * np.where(a <= inner, a / dense, near + (a - inner) * (HALF - near) / (h - inner))


at_px = (warp() + HALF) * PX - 0.5
lo = np.clip(np.floor(at_px).astype(int), 0, N - 2)
f = np.clip(at_px - lo, 0, 1).astype(np.float32)
rows = [c[lo] * (1 - f)[:, None] + c[lo + 1] * f[:, None] for c in lit]
out = np.stack([r[:, lo] * (1 - f) + r[:, lo + 1] * f for r in rows], -1)
srgb = lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.clip(v, 1e-9, None) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb(out), 0, 1) * 255 + 0.5).astype(np.uint8)).save(WORK / 'land-light.png')
s = max(1, PX // 4)
Image.fromarray((np.clip(srgb(np.stack([c[::s, ::s] for c in lit], -1)), 0, 1) * 255).astype(np.uint8)).save(WORK / 'land-preview.png')
np.save(WORK / 'land-height.npy', H[::2, ::2])
for q in rocks:
    i, j = int((q['z'] + HALF) * PX), int((q['x'] + HALF) * PX)
    r = max(2, int(q['scale'] * PX))
    i, j = i + int(SUN[1] * r * 1.2), j + int(SUN[0] * r * 1.2)  # lit as the ground on the sun's side of it is
    q['lit'] = round(float(sun[max(0, i - 3):i + 4, max(0, j - 3):j + 4].mean()), 2)
(WORK / 'land-rocks.json').write_text(json.dumps({'rocks': rocks, 'roads': {k: [[round(float(x), 2), round(float(z), 2)] for x, z in [*p[:-1:2], p[-1]]] for k, p in paths.items()}, 'sites': SITES}))
means = {k: (srgb(np.array([c[m].mean() for c in lit])) * 255).round() for k, m in {'ground': arm == 0, 'corner': (arm > 6) & (edge < 90), 'moat': moat}.items()}
print('land rocks', len(rocks), 'edging', edging, 'height', round(float(H.min()), 2), round(float(H.max()), 2), 'clipped', round(float((srgb(out) > 1).mean()), 4), means)
