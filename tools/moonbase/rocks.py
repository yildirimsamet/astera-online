"""
THE LAND'S ROCKS (owner 2026-12-25: less real, the buildings' own style; assets/source/moonbase/concept/rocks.jpg). Each is
cut like stone from a block: a few big flat faces, every edge bevelled and worn pale, the feet dark. Bluffs are bundles of
such blocks, tall in the middle.

  blender -b --python tools/moonbase/rocks.py -- <out dir> [--look]

Out: rocks.glb (one node a rock, half a width of 1, standing on y 0, uv into the atlas), rocks-paint.npy (its paint, the
game lights it), rocks.json (half, top, triangles), rocks.npz (points on every rock, for land.py's shadows).
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = Path(ARGS[0])
OUT.mkdir(parents=True, exist_ok=True)
ATLAS = 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
SAND = (0.34, 0.165, 0.075)
style.painted('slate', style.SLATE, style.PALE, 0.8, patch=0.20, scale=1.6, bevel=0.045, ao_reach=0.45, top=(0.165, 0.198, 0.242))
style.painted('ochre', SAND, (0.62, 0.37, 0.20), 0.7, patch=0.20, scale=1.6, bevel=0.045, ao_reach=0.45, top=(0.42, 0.225, 0.105))
style.painted('ore', (0.72, 0.20, 0.018), (1.0, 0.52, 0.13), 0.9, patch=0.22, scale=4, bevel=0.03, ao_reach=0.12, ao=0.5)


style.painted('graphite', (0.045, 0.055, 0.07), (0.20, 0.23, 0.27), 0.8, patch=0.1, bevel=0.05, ao_reach=0.3)
style.painted('armour', (0.60, 0.63, 0.66), (0.92, 0.94, 0.96), 0.7, patch=0.08, bevel=0.05, ao_reach=0.3)
style.painted('amber', (1.0, 0.42, 0.06), light=(1.0, 0.42, 0.06), power=1, ao=0)


def block(rng, w, d, h, sides=6, taper=0.72, tilt=0.12):
    """One cut block: a ring of corners at its foot, a smaller tilted one at its top, the shoulder struck off."""
    pts = []
    a0 = rng.random() * 6.28
    lean = Vector((rng.normal(0, tilt), rng.normal(0, tilt), 0))
    slope = (rng.normal(0, tilt), rng.normal(0, tilt))
    for level, (z, s) in enumerate(((0, 1.0), (0.62 + 0.12 * rng.random(), 0.5 + 0.5 * taper), (1.0, taper))):
        for k in range(sides):
            a = a0 + 2 * math.pi * (k + rng.uniform(-0.2, 0.2)) / sides
            r = s * rng.uniform(0.88, 1.08)
            x, y = math.cos(a) * w * r, math.sin(a) * d * r
            up = z * h + (x * slope[0] + y * slope[1] if level == 2 else 0)
            pts.append(Vector((x, y, up)) + lean * z * h)
    return pts


def hull(blocks, bevel, material):
    """The blocks as one mesh, each a convex cut stone with bevelled edges."""
    me = bpy.data.meshes.new('rock')
    whole = bmesh.new()
    for pts in blocks:
        bm = bmesh.new()
        vs = [bm.verts.new(p) for p in pts]
        got = bmesh.ops.convex_hull(bm, input=vs)
        bmesh.ops.delete(bm, geom=list({v for v in got['geom_interior'] + got['geom_unused'] if isinstance(v, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(9), verts=bm.verts, edges=bm.edges)
        foot = min(v.co.z for v in bm.verts)
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if max(v.co.z for v in e.verts) > foot + 0.02 and len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.3],
                        offset=bevel, offset_type='OFFSET', segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
        # No one sees under a stone.
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9], context='FACES')
        tmp = bpy.data.meshes.new('t')
        bm.to_mesh(tmp)
        bm.free()
        whole.from_mesh(tmp)
    bmesh.ops.triangulate(whole, faces=whole.faces)
    whole.to_mesh(me)
    whole.free()
    me.materials.append(style.MATS[material])
    return me


def slab(rng, w, d, h):
    """A long stone, its corners a little off square."""
    j = lambda k: rng.uniform(-k, k)
    foot = [(-w, -d), (w, -d), (w, d), (-w, d)]
    return [Vector((x * s + j(0.03), y * s + j(0.03), z * h + (j(0.05) if z else 0))) for z, s in ((0, 1.0), (1, 0.9)) for x, y in foot]


def square(half, z0, z1, taper=0.86):
    return [Vector((x * half * s, y * half * s, z)) for z, s in ((z0, 1.0), (z1, taper)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def moved(pts, x, y, z=0.0):
    return [p + Vector((x, y, z)) for p in pts]


def join(me, more):
    """Further blocks of other materials, made part of `me`."""
    bm = bmesh.new()
    bm.from_mesh(me)
    for blocks, bevel, material in more:
        n = len(bm.faces)
        bm.from_mesh(hull(blocks, bevel, material))
        me.materials.append(style.MATS[material])
        bm.faces.ensure_lookup_table()
        for f in bm.faces[n:]:
            f.material_index = len(me.materials) - 1
    bm.to_mesh(me)
    bm.free()


def bluff(rng, tall, wide=1.0):
    """A bundle of blocks: three or four high ones, shorter ones round them, small ones at their feet."""
    out = []
    for ring, (n, dist, r, h) in enumerate(((3, 0.25, 0.50, 1.0), (5, 0.60, 0.42, 0.62), (6, 0.88, 0.23, 0.30))):
        for k in range(n):
            a = 2 * math.pi * (k + 0.35 * rng.random()) / n + ring
            q = r * rng.uniform(0.85, 1.2)
            out.append(moved(block(rng, q, q * rng.uniform(0.8, 1.1), tall * h * rng.uniform(0.72, 1.08), 5 + (ring < 2), 0.8, 0.06), math.cos(a) * dist * wide, math.sin(a) * dist))
    return out


def boulder(rng, h):
    main = block(rng, 0.8, 0.72, h, 7, 0.62, 0.1)
    side = [moved(block(rng, 0.34, 0.3, h * rng.uniform(0.3, 0.55), 5, 0.66), 0.66 * math.cos(a), 0.62 * math.sin(a)) for a in rng.uniform(0, 6.28, 2)]
    return [main, *side]


ROCKS = {
    'bluff_0': (lambda r: bluff(r, 1.15), 0.040, 'slate', 256), 'bluff_1': (lambda r: bluff(r, 0.85, 1.05), 0.040, 'slate', 256), 'bluff_2': (lambda r: bluff(r, 1.45, 0.9), 0.040, 'slate', 256),
    'spire_0': (lambda r: [moved(block(r, 0.42, 0.4, h, 5, 0.34, 0.16), x, y) for h, x, y in ((2.3, 0, 0), (1.5, 0.5, 0.25), (1.1, -0.4, 0.42), (0.7, 0.1, -0.58))], 0.04, 'slate', 192),
    'boulder_0': (lambda r: boulder(r, 1.05), 0.055, 'slate', 160), 'boulder_1': (lambda r: boulder(r, 0.8), 0.055, 'slate', 160), 'boulder_2': (lambda r: boulder(r, 1.25), 0.055, 'slate', 160),
    'stone_0': (lambda r: [block(r, 0.95, 0.8, 0.85, 6, 0.6)], 0.09, 'slate', 96), 'stone_1': (lambda r: [block(r, 1.0, 0.7, 0.6, 5, 0.66)], 0.09, 'slate', 96),
    'sand_0': (lambda r: bluff(r, 0.7), 0.045, 'ochre', 224), 'sand_1': (lambda r: boulder(r, 0.8), 0.055, 'ochre', 160), 'sand_2': (lambda r: [block(r, 0.95, 0.8, 0.7, 6, 0.6)], 0.09, 'ochre', 96),
    'ore_0': (lambda r: boulder(r, 1.1), 0.055, 'slate', 192),
    # The landing grounds' border: long low stones, and the beacons between them.
    'kerb_0': (lambda r: [slab(r, 1.0, 0.30, 0.34)], 0.05, 'slate', 128), 'kerb_1': (lambda r: [slab(r, 0.56, 0.30, 0.40), moved(slab(r, 0.40, 0.27, 0.28), 1.0, 0.03)], 0.05, 'slate', 128),
    'beacon': (lambda r: [square(0.5, 0.0, 0.34)], 0.07, 'graphite', 128),
}
made, meta, clouds = [], {}, {}
cells, cx, cy, tallest = {}, 0, 0, 0
for name, (_, _, _, size) in sorted(ROCKS.items(), key=lambda kv: -kv[1][3]):
    if cx + size > ATLAS:
        cx, cy, tallest = 0, cy + tallest, 0
    cells[name] = (cx, cy, size)
    cx, tallest = cx + size, max(tallest, size)
assert cy + tallest <= ATLAS, 'the atlas is full'
rng = np.random.default_rng(3)
for i, (name, (shape, bevel, material, size)) in enumerate(ROCKS.items()):
    r = np.random.default_rng(40 + i)
    me = hull(shape(r), bevel, material)
    if name == 'ore_0':  # nuggets of ore let into its faces
        faces = [p for p in me.polygons if p.area > 0.03 and p.normal.z > -0.1]
        nuggets = []
        for p in r.choice(len(faces), 9, replace=False):
            c, s = faces[p].center, r.uniform(0.11, 0.21)
            nuggets.append(moved(block(r, s, s * 0.85, s * 1.7, 5, 0.6), c.x, c.y, c.z - s * 0.75))
        join(me, [(nuggets, 0.02, 'ore')])
    if name == 'beacon':
        join(me, [([square(0.32, 0.30, 1.25, 0.8)], 0.06, 'armour'), ([square(0.33, 0.86, 1.02, 1.0)], 0.02, 'amber'), ([square(0.36, 1.22, 1.36, 0.8)], 0.05, 'graphite')])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    co = np.array([v.co for v in me.vertices], np.float32)
    half = max(np.ptp(co[:, 0]), np.ptp(co[:, 1])) / 2
    co = (co - [(co[:, 0].max() + co[:, 0].min()) / 2, (co[:, 1].max() + co[:, 1].min()) / 2, 0]) / half
    me.vertices.foreach_set('co', co.astype(np.float32).ravel())
    me.name = name
    me.update()
    for o in scene.collection.all_objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(40), island_margin=0.012, correct_aspect=True, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    x0, y0, s = cells[name]
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', uv)
    uv = (uv.reshape(-1, 2) * (s - 4) + [x0 + 2, y0 + 2]) / ATLAS
    me.uv_layers[0].data.foreach_set('uv', uv.astype(np.float32).ravel())
    ob.location.x = i * 3  # apart, so none darkens another in the bake
    made.append(ob)
    tri = np.array([p.vertices[:] for p in me.polygons])
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    pick = rng.choice(len(tri), 14000, p=area / area.sum())
    r1, r2 = np.sqrt(rng.random(14000))[:, None], rng.random(14000)[:, None]
    pts = a[pick] * (1 - r1) + b[pick] * r1 * (1 - r2) + c[pick] * r1 * r2
    clouds[name] = np.stack([pts[:, 0], pts[:, 2], -pts[:, 1]], 1).astype(np.float32)  # glTF: y up, z = −y
    meta[name] = {'half': 1.0, 'top': round(float(co[:, 2].max()), 3), 'triangles': len(tri)}
    print(name, len(tri), 'top', meta[name]['top'])

style.gpu(scene, 32)
# The ground they stand in darkens their feet.
earth = bpy.data.objects.new('earth', bpy.data.meshes.new('earth'))
earth.data.from_pydata([(-5, -5, 0.1), (99, -5, 0.1), (99, 5, 0.1), (-5, 5, 0.1)], [], [(0, 1, 2, 3)])
scene.collection.objects.link(earth)
np.save(OUT / 'rocks-paint.npy', style.paint_and_glow(scene, made, ATLAS))
bpy.data.objects.remove(earth)
np.savez(OUT / 'rocks.npz', **clouds)
(OUT / 'rocks.json').write_text(json.dumps(meta, indent=1))

if '--look' in ARGS:

    for i, o in enumerate(made):
        o.location = ((i % 5) * 2.6, -(i // 5) * 3.0, 0)
    light = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    light.data.energy, light.data.angle = 5, 0.03
    light.rotation_euler = Vector((-16, -24, 30)).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(light)
    world = scene.world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.6, 0.8, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    plane = bpy.data.objects.new('floor', bpy.data.meshes.new('floor'))
    plane.data.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
    plane.data.materials.append(style.painted('floor', (0.03, 0.042, 0.06), ao=0))
    scene.collection.objects.link(plane)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', 14.5
    d = Vector((math.cos(math.radians(55)) * 0.5, -math.cos(math.radians(55)) * 0.86, math.sin(math.radians(55))))
    cam.location, cam.rotation_euler = d * 60 + Vector((5.2, -2.6, 0)), d.to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    scene.render.filepath = str(OUT / 'rocks-look.png')
    bpy.ops.render.render(write_still=True)
for i, o in enumerate(made):
    o.location = (0, 0, 0)
for o in scene.collection.all_objects:
    o.select_set(o in made)
bpy.ops.export_scene.gltf(filepath=str(OUT / 'rocks.glb'), use_selection=True, export_format='GLB', export_materials='NONE', export_normals=True, export_apply=True, export_yup=True)
