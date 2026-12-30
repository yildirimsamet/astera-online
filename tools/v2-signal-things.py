"""
WHAT A RADAR SIGNAL IS IN THE GALAXY (design audit 2026-12-30): a cargo container, a fuel canister and a broken ship,
from the asset library's Synty models, in the game's own worn gunmetal: one 1024 px skin for the three, baked here.

  ~/Desktop/Blender-5.2.2/blender -b --factory-startup -P tools/v2-signal-things.py -- <out folder>
  node_modules/.bin/gltf-transform optimize <out>/things.glb apps/web/public/assets/v2base/signals/things.glb \
    --compress meshopt --texture-compress webp --simplify false --join false --flatten false --instance false --palette false
The four card pictures (<kind>.png, 640 px) are trimmed and saved beside it as 200 px webp.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1]
LIB = os.path.expanduser('~/Desktop/Coding/MyProjects/game-assets/library/models/')
WORLDS = LIB + 'textures/polygon-scifi-worlds/polygonscifiworlds--textures--alts--polygonscifiworlds-01-a.png'
FROM = 'polygon-scifi-worlds/polygonscifiworlds--models--sm-'
# The kind, its model, what its orange paint and its pale bands become, and its lamps.
THINGS = [
    ('CARGO', 'props/' + FROM + 'prop-container-01', (0.50, 0.155, 0.022), None, (1.0, 0.45, 0.06)),
    ('FUEL', 'buildings/' + FROM + 'bld-pod-silo-01', (0.105, 0.135, 0.125), (0.17, 0.52, 0.03), (0.62, 1.0, 0.16)),
    ('WRECK', 'buildings/' + FROM + 'bld-scav-wreckage-03', (0.20, 0.15, 0.12), None, (0.9, 0.16, 0.06)),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.view_settings.view_transform = 'Standard'
atlas = bpy.data.images.load(WORLDS)
W, H = atlas.size
PIX = list(atlas.pixels)


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def at(uv):
    i = (min(H - 1, int((uv[1] % 1) * H)) * W + min(W - 1, int((uv[0] % 1) * W))) * 4
    return PIX[i:i + 3]


def node(tree, kind, **values):
    n = tree.nodes.new(kind)
    for k, v in values.items():
        setattr(n, k, v)
    return n


def lamp(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    e, o = node(m.node_tree, 'ShaderNodeEmission'), node(m.node_tree, 'ShaderNodeOutputMaterial')
    e.inputs[0].default_value = (*color, 1)
    e.inputs[1].default_value = 1
    m.node_tree.links.new(e.outputs[0], o.inputs[0])
    return m


# The paint before the bake: the tone of each face, mottled, dark where the shapes meet, pale where an edge is worn.
paint = bpy.data.materials.new('paint')
paint.use_nodes = True
tree, link = paint.node_tree, paint.node_tree.links
tree.nodes.clear()
out, glow = node(tree, 'ShaderNodeOutputMaterial'), node(tree, 'ShaderNodeEmission')
tone = node(tree, 'ShaderNodeVertexColor', layer_name='tone')
place = node(tree, 'ShaderNodeTexCoord')
grime = node(tree, 'ShaderNodeTexNoise')
grime.inputs['Scale'].default_value, grime.inputs['Detail'].default_value, grime.inputs['Roughness'].default_value = 7, 12, 0.72
grade = node(tree, 'ShaderNodeMapRange')
grade.inputs[1].default_value, grade.inputs[2].default_value, grade.inputs[3].default_value, grade.inputs[4].default_value = 0.36, 0.64, 0.30, 1.35
dark = node(tree, 'ShaderNodeAmbientOcclusion', samples=24)
dark.inputs['Distance'].default_value = 0.14
deep = node(tree, 'ShaderNodeMath', operation='POWER')
deep.inputs[1].default_value = 1.7
bevel, face, turn = node(tree, 'ShaderNodeBevel', samples=12), node(tree, 'ShaderNodeNewGeometry'), node(tree, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
bevel.inputs['Radius'].default_value = 0.012
edge = node(tree, 'ShaderNodeMapRange')
edge.inputs[1].default_value, edge.inputs[2].default_value, edge.inputs[3].default_value, edge.inputs[4].default_value = 0.995, 0.93, 0, 1.5
worn = node(tree, 'ShaderNodeMath', operation='MULTIPLY')
shade, dirty, bare = (node(tree, 'ShaderNodeMix', data_type='RGBA') for _ in range(3))
shade.blend_type = dirty.blend_type = 'MULTIPLY'
shade.inputs[0].default_value = dirty.inputs[0].default_value = 1
bare.inputs[7].default_value = (0.50, 0.53, 0.56, 1)
link.new(place.outputs['Object'], grime.inputs['Vector'])
link.new(grime.outputs[0], grade.inputs[0])
link.new(tone.outputs[0], dirty.inputs[6])
link.new(grade.outputs[0], dirty.inputs[7])
link.new(bevel.outputs[0], turn.inputs[0])
link.new(face.outputs['Normal'], turn.inputs[1])
link.new(turn.outputs['Value'], edge.inputs[0])
link.new(edge.outputs[0], worn.inputs[0])
link.new(grime.outputs[0], worn.inputs[1])
link.new(worn.outputs[0], bare.inputs[0])
link.new(dirty.outputs[2], bare.inputs[6])
link.new(dark.outputs[1], deep.inputs[0])
link.new(bare.outputs[2], shade.inputs[6])
link.new(deep.outputs[0], shade.inputs[7])
link.new(shade.outputs[2], glow.inputs[0])
link.new(glow.outputs[0], out.inputs[0])

things = []
for kind, path, coat, band, light in THINGS:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=LIB + path + '.fbx')
    came = [o for o in bpy.data.objects if o not in before]
    parts = [o for o in came if o.type == 'MESH' and not any(w in o.name for w in ('LOD1', 'LOD2', 'LOD3', 'Collision'))]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(parts) > 1:
        bpy.ops.object.join()
    thing = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in bpy.data.objects if o not in before and o is not thing]:
        bpy.data.objects.remove(o)
    thing.name = thing.data.name = kind
    mesh = thing.data
    lo = Vector([min(v.co[i] for v in mesh.vertices) for i in range(3)])
    hi = Vector([max(v.co[i] for v in mesh.vertices) for i in range(3)])
    for v in mesh.vertices:
        v.co = (v.co - (lo + hi) / 2) / max(hi - lo)
    mesh.materials.clear()
    mesh.materials.append(paint)
    mesh.materials.append(lamp('lamp-' + kind, light))
    tones = mesh.color_attributes.new('tone', 'FLOAT_COLOR', 'CORNER')
    uvs = mesh.uv_layers.active.data
    for f in mesh.polygons:
        mid = [sum(uvs[i].uv[k] for i in f.loop_indices) / f.loop_total for k in (0, 1)]
        r, g, b = at(mid)
        if g > r * 1.35 and b > r * 1.25:
            f.material_index = 1
        warm = r > b * 1.45
        grey = lin(0.3 * r + 0.59 * g + 0.11 * b)
        # Their light grey is a toy's: bare steel here, and the paint keeps only its light and dark.
        color = [c * (0.55 + 0.75 * r) for c in coat] if warm else [*band] if band and grey > 0.2 else [0.45 * grey + 0.012, 0.47 * grey + 0.014, 0.51 * grey + 0.018]
        for i in f.loop_indices:
            tones.data[i].color = (*color, 1)
    things.append(thing)

for o in things:
    o.select_set(True)
bpy.context.view_layer.objects.active = things[0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003, area_weight=0.4)
bpy.ops.object.mode_set(mode='OBJECT')

skin = bpy.data.images.new('skin', 1024, 1024)
target = node(tree, 'ShaderNodeTexImage', image=skin)
tree.nodes.active = target
for thing in things:
    lampimg = thing.data.materials[1].node_tree
    lampimg.nodes.active = node(lampimg, 'ShaderNodeTexImage', image=skin)
scene.cycles.samples = 24
# Apart, or each would darken the next.
for i, thing in enumerate(things):
    thing.location.x = i * 5
bpy.context.view_layer.update()
bpy.ops.object.bake(type='EMIT', margin=6)
for thing in things:
    thing.location.x = 0

coat = bpy.data.materials.new('skin')
coat.use_nodes = True
b = next(n for n in coat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = 0.6, 0.42
picture = node(coat.node_tree, 'ShaderNodeTexImage', image=skin)
coat.node_tree.links.new(picture.outputs[0], b.inputs['Base Color'])
for thing in things:
    thing.data.materials[0] = coat
    thing.data.color_attributes.remove(thing.data.color_attributes['tone'])
bpy.ops.export_scene.gltf(filepath=OUT + '/things.glb', use_selection=True, export_apply=True, export_yup=True)

# ── The card's pictures ──
scene.render.resolution_x = scene.render.resolution_y = 640
scene.render.film_transparent = True
scene.cycles.samples = 96
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.10, 0.13, 0.19, 1)
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.lens = 70


def area(where, power, color, size):
    light = bpy.data.objects.new('light', bpy.data.lights.new('light', 'AREA'))
    light.data.energy, light.data.color, light.data.size = power, color, size
    light.location = where
    light.rotation_euler = (-Vector(where)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(light)


area((1.6, -2.2, 2.4), 130, (1.0, 0.93, 0.84), 1.2)
area((-2.4, -0.6, 0.8), 60, (0.45, 0.68, 1.0), 1.6)
area((0.4, 2.4, 1.6), 150, (0.55, 0.8, 1.0), 1.0)


def shoot(name, thing, turn, reach):
    for o in things:
        o.hide_render = o is not thing
    thing.rotation_euler = turn
    way = Vector((0.75, -1.5, 0.62)).normalized()
    camera.location = way * reach
    camera.rotation_euler = (-way).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = f'{OUT}/{name}.png'
    bpy.ops.render.render(write_still=True)


shoot('cargo', things[0], (0.12, 0.10, -0.62), 2.7)
shoot('fuel', things[1], (0.30, 0.34, 0.2), 3.0)
shoot('wreck', things[2], (0.25, 0.12, -0.75), 2.5)


# Not made out yet: only what the dish draws of it, in lines, the same whatever it is.
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=0.42)
echo = bpy.context.view_layer.objects.active
rough = bpy.data.textures.new('rough', 'CLOUDS')
rough.noise_scale = 0.45
push = echo.modifiers.new('push', 'DISPLACE')
push.texture, push.strength = rough, 0.32
lines = bpy.data.materials.new('echo')
lines.use_nodes = True
tree, link = lines.node_tree, lines.node_tree.links
tree.nodes.clear()
place, split = node(tree, 'ShaderNodeTexCoord'), node(tree, 'ShaderNodeSeparateXYZ')
many, cut = node(tree, 'ShaderNodeMath', operation='MULTIPLY'), node(tree, 'ShaderNodeMath', operation='FRACT')
on = node(tree, 'ShaderNodeMath', operation='LESS_THAN')
many.inputs[1].default_value, on.inputs[1].default_value = 34, 0.42
rim, lit = node(tree, 'ShaderNodeLayerWeight'), node(tree, 'ShaderNodeMapRange')
lit.inputs[3].default_value, lit.inputs[4].default_value = 0.25, 1.6
clear, glow, pick, out = (node(tree, k) for k in ('ShaderNodeBsdfTransparent', 'ShaderNodeEmission', 'ShaderNodeMixShader', 'ShaderNodeOutputMaterial'))
glow.inputs[0].default_value = (0.05, 0.75, 0.62, 1)
link.new(place.outputs['Window'], split.inputs[0])
link.new(split.outputs[1], many.inputs[0])
link.new(many.outputs[0], cut.inputs[0])
link.new(cut.outputs[0], on.inputs[0])
link.new(rim.outputs['Facing'], lit.inputs[0])
link.new(lit.outputs[0], glow.inputs[1])
link.new(on.outputs[0], pick.inputs[0])
link.new(clear.outputs[0], pick.inputs[1])
link.new(glow.outputs[0], pick.inputs[2])
link.new(pick.outputs[0], out.inputs[0])
echo.data.materials.append(lines)
things.append(echo)
shoot('echo', echo, (0.3, 0.2, 0.4), 2.9)
