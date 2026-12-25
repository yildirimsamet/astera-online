"""
WHAT IS BUILT ROUND THE BASE (owner 2026-12-25, second round: "çevre ile modeller iki farklı oyunun assetleri gibi"): made
in the buildings' own language, chunky and bevelled, white armour, graphite bands, one accent, edges worn pale (style.py).

  blender -b --python tools/moonbase/colony.py -- <work dir> [atlas px] [--look]

Out: colony.glb, its uv on one atlas, colony-paint.npy (paint, and in alpha what shines: the game lights it), and
props.npz, points on all that stands still, for land.py's shadows. Nodes:
  side     one side of the sunken road: the deck's wall, the bridge, the landing ground's wall (the game turns it 4 times)
  colony   what stands still at the four sites
  truck, scout             they drive: +z is ahead, the wheels' foot at y 0
  panel, dish, drill       they turn about their own origin
  shard_0, shard_1         a crystal, one tile high at scale 1
  hull     the dead ship's fallen plate, which rocks when it is touched
"""
import json
import math
import re
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
ARGS = sys.argv[sys.argv.index('--') + 1:]
WORK = Path(ARGS[0])
ATLAS = int(ARGS[1]) if len(ARGS) > 1 and ARGS[1].isdigit() else 2048
DECK, WALL, LOW, FIELD = 19.5, 24.95, -1.7, -0.05
H = np.load(WORK / 'land-height.npy')
PLACE = json.loads((WORK / 'land-rocks.json').read_text())
SITES = {k: tuple(v) for k, v in PLACE['sites'].items()}
# Where the game itself sets the moving parts: moonLand.ts holds them, so what is built here fits under them.
SRC = (ROOT / 'apps/web/src/v2base/moonLand.ts').read_text()


def spots(name):
    body = re.search(rf'export const {name}[^=]*= \[(.*?)\n\]', SRC, re.S).group(1)
    return [{k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', row)} for row in re.findall(r'\{(.*?)\}', body)]


def ground(x, z):
    n = H.shape[0]
    return float(H[min(n - 1, max(0, int((z + 128) / 256 * n))), min(n - 1, max(0, int((x + 128) / 256 * n)))])


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = np.random.default_rng(9)
P = style.painted
P('armour', (0.58, 0.61, 0.64), (0.95, 0.96, 0.97), 0.8, patch=0.07, scale=2.2, bevel=0.035, ao_reach=0.35)
P('steel', (0.115, 0.138, 0.168), (0.36, 0.41, 0.47), 0.75, patch=0.12, scale=1.5, bevel=0.035, ao_reach=0.4)
P('graphite', (0.040, 0.049, 0.062), (0.17, 0.20, 0.24), 0.75, patch=0.12, scale=2, bevel=0.03, ao_reach=0.3)
P('orange', (0.74, 0.215, 0.022), (1.0, 0.55, 0.22), 0.8, patch=0.10, scale=2.5, bevel=0.035, ao_reach=0.3)
P('teal', (0.030, 0.33, 0.37), (0.25, 0.75, 0.78), 0.8, patch=0.10, scale=2.5, bevel=0.035, ao_reach=0.3)
P('rust', (0.20, 0.105, 0.06), (0.42, 0.27, 0.17), 0.8, patch=0.25, scale=1.2, bevel=0.05, ao_reach=0.5)
P('bone', (0.33, 0.33, 0.31), (0.66, 0.66, 0.62), 0.8, patch=0.20, scale=0.9, bevel=0.05, ao_reach=0.6)
P('ore', (0.72, 0.20, 0.018), (1.0, 0.52, 0.13), 0.9, patch=0.25, scale=3, bevel=0.04, ao_reach=0.2)
P('slate', style.SLATE, style.PALE, 0.8, patch=0.2, scale=1.6, bevel=0.045, ao_reach=0.45, top=(0.165, 0.198, 0.242))
P('cell', (0.020, 0.075, 0.21), (0.10, 0.28, 0.55), 0.6, patch=0.25, scale=3, bevel=0.02, ao_reach=0.1, ao=0.4)
P('glass', (0.02, 0.10, 0.14), (0.2, 0.6, 0.7), 0.6, patch=0.2, bevel=0.03, ao=0.3)
P('amber', (1.0, 0.45, 0.07), light=(1, 0.45, 0.07), ao=0)
P('cyan', (0.10, 0.80, 1.0), light=(0.1, 0.8, 1), ao=0)
P('white', (1.0, 0.93, 0.80), light=(1, 0.93, 0.8), ao=0)
P('red', (1.0, 0.10, 0.06), light=(1, 0.1, 0.06), ao=0)

# ── shapes: every one a chunky convex piece with two-step bevels ────────────────────────────────────────────────────
BAG = []


def put(bm, material, at=(0, 0, 0), turn=0.0, tilt=0.0, roll=0.0, bevel=0.05, steps=1, matrix=None):
    """A shape at a game place `at` (x, height, z), leaned by `tilt` (about x) and `roll` (about z), then turned."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    if bevel:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.45]
        bmesh.ops.bevel(bm, geom=sharp, offset=bevel, offset_type='OFFSET', segments=steps, profile=0.6, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(style.MATS[material])
    o = bpy.data.objects.new('part', me)
    scene.collection.objects.link(o)
    o.matrix_world = matrix or (Matrix.Translation((at[0], -at[2], at[1])) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'X'))
    BAG.append(o)
    return o


def box(size, material, at, taper=1.0, bevel=0.05, **k):
    """`size` = (along x, height, along z), `at` the middle of its foot; its top `taper` as wide."""
    sx, sy, sz = size
    bm = bmesh.new()
    v = [bm.verts.new((x * sx / 2 * s, y * sz / 2 * s, h)) for h, s in ((0, 1), (sy, taper)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f])
    return put(bm, material, at, bevel=min(bevel, min(size) * 0.3), **k)


def wedge(profile, wide, material, at, bevel=0.05, **k):
    """A side view (points along z, height) drawn out `wide` along x."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((s * wide / 2, -z, y)) for z, y in profile] for s in (-1, 1))
    bm.faces.new(a), bm.faces.new(b[::-1])
    for i in range(len(profile)):
        j = (i + 1) % len(profile)
        bm.faces.new((a[j], a[i], b[i], b[j]))
    return put(bm, material, at, bevel=bevel, **k)


def tube(r, h, material, at, r2=None, n=12, bevel=0.04, **k):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    return put(bm, material, at, bevel=bevel, **k)


def rod(a, b, r, material, n=6):
    p, q = Vector((a[0], -a[2], a[1])), Vector((b[0], -b[2], b[1]))
    d = q - p
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=d.length)
    return put(bm, material, bevel=0, matrix=Matrix.Translation((p + q) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())


def wheel(x, y, z, r, wide):
    side = Matrix.Translation((x, -z, y)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    for radius, w, m in ((r, wide, 'graphite'), (r * 0.52, wide * 1.12, 'steel')):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=radius, radius2=radius, depth=w)
        put(bm, m, bevel=0.03 if m == 'graphite' else 0.015, matrix=side)


def rock(r, h, material, at, turn=0.0, seed=0):
    """A cut block, as rocks.py's."""
    q = np.random.default_rng(seed)
    bm = bmesh.new()
    pts = [bm.verts.new((s * r * math.cos(a) * q.uniform(0.85, 1.1), s * r * math.sin(a) * q.uniform(0.85, 1.1), z * h)) for z, s in ((0, 1), (0.6, 0.86), (1, 0.6)) for a in np.linspace(0, 6.283, 6, endpoint=False) + q.uniform(-0.2, 0.2, 6)]
    got = bmesh.ops.convex_hull(bm, input=pts)
    bmesh.ops.delete(bm, geom=list({v for v in got['geom_interior'] + got['geom_unused'] if isinstance(v, bmesh.types.BMVert)}), context='VERTS')
    return put(bm, material, at, turn, bevel=0.06 * r + 0.01)


NODES = {}


def node(name):
    """All that was put since the last one, made one mesh."""
    global BAG
    bpy.context.view_layer.update()
    for o in scene.collection.all_objects:
        o.select_set(o in BAG)
    bpy.context.view_layer.objects.active = BAG[0]
    if len(BAG) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name = o.data.name = name
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    NODES[name] = o
    BAG = []
    print(name, len(o.data.polygons))


# ── one side of the sunken road, on the base's south ────────────────────────────────────────────────────────────────
wedge([(0, -0.05), (0.18, -0.12), (0.18, -0.34), (-0.05, -0.44), (0.05, -0.62), (0.62, -1.95), (-0.5, -1.95), (-0.5, -0.12)], DECK * 2 + 0.36, 'steel', (0, 0, DECK), bevel=0.03)
for i in range(12):
    a = -16.5 + 3 * i
    if abs(a) < 2.4:
        continue
    box((0.70, 1.22, 0.50), 'steel', (a, LOW - 0.02, DECK + 0.34), tilt=0.30, bevel=0.09)
    box((0.42, 0.10, 0.20), 'amber' if i % 2 else 'armour', (a, LOW + 1.12, DECK + 0.32), tilt=0.30, bevel=0.03)
for i in range(11):
    a = -15 + 3 * i
    if abs(a) < 2.4:
        continue
    box((1.7, 0.80, 0.16), 'graphite', (a, -1.42, DECK + 0.34), tilt=0.42, bevel=0.05)
for s in (-1, 1):  # half of each corner's buttress is its neighbour's
    if s > 0:
        box((1.7, 2.1, 1.7), 'steel', (DECK + 0.62, LOW - 0.1, DECK + 0.62), turn=math.pi / 4, bevel=0.16, taper=0.86)
        box((1.0, 0.18, 1.0), 'armour', (DECK + 0.62, 0.30, DECK + 0.62), turn=math.pi / 4, bevel=0.07)
        box((0.46, 0.12, 0.46), 'cyan', (DECK + 0.62, 0.48, DECK + 0.62), turn=math.pi / 4, bevel=0.03)
# The landing ground's wall, over the way: cut stone under a steel lip, level with the ground behind it. Under that
# ground its back falls away at a slant: upright, its edge came through as a dotted line on a phone (S22, 2026-12-25).
wide = WALL * 2
wedge([(0, FIELD - 0.03), (0.64, FIELD - 0.03), (1.5, LOW - 0.2), (-0.22, LOW - 0.2), (0.0, -0.34)], wide, 'slate', (0, 0, WALL), bevel=0.04)
for i in range(17):
    a = -24 + 3 * i
    if abs(a) < 2.4:
        continue
    box((0.9, 1.45, 0.3), 'slate', (a, LOW - 0.02, WALL - 0.12), tilt=-0.10, bevel=0.10, taper=0.9)
for i in range(16):
    a = -22.5 + 3 * i
    if abs(a) < 2.4:
        continue
    box((2.86, 0.16, 0.62), 'steel', (a, FIELD - 0.06, WALL + 0.24), bevel=0.05)
    if i % 3 == 0:
        box((0.7, 0.07, 0.14), 'amber', (a, FIELD + 0.08, WALL + 0.10), bevel=0.02)
# The bridge: a thick plate, its girders under it, a rail and lamps on each side.
span = WALL + 0.75 - DECK
mid = DECK + span / 2 + 0.16
box((3.7, 0.24, span + 0.3), 'steel', (0, -0.25, mid), bevel=0.05)
for z in np.linspace(DECK + 0.6, WALL - 0.2, 6):
    box((3.2, 0.05, 0.42), 'graphite', (0, -0.02, z), bevel=0.02)
for s in (-1, 1):
    box((0.34, 0.34, span + 0.4), 'armour', (s * 1.86, -0.24, mid), bevel=0.08)
    box((0.36, 0.10, span * 0.5), 'orange', (s * 1.86, 0.09, mid), bevel=0.03)
    for z in (DECK + 0.36, WALL + 0.5):
        box((0.62, 0.62, 0.62), 'armour', (s * 1.98, -0.24, z), bevel=0.12, taper=0.85)
        box((0.30, 0.10, 0.30), 'amber', (s * 1.98, 0.37, z), bevel=0.02)
node('side')

# ── the sites' standing parts ───────────────────────────────────────────────────────────────────────────────────────
PANELS, DISHES, DRILLS, SHARDS, HULLS = (spots(k) for k in ('PANELS', 'DISHES', 'DRILLS', 'SHARDS', 'HULLS'))
for p in PANELS:
    x, z, g = p['x'], p['z'], ground(p['x'], p['z'])
    box((0.95, 0.26, 0.95), 'graphite', (x, g - 0.06, z), bevel=0.08, taper=0.86)
    tube(0.17, p['y'] - g - 0.05, 'armour', (x, g + 0.1, z), n=8)
for d in DISHES:
    x, z, g, k = d['x'], d['z'], ground(d['x'], d['z']), d['scale']
    tube(1.25 * k, 0.4, 'steel', (x, g - 0.1, z), r2=1.05 * k, n=8, bevel=0.1)
    tube(0.72 * k, d['y'] - g - 0.25, 'armour', (x, g + 0.25, z), r2=0.50 * k, n=8, bevel=0.08)
    tube(0.76 * k, 0.24, 'orange', (x, g + 0.55, z), r2=0.72 * k, n=8, bevel=0.04)
sx, sz = SITES['solar']
g = ground(sx - 3.9, sz + 3.6)
for k in range(2):  # its batteries
    x, z = sx - 4.4 + 1.5 * k, sz + 3.4 + 1.0 * k
    box((1.15, 0.95, 1.15), 'armour', (x, g - 0.05, z), turn=0.6, bevel=0.14)
    box((1.2, 0.22, 1.2), 'graphite', (x, g + 0.18, z), turn=0.6, bevel=0.04)
    box((0.55, 0.10, 0.55), 'cyan', (x, g + 0.90, z), turn=0.6, bevel=0.03)

mx, mz = SITES['mine']
for d in DRILLS:  # the drill's gantry: four chunky legs, a head beam, its motor
    x, z, g = d['x'], d['z'], ground(d['x'], d['z'])
    top = d['y']
    for a in range(4):
        q = a * math.pi / 2 + math.pi / 4
        dx, dz = math.cos(q), math.sin(q)
        gl = ground(x + dx * 2.3, z + dz * 2.3)
        box((0.8, 0.3, 0.8), 'graphite', (x + dx * 2.35, gl - 0.05, z + dz * 2.35), turn=-q, bevel=0.08)
        rod((x + dx * 2.3, gl + 0.1, z + dz * 2.3), (x + dx * 0.75, top + 0.25, z + dz * 0.75), 0.17, 'orange', 6)
        rod((x + dx * 1.75, gl + (top - gl) * 0.36, z + dz * 1.75), (x + dz * -1.75, gl + (top - gl) * 0.36, z + dx * 1.75), 0.08, 'steel')
    box((1.9, 0.62, 1.9), 'armour', (x, top + 0.1, z), bevel=0.16, taper=0.9)
    box((1.96, 0.2, 1.96), 'orange', (x, top + 0.28, z), bevel=0.04)
    tube(0.55, 0.7, 'graphite', (x, top + 0.7, z), r2=0.45, n=8, bevel=0.07)
    box((0.26, 0.26, 0.26), 'red', (x, top + 1.38, z), bevel=0.04)
for k, (dx, dz) in enumerate(((3.6, -3.7), (4.9, -1.9))):  # two silos on the pit's rim
    x, z, g = mx + dx, mz + dz, ground(mx + dx, mz + dz)
    tube(0.92, 0.3, 'graphite', (x, g - 0.05, z), n=12, bevel=0.06)
    tube(0.82, 1.75, 'armour', (x, g + 0.2, z), n=12, bevel=0.08)
    tube(0.87, 0.26, 'orange', (x, g + 1.25, z), n=12, bevel=0.04)
    tube(0.82, 0.5, 'steel', (x, g + 1.93, z), r2=0.35, n=12, bevel=0.06)
for k in range(9):  # heaps of ore about the pit
    a = 2.2 + k * 0.42
    q = 4.9 + 0.5 * math.sin(k * 2.1)
    x, z = mx + q * math.cos(a), mz + q * math.sin(a)
    rock(0.34 + 0.24 * ((k * 7) % 5) / 5, 0.55, 'ore', (x, ground(x, z) - 0.08, z), k, k)

cx, cz = SITES['crystal']
for i, s in enumerate(SHARDS):  # the rock each crystal breaks out of
    if s['scale'] < 1.2:
        continue
    for k in range(5):
        a = k * 1.2566 + i
        r = 0.20 * s['scale'] + 0.32
        x, z = s['x'] + r * math.cos(a), s['z'] + r * math.sin(a)
        rock(0.15 * s['scale'] + 0.18, 0.13 * s['scale'] + 0.22, 'slate', (x, ground(x, z) - 0.1, z), k, 31 * i + k)
x, z = cx + 4.6, cz + 3.2  # the post that studies them
g = ground(x, z)
box((1.5, 0.75, 1.2), 'armour', (x, g - 0.05, z), turn=0.8, bevel=0.16)
box((1.55, 0.2, 1.25), 'teal', (x, g + 0.22, z), turn=0.8, bevel=0.04)
box((0.7, 0.3, 0.7), 'graphite', (x, g + 0.66, z), turn=0.8, bevel=0.07)
rod((x + 0.4, g + 0.7, z - 0.3), (x + 0.4, g + 2.0, z - 0.3), 0.05, 'steel')
box((0.18, 0.18, 0.18), 'cyan', (x + 0.4, g + 1.98, z - 0.3), bevel=0.03)

# The dead ship: a long armoured hull broken in two, its ribs bare, half in the ground.
wx, wz = SITES['wreck']
way = math.pi / 4  # it slid in along the diagonal


def wreck(u, v):
    c = math.sqrt(0.5)
    return wx + (u - v) * c, wz + (u + v) * c


def hull(u, long, wide, tall, lean, dip, material='bone'):
    x, z = wreck(u, 0)
    g = ground(x, z)
    sec = [(-0.5, -0.1), (-0.5, 0.45), (-0.3, 0.85), (0.3, 0.85), (0.5, 0.45), (0.5, -0.1)]
    bm = bmesh.new()
    a, b = ([bm.verts.new((e * long / 2, w * wide * k, h * tall * k)) for w, h in sec] for e, k in ((-1, 0.94), (1, 1.0)))
    bm.faces.new(a), bm.faces.new(b[::-1])
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((a[j], a[i], b[i], b[j]))
    put(bm, material, (x, g - 0.25, z), turn=-way, roll=dip, tilt=lean, bevel=0.14)
    return x, z, g


hull(-2.6, 3.4, 2.5, 1.9, 0.16, 0.10)
hull(-0.5, 0.8, 2.3, 1.7, 0.13, 0.08, 'graphite')
hull(3.3, 2.7, 2.7, 2.1, -0.20, -0.16)
hull(1.8, 0.5, 2.3, 1.8, -0.16, -0.12, 'rust')
for u, s in ((0.35, 1.0), (0.85, 0.85), (1.3, 0.6)):  # ribs where it broke
    for side in (-1, 1):
        x0, z0 = wreck(u, side * 1.15)
        x1, z1 = wreck(u + 0.15, side * 0.75 * s)
        g = ground(x0, z0)
        rod((x0, g - 0.1, z0), (x0 * 0.6 + x1 * 0.4, g + 1.0 * s, z0 * 0.6 + z1 * 0.4), 0.11, 'rust')
        rod((x0 * 0.6 + x1 * 0.4, g + 1.0 * s, z0 * 0.6 + z1 * 0.4), (x1, g + 1.6 * s, z1), 0.09, 'rust')
nose = wreck(-5.0, 0)
g = ground(*nose)
wedge([(-0.9, -0.1), (-0.9, 1.45), (0.2, 1.05), (1.15, 0.05), (1.15, -0.1)], 2.0, 'bone', (nose[0], g - 0.1, nose[1]), turn=-way - math.pi / 2, tilt=0.1, bevel=0.14)
for side in (-1, 1):  # engines, cold
    x, z = wreck(4.9, side * 0.72)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.55, radius2=0.72, depth=1.0)
    put(bm, 'graphite', bevel=0.08, matrix=Matrix.Translation((x, -z, ground(x, z) + 0.75)) @ Matrix.Rotation(-way, 4, 'Z') @ Matrix.Rotation(math.pi / 2 - 0.2, 4, 'Y'))
for u, v, a in ((-3.4, 2.5, 0.4), (1.2, -2.4, 1.3), (4.4, 2.6, 2.1), (-0.8, 2.9, 2.6)):  # plates it shed
    x, z = wreck(u, v)
    box((1.2, 0.12, 0.8), 'bone', (x, ground(x, z), z), turn=a, tilt=0.22, bevel=0.03)
node('colony')

# Its shape as points, for its shadows on the ground: the four sides, the sites, and the moving parts at rest.
def points(o, matrix=Matrix()):
    me = o.data
    co = np.array([(matrix @ v.co)[:] for v in me.vertices], np.float32)
    tri = np.array([p.vertices[:] for p in me.polygons])
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    pick = np.repeat(np.arange(len(tri)), np.minimum(6000, np.ceil(area * 220)).astype(int))
    u, v = rng.random((2, len(pick)))
    flip = u + v > 1
    u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
    p = a[pick] + (b[pick] - a[pick]) * u[:, None] + (c[pick] - a[pick]) * v[:, None]
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


# ── what moves ──────────────────────────────────────────────────────────────────────────────────────────────────────
# The ore truck: a blunt cab, a deep bed, six fat wheels.
box((0.86, 0.26, 2.1), 'graphite', (0, 0.26, 0), bevel=0.05)
wedge([(0.30, 0.42), (0.30, 1.20), (0.78, 1.20), (1.12, 0.86), (1.12, 0.42)], 1.04, 'armour', (0, 0, 0), bevel=0.10)
wedge([(0.80, 0.86), (0.86, 1.10), (1.115, 0.84), (1.13, 0.72)], 0.84, 'glass', (0, 0.02, 0.02), bevel=0.03)
box((1.10, 0.13, 0.5), 'orange', (0, 0.50, 0.72), bevel=0.03)
wedge([(-1.12, 0.56), (-1.22, 1.12), (0.22, 1.12), (0.16, 0.50)], 1.16, 'armour', (0, 0, 0), bevel=0.09)
box((1.22, 0.16, 1.30), 'orange', (0, 0.76, -0.50), bevel=0.03)
for k, (x, z, r) in enumerate(((-0.26, -0.80, 0.30), (0.24, -0.72, 0.28), (0.02, -0.36, 0.34), (-0.28, -0.10, 0.24), (0.30, -0.14, 0.24))):
    rock(r, 0.34, 'ore', (x, 1.02, z), k, k + 90)
for s in (-1, 1):
    box((0.20, 0.13, 0.07), 'white', (s * 0.34, 0.50, 1.10), bevel=0.02)
    box((0.16, 0.10, 0.06), 'red', (s * 0.38, 0.62, -1.17), bevel=0.02)
    for z in (-0.74, -0.06, 0.76):
        wheel(s * 0.52, 0.27, z, 0.27, 0.24)
box((0.24, 0.12, 0.18), 'amber', (0, 1.19, 0.48), bevel=0.02)
node('truck')
# The scout: small, high on its wheels, a round eye on a mast.
box((0.72, 0.30, 1.30), 'armour', (0, 0.32, 0), bevel=0.10, taper=0.9)
box((0.78, 0.11, 0.9), 'teal', (0, 0.42, 0.02), bevel=0.03)
wedge([(-0.02, 0.60), (0.06, 0.94), (0.34, 0.94), (0.56, 0.62)], 0.60, 'glass', (0, 0, 0), bevel=0.06)
box((0.56, 0.24, 0.42), 'graphite', (0, 0.60, -0.36), bevel=0.06)
rod((0.18, 0.8, -0.40), (0.18, 1.28, -0.40), 0.035, 'steel')
box((0.20, 0.13, 0.20), 'cyan', (0.18, 1.26, -0.40), bevel=0.03)
for s in (-1, 1):
    box((0.15, 0.10, 0.06), 'white', (s * 0.24, 0.42, 0.66), bevel=0.02)
    for z in (-0.42, 0.42):
        wheel(s * 0.42, 0.24, z, 0.24, 0.20)
node('scout')
# A solar wing, level: the game leans it. Its origin is its axle.
box((2.5, 0.10, 1.75), 'armour', (0, -0.05, 0), bevel=0.04)
for i in range(3):
    for j in range(2):
        box((0.72, 0.05, 0.74), 'cell', (-0.79 + 0.79 * i, 0.04, -0.41 + 0.82 * j), bevel=0.02)
box((0.5, 0.2, 0.4), 'graphite', (0, -0.22, 0), bevel=0.05)
node('panel')
# The dish, looking along +z, its origin the pivot.
prof = [(0.0, 0.30), (0.6, 0.36), (1.15, 0.58), (1.62, 0.96)]
bm = bmesh.new()
n = 14
inner = [[bm.verts.new((r * math.cos(6.2832 * i / n), -d, r * math.sin(6.2832 * i / n))) for i in range(n)] for r, d in prof[1:]]
outer = [[bm.verts.new((1.03 * r * math.cos(6.2832 * i / n), -d + 0.16, 1.03 * r * math.sin(6.2832 * i / n))) for i in range(n)] for r, d in prof[1:]]
for rows in (inner, outer):
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
bm.faces.new(inner[0]), bm.faces.new(outer[0])
for i in range(n):
    bm.faces.new((inner[-1][i], inner[-1][(i + 1) % n], outer[-1][(i + 1) % n], outer[-1][i]))
put(bm, 'armour', bevel=0)
box((0.8, 0.6, 0.6), 'graphite', (0, -0.3, -0.02), bevel=0.1)
for a in (0.5, 2.6, 4.7):
    rod((1.2 * math.cos(a), 1.2 * math.sin(a), 0.62), (0, 0, 1.55), 0.045, 'steel')
box((0.28, 0.28, 0.28), 'red', (0, -0.14, 1.55), bevel=0.05)
node('dish')
# The drill: a ribbed screw that hangs from its motor, two tiles long.
tube(0.36, 0.5, 'steel', (0, -0.5, 0), n=8, bevel=0.06)
tube(0.17, 2.7, 'graphite', (0, -3.1, 0), n=8, bevel=0.03)
for k in range(9):
    a, y, r = k * 0.9, -0.75 - k * 0.29, 0.56 - 0.028 * k
    box((r * 1.7, 0.13, r * 0.95), 'orange' if k % 3 == 0 else 'steel', (0.12 * math.cos(a), y, 0.12 * math.sin(a)), turn=-a, roll=0.24, bevel=0.03)
tube(0.05, 0.55, 'steel', (0, -3.6, 0), r2=0.30, n=8, bevel=0.02)
node('drill')
# Crystals: six-sided, blunt-shouldered, one tile high.
for k, (lean, r) in enumerate(((0.10, 0.23), (0.16, 0.19))):
    bm = bmesh.new()
    n = 6
    rings = [[bm.verts.new((q * r * math.cos(6.2832 * i / n) + lean * y * 0.3, q * r * math.sin(6.2832 * i / n), y)) for i in range(n)] for q, y in ((0.74, -0.08), (1.0, 0.52), (0.86, 0.66))]
    tip = bm.verts.new((lean * 0.7, 0.03, 1.0))
    bm.faces.new(rings[0][::-1])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    for i in range(n):
        bm.faces.new((rings[-1][i], rings[-1][(i + 1) % n], tip))
    if 'crystal' not in style.MATS:
        P('crystal', (0.020, 0.36, 0.46), (0.42, 0.95, 1.0), 0.95, patch=0.35, scale=2.4, bevel=0.035, ao=0, shine=0.4)
    put(bm, 'crystal', bevel=0.016)
    node(f'shard_{k}')
# The dead ship's loose plate.
box((1.7, 0.16, 1.25), 'bone', (0, 0, 0), bevel=0.06)
box((1.0, 0.08, 0.5), 'rust', (0.1, 0.13, 0.1), bevel=0.02)
node('hull')

REST = [(NODES['side'], Matrix.Rotation(q * math.pi / 2, 4, 'Z')) for q in range(4)] + [(NODES['colony'], Matrix())]
for name, rows in (('panel', PANELS), ('dish', DISHES)):
    for r in rows:
        m = Matrix.Translation((r['x'], -r['z'], r['y'])) @ Matrix.Rotation(r['turn'], 4, 'Z') @ Matrix.Rotation(r['lean'] if name == 'panel' else -r['lean'], 4, 'X') @ Matrix.Scale(r.get('scale', 1), 4)
        REST.append((NODES[name], m))
for i, s in enumerate(SHARDS):
    REST.append((NODES[f'shard_{i % 2}'], Matrix.Translation((s['x'], -s['z'], ground(s['x'], s['z']))) @ Matrix.Rotation(s['turn'], 4, 'Z') @ Matrix.Rotation(s['lean'], 4, 'Y') @ Matrix.Scale(s['scale'], 4)))
np.savez_compressed(WORK / 'props.npz', points=np.concatenate([points(o, m) for o, m in REST]).astype(np.float32))

# ── one atlas for all of it: what is seen near has more of it ───────────────────────────────────────────────────────
objs = list(NODES.values())
SHARE = {'side': 1.0, 'colony': 1.0, 'truck': 2.6, 'scout': 2.8, 'panel': 1.8, 'dish': 1.4, 'drill': 1.6, 'shard_0': 3.0, 'shard_1': 3.0, 'hull': 1.4}
for i, o in enumerate(objs):
    o.location.x = i * 90  # apart, so none darkens another
    o.data.uv_layers.new(name='uv')
for o in scene.collection.all_objects:
    o.select_set(o in objs)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
for o in objs:
    uv = np.empty(len(o.data.loops) * 2, np.float32)
    o.data.uv_layers[0].data.foreach_get('uv', uv)
    o.data.uv_layers[0].data.foreach_set('uv', uv * SHARE[o.name])
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.0012, shape_method='CONVEX')
bpy.ops.object.mode_set(mode='OBJECT')
style.gpu(scene, 48)
np.save(WORK / 'colony-paint.npy', style.paint_and_glow(scene, objs, ATLAS))

if '--look' in ARGS:
    style.shown_as('Principled BSDF')
    light = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    light.data.energy, light.data.angle = 5, 0.03
    light.rotation_euler = Vector((-16, -24, 34)).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(light)
    world = scene.world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.6, 0.8, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.type = 'ORTHO'
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 1500, 900
    d = Vector((math.cos(math.radians(55)) * 0.7071, -math.cos(math.radians(55)) * 0.7071, math.sin(math.radians(55))))
    cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    # The small things in a row, then the side.
    row = ['truck', 'scout', 'panel', 'dish', 'drill', 'shard_0', 'shard_1', 'hull']
    for i, k in enumerate(row):
        NODES[k].location = (400 + (i % 4) * 3.4, -(i // 4) * 4.5, 3 if k == 'drill' else 0)
    cam.data.ortho_scale, cam.location = 15, d * 60 + Vector((405, -2, 0.5))
    scene.render.filepath = str(WORK / 'look-things.png')
    bpy.ops.render.render(write_still=True)
    cam.data.ortho_scale, cam.location = 17, d * 60 + Vector((3, -DECK - 1, -0.5))
    scene.render.filepath = str(WORK / 'look-side.png')
    bpy.ops.render.render(write_still=True)
for o in objs:
    o.location = (0, 0, 0)
    for p in o.data.polygons:
        p.use_smooth = False
for o in scene.collection.all_objects:
    o.select_set(o in objs)
bpy.ops.export_scene.gltf(filepath=str(WORK / 'colony.glb'), use_selection=True, export_format='GLB', export_materials='NONE', export_normals=True, export_apply=True, export_yup=True)
print('COLONY triangles', sum(len(o.data.polygons) for o in objs))
