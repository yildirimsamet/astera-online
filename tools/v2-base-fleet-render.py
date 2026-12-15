"""THE v2 FLEET'S PICTURES, STEP 2 (see tools/v2-base-fleet.mjs): each hull seen by the base's own camera (isometric,
35.26 degrees down) at 24 headings a full turn, lit like the painted base: a warm key from the upper left, a cold sky,
a cold edge from behind. Paint that is bright and coloured glows by itself.

    ~/Desktop/Blender-5.2.2/blender -b -P tools/v2-base-fleet-render.py -- <dir> [only]

With `portrait` among the arguments it draws instead each hull's card picture (review 2026-12-15 B1): one 768 px frame,
nose up, three-quarters from above and behind, the paint at full size, into `<dir>/cards/<TYPE>.png`.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
PORTRAIT = 'portrait' in ARGS
ARGS = [a for a in ARGS if a != 'portrait']
DIR = Path(ARGS[0])
ONLY = ARGS[1] if len(ARGS) > 1 else None
TURNS, CELL, FRAME = (1, 768, 1.12) if PORTRAIT else (24, 384, 1.06)
SHAPES = 128

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = CELL
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.view_settings.exposure = 0.2

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = nt.nodes['Background']
grad = nt.nodes.new('ShaderNodeTexGradient')
coord = nt.nodes.new('ShaderNodeTexCoord')
mapping = nt.nodes.new('ShaderNodeMapping')
mapping.inputs['Rotation'].default_value = (0, math.radians(90), 0)
mapping.inputs['Location'].default_value = (0.5, 0, 0)
mapping.inputs['Scale'].default_value = (0.5, 0.5, 0.5)
ramp = nt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (0.05, 0.06, 0.09, 1)
ramp.color_ramp.elements[1].color = (0.75, 0.86, 1.0, 1)
nt.links.new(coord.outputs['Generated'], mapping.inputs['Vector'])
nt.links.new(mapping.outputs['Vector'], grad.inputs['Vector'])
nt.links.new(grad.outputs['Fac'], ramp.inputs['Fac'])
nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.8


def sun(way, strength, color, size):
    light = bpy.data.lights.new('sun', 'SUN')
    light.energy, light.color, light.angle = strength, color, math.radians(size)
    o = bpy.data.objects.new('sun', light)
    o.rotation_euler = (-Vector(way)).to_track_quat('Z', 'Y').to_euler()
    o.rotation_euler = Vector(way).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


# Camera in Blender's axes: the game's (x, y, z) is (x, -z, y) here. It looks from (+x, +z) down, so from (1, -1, up).
cam = bpy.data.cameras.new('cam')
cam.type, cam.ortho_scale = 'ORTHO', FRAME
cam_o = bpy.data.objects.new('cam', cam)
# A card looks from above and behind the tail, turned a little, so the nose points up the picture (ships face -y here).
pitch, yaw = (math.radians(58), math.radians(180 - 28)) if PORTRAIT else (math.atan(1 / math.sqrt(2)), math.radians(45))
eye = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch))) * 5
cam_o.location = eye
cam_o.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam_o)
scene.camera = cam_o
right = Vector((math.cos(yaw), math.sin(yaw), 0))
fwd = Vector((-math.sin(yaw), math.cos(yaw), 0))
up = Vector((0, 0, 1))
sun(right * 0.75 + fwd * 0.35 - up * 1.1, 3.6, (1.0, 0.95, 0.86), 30)      # key: from the upper left, toward lower right
sun(-right * 0.5 - fwd * 1.0 - up * 0.35, 2.4, (0.55, 0.78, 1.0), 25)     # edge: from behind
sun(-right * 0.6 + fwd * 0.8 - up * 0.5, 0.9, (0.7, 0.82, 1.0), 20)       # fill


def glow(material):
    """Bright, coloured paint lights itself."""
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if shader is None or not shader.inputs['Base Color'].links:
        return
    color = shader.inputs['Base Color'].links[0].from_socket
    hsv = nodes.new('ShaderNodeSeparateColor')
    hsv.mode = 'HSV'
    links.new(color, hsv.inputs['Color'])
    sat = nodes.new('ShaderNodeMapRange')
    sat.inputs['From Min'].default_value, sat.inputs['From Max'].default_value = 0.45, 0.8
    val = nodes.new('ShaderNodeMapRange')
    val.inputs['From Min'].default_value, val.inputs['From Max'].default_value = 0.35, 0.8
    links.new(hsv.outputs[1], sat.inputs['Value'])
    links.new(hsv.outputs[2], val.inputs['Value'])
    both = nodes.new('ShaderNodeMath')
    both.operation = 'MULTIPLY'
    links.new(sat.outputs['Result'], both.inputs[0])
    links.new(val.outputs['Result'], both.inputs[1])
    power = nodes.new('ShaderNodeMath')
    power.operation = 'MULTIPLY'
    power.inputs[1].default_value = 1.6
    links.new(both.outputs[0], power.inputs[0])
    links.new(color, shader.inputs['Emission Color'])
    links.new(power.outputs[0], shader.inputs['Emission Strength'])
    lift = nodes.new('ShaderNodeHueSaturation')
    lift.inputs['Value'].default_value = 1.15
    lift.inputs['Saturation'].default_value = 1.35
    links.new(color, lift.inputs['Color'])
    links.new(lift.outputs['Color'], shader.inputs['Base Color'])
    # Satin, not mirror: a mirror's sparks at fifty pixels are noise.
    for name, op, amount in (('Roughness', 'MAXIMUM', 0.5), ('Metallic', 'MULTIPLY', 0.55)):
        if shader.inputs[name].links:
            source = shader.inputs[name].links[0].from_socket
            math_node = nodes.new('ShaderNodeMath')
            math_node.operation = op
            math_node.inputs[1].default_value = amount
            links.new(source, math_node.inputs[0])
            links.new(math_node.outputs[0], shader.inputs[name])
    if not shader.inputs['Metallic'].links:
        shader.inputs['Metallic'].default_value = 0.55
        shader.inputs['Roughness'].default_value = 0.38


for glb in sorted(DIR.glob('*.glb')):
    if ONLY and glb.stem != ONLY:
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    made = [o for o in bpy.data.objects if o not in before]
    pivot = bpy.data.objects.new('pivot', None)
    scene.collection.objects.link(pivot)
    for o in made:
        if o.parent is None:
            o.parent = pivot
    # What is finer than a pixel on the phone only glitters there: the paint keeps its large shapes.
    for image in bpy.data.images:
        if not PORTRAIT and image.size[0] > SHAPES:
            image.scale(SHAPES, SHAPES)
    for m in {s.material for o in made if o.type == 'MESH' for s in o.material_slots if s.material}:
        glow(m)
    for k in range(TURNS):
        pivot.rotation_euler = (0, 0, 2 * math.pi * k / TURNS)
        scene.render.filepath = str(DIR / 'cards' / f'{glb.stem}.png') if PORTRAIT else str(DIR / 'frames' / f'{glb.stem}_{k:02d}.png')
        bpy.ops.render.render(write_still=True)
    for o in [*made, pivot]:
        bpy.data.objects.remove(o, do_unlink=True)
