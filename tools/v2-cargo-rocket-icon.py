"""THE CARGO ROCKET'S HUD PICTURE (owner 2026-12-17: the haul's rocket fills as it is plundered).

    ~/Desktop/Blender-5.2.2/blender -b -P tools/v2-cargo-rocket-icon.py -- <out.png>

Renders the raid's own cargo rocket (`apps/web/public/assets/v2base/rocket/cargo_rocket.glb`) standing upright, seen from
the side through an orthographic camera, on a transparent ground with a key, fill and rim light. The web turns the PNG
into `apps/web/public/assets/v2base/ui/cargo-rocket.webp`.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
out = sys.argv[sys.argv.index('--') + 1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'apps/web/public/assets/v2base/rocket/cargo_rocket.glb'))
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
lo = Vector((math.inf,) * 3)
hi = Vector((-math.inf,) * 3)
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, w))
        hi = Vector(map(max, hi, w))
mid = (lo + hi) / 2
size = hi - lo
print('bounds', tuple(round(v, 3) for v in size))

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.film_transparent = True
scene.render.resolution_x = 256
scene.render.resolution_y = 512
scene.view_settings.view_transform = 'Standard'

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = max(size.z, size.x * 2, size.y * 2) * 1.08
# A three-quarter side view, a touch from above, so the hull reads round.
cam.location = mid + Vector((math.sin(0.6) * 10, -math.cos(0.6) * 10, 1.2))
cam.rotation_euler = (mid - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam

def light(name, kind, energy, at, color=(1, 1, 1)):
    l = bpy.data.objects.new(name, bpy.data.lights.new(name, kind))
    l.data.energy = energy
    l.data.color = color
    l.location = mid + Vector(at)
    l.rotation_euler = (mid - l.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(l)

light('key', 'SUN', 4.0, (6, -6, 6))
light('fill', 'SUN', 1.2, (-6, -4, 2), (0.7, 0.8, 1.0))
light('rim', 'SUN', 3.0, (-2, 8, 4), (0.6, 0.85, 1.0))
world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
scene.world = world

scene.render.filepath = out
bpy.ops.render.render(write_still=True)
