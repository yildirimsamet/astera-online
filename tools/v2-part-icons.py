"""
THE MID AND END GAME PARTS' ICONS (docs/orta-son-oyun-savas-plani-2026-12-24.md section 5), rendered from small models
built here, in the look of the four painted ones: one chunky gunmetal object, black outline, orange slot lights, one accent.

  ~/Desktop/Blender-5.2.2/blender -b --factory-startup -P tools/v2-part-icons.py -- <folder for 640 px PNGs> [name ...]
Then each is trimmed, sharpened and saved as a 160 px webp in apps/web/public/assets/v2base/parts
(the last three, the Commander Ships' abilities, in .../v2base/commander as ability_<hull>.webp).
"""
import math
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = args[0], args[1:]
SLOT = (1.0, 0.42, 0.03)


def srgb(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def metal(name, base, rough=0.42):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Metallic'].default_value = 0.75
    b.inputs['Roughness'].default_value = rough
    # Worn edges and scratches: the outer corners pale, the faces mottled.
    geo, ramp, mix = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeValToRGB'), n.new('ShaderNodeMix')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.525, 0.6
    noise, dirt = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeMix')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 2.6, 12.0
    dirt.data_type = mix.data_type = 'RGBA'
    dirt.inputs[6].default_value = (*[c * 0.55 for c in base], 1)
    dirt.inputs[7].default_value = (*[min(1, c * 1.5) for c in base], 1)
    link.new(noise.outputs[0], dirt.inputs[0])
    link.new(geo.outputs['Pointiness'], ramp.inputs[0])
    link.new(ramp.outputs[0], mix.inputs[0])
    link.new(dirt.outputs[2], mix.inputs[6])
    mix.inputs[7].default_value = (0.6, 0.64, 0.68, 1)
    link.new(mix.outputs[2], b.inputs['Base Color'])
    return m


def light(name, color, power):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[c * 0.35 for c in color], 1)
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = power
    return m


def outline():
    """The inverted hull: black where the camera sees its inside, else not there (Cycles has no backface culling)."""
    m = bpy.data.materials.new('ink')
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    n.clear()
    geo, path, out = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeLightPath'), n.new('ShaderNodeOutputMaterial')
    seen, mix = n.new('ShaderNodeMath'), n.new('ShaderNodeMixShader')
    seen.operation = 'SUBTRACT'
    seen.use_clamp = True
    ink, none = n.new('ShaderNodeEmission'), n.new('ShaderNodeBsdfTransparent')
    ink.inputs[0].default_value = (0.004, 0.005, 0.008, 1)
    link.new(path.outputs['Is Camera Ray'], seen.inputs[0])
    link.new(geo.outputs['Backfacing'], seen.inputs[1])
    link.new(seen.outputs[0], mix.inputs[0])
    link.new(none.outputs[0], mix.inputs[1])
    link.new(ink.outputs[0], mix.inputs[2])
    link.new(mix.outputs[0], out.inputs[0])
    return m


class Bench:
    """One icon's scene: `accent` glows; every solid gets a bevel and a black inverted-hull outline."""

    def __init__(self, accent):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.gun, self.dark = metal('gun', (0.036, 0.04, 0.047)), metal('dark', (0.016, 0.018, 0.022), 0.5)
        self.pale = metal('pale', (0.13, 0.145, 0.16), 0.35)
        self.glow, self.core = light('glow', srgb(accent), 0.75), light('core', tuple(0.12 + 0.88 * c for c in srgb(accent)), 1.05)
        self.slot = light('slot', SLOT, 1.3)
        self.ink = outline()

    def done(self, mat, bevel=0.05, line=0.045):
        o = bpy.context.object
        o.data.materials.append(mat)
        o.data.materials.append(self.ink)
        if bevel:
            b = o.modifiers.new('bevel', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit = bevel, 2, 'ANGLE', 0.6
        if line:
            s = o.modifiers.new('line', 'SOLIDIFY')
            s.thickness, s.offset, s.use_flip_normals, s.material_offset, s.use_rim = line, 1, True, 1, False
        return o

    def box(self, at, size, rot=(0, 0, 0), mat=None, **k):
        bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
        bpy.context.object.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        return self.done(mat or self.gun, **k)

    def rod(self, a, b, r1, r2=None, sides=24, mat=None, **k):
        a, b = Vector(a), Vector(b)
        bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r1, radius2=r1 if r2 is None else r2, depth=(b - a).length, location=(a + b) / 2,
                                        rotation=(b - a).to_track_quat('Z', 'Y').to_euler())
        return self.done(mat or self.gun, **k)

    def ring(self, at, r, thick, along=(0, 0, 1), mat=None, sides=48, **k):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=sides, minor_segments=10, location=at,
                                         rotation=Vector(along).to_track_quat('Z', 'Y').to_euler())
        return self.done(mat or self.gun, **{'bevel': 0, **k})

    def bolt(self, at, along=(0, 0, 1), r=0.09):
        a = Vector(at)
        return self.rod(a, a + Vector(along).normalized() * 0.08, r, r * 0.8, 6, self.pale, bevel=0.015, line=0.02)

    def shoot(self, name, look=(0, 0, 0), wide=5.0, eye=(-4.6, -7.4, 5.6)):
        s = bpy.context.scene
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        s.collection.objects.link(cam)
        s.camera = cam
        cam.location = Vector(look) + Vector(eye)
        cam.rotation_euler = (Vector(look) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.type, cam.data.ortho_scale = 'ORTHO', wide
        for at, power, size, color in (((-5, -5, 8), 900, 4, (1, 0.98, 0.95)), ((7, -3, 3), 260, 5, (0.55, 0.75, 1)), ((2, 7, 5), 700, 3, (0.75, 0.88, 1))):
            lamp = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'AREA'))
            lamp.data.energy, lamp.data.size, lamp.data.color = power, size, color
            lamp.location = at
            lamp.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
            s.collection.objects.link(lamp)
        w = bpy.data.worlds.new('w')
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.48, 1)
        w.node_tree.nodes['Background'].inputs[1].default_value = 0.4
        s.world = w
        s.render.engine, s.cycles.samples, s.cycles.use_denoising = 'CYCLES', 48, True
        s.cycles.transparent_max_bounces = 32
        s.render.film_transparent = True
        s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'
        s.render.resolution_x = s.render.resolution_y = 640
        s.render.filepath = f'{OUT}/{name}.png'
        bpy.ops.render.render(write_still=True)


def ricochet():
    """A shot breaks off a tilted steel plate into a second way: a V with its point on the plate."""
    b = Bench('#2fe0c4')
    b.box((1.15, 0, 0), (0.42, 2.1, 3.0), mat=b.gun, bevel=0.12)
    b.box((1.42, 0, 0), (0.3, 1.5, 2.3), mat=b.dark)
    for y in (-0.78, 0.78):
        for z in (-1.2, 1.2):
            b.bolt((0.93, y, z), (-1, 0, 0), 0.13)
    for z in (-0.62, 0.62):
        b.box((0.95, -1.02, z), (0.14, 0.1, 0.42), mat=b.slot, bevel=0.02, line=0.02)
    hit = Vector((0.92, 0, 0))
    for way, back in ((Vector((-1, 0, 0.72)), 2.6), (Vector((-1, 0, -0.72)), 2.9)):
        b.rod(hit, hit + way.normalized() * back, 0.2, 0.2 if way.z > 0 else 0.05, 16, b.core, bevel=0, line=0.09)
    end = hit + Vector((-1, 0, -0.72)).normalized() * 2.35
    b.rod(end, end + Vector((-1, 0, -0.72)).normalized() * 0.95, 0.5, 0.0, 4, b.glow, bevel=0.02)
    muzzle = hit + Vector((-1, 0, 0.72)).normalized() * 2.2
    way = Vector((-1, 0, 0.72)).normalized()
    b.rod(muzzle, muzzle + way * 1.25, 0.52, 0.62, 8, b.gun, bevel=0.06)
    b.rod(muzzle - way * 0.16, muzzle + way * 0.14, 0.64, 0.64, 8, b.dark, bevel=0.05)
    for k in range(7):
        a = k / 7 * math.tau
        d = Vector((-0.55, math.cos(a), math.sin(a))).normalized()
        b.rod(hit + d * 0.2, hit + d * (0.75 if k % 2 else 1.0), 0.13, 0, 4, b.core, bevel=0, line=0.03)
    b.shoot('ricochet', (-0.5, 0, 0.05), 4.75, (-2.6, -8.4, 3.4))


def reactive_plates():
    """Three hexagonal tiles like shingles; the front one bursts off a crack of light."""
    b = Bench('#ffd23e')
    for i, (x, z) in enumerate(((0.95, -0.72), (0.0, 0.0), (-0.95, 0.86))):
        y = -0.1 * i
        b.rod((x, y, z), (x, y, z + 0.4), 1.42, 1.32, 6, b.gun, bevel=0.09)
        b.rod((x, y, z + 0.38), (x, y, z + 0.5), 0.92, 0.86, 6, b.dark, bevel=0.04)
        if i < 2:
            b.rod((x - 0.42, y, z + 0.44), (x - 0.42, y, z + 0.62), 1.2, 1.2, 6, b.glow, bevel=0, line=0.03)
        for k in range(6):
            a = (k + 0.0) / 6 * math.tau + math.pi / 6
            b.bolt((x + 1.12 * math.sin(a), y + 1.12 * math.cos(a), z + 0.4), r=0.1)
    b.box((-0.95, -0.2, 1.4), (1.15, 0.24, 0.12), (0, 0, 0.5), b.core, bevel=0.02, line=0.02)
    b.box((-0.95, -0.2, 1.4), (0.24, 1.0, 0.12), (0, 0, 0.5), b.core, bevel=0.02, line=0.02)
    for at, r in (((-1.75, 1.3, 1.9), 0.24), ((-2.05, 0.75, 1.6), 0.16), ((-0.9, 1.55, 2.0), 0.18)):
        b.rod(at, Vector(at) + Vector((0.1, 0.05, 0.16)), r, r * 0.8, 5, b.gun, bevel=0.02)
    b.shoot('reactive-plates', (-0.1, 0, 0.35), 4.7, (-2.2, -5.2, 9.0))


def run_up():
    """A ram head pushed by three coils that grow from small to large."""
    b = Bench('#9a6bff')
    b.rod((-2.3, 0, 0), (0.7, 0, 0), 0.3, 0.3, 12, b.dark)
    b.rod((0.55, 0, 0), (2.35, 0, 0), 0.98, 0.0, 6, b.gun, bevel=0.06)
    b.rod((0.25, 0, 0), (0.6, 0, 0), 1.08, 1.0, 6, b.pale, bevel=0.05)
    for i, (x, r) in enumerate(((-0.25, 1.12), (-1.15, 0.9), (-1.95, 0.68))):
        b.ring((x, 0, 0), r, 0.17, (1, 0, 0), b.core if i == 0 else b.glow, line=0.05)
        b.ring((x - 0.24, 0, 0), r * 0.96, 0.12, (1, 0, 0), b.gun, line=0.04)
        for k in range(3):
            a = k / 3 * math.tau + 0.5
            b.box((x - 0.1, r * math.sin(a), r * math.cos(a)), (0.5, 0.34, 0.34), (-a, 0, 0), b.gun, bevel=0.05)
    b.box((-2.5, 0, 0), (0.45, 0.85, 0.85), mat=b.gun, bevel=0.1)
    b.box((-2.5, -0.45, 0), (0.22, 0.06, 0.4), mat=b.slot, bevel=0.02, line=0.02)
    b.shoot('run-up', (-0.15, 0, 0), 5.3, (3.4, -7.4, 4.6))


def tether():
    """Two clamps joined by a thick braided cable that sags between them."""
    b = Bench('#62e06a')
    for s in (-1, 1):
        b.box((s * 1.85, 0, 0.55), (0.95, 1.35, 1.15), (0, s * 0.28, 0), b.gun, bevel=0.14)
        b.box((s * 2.2, 0, 1.2), (0.55, 1.6, 0.5), (0, s * 0.28, 0), b.dark, bevel=0.1)
        for y in (-0.5, 0.5):
            b.box((s * 2.05, y, -0.3), (0.85, 0.32, 0.55), (0, s * -0.5, 0), b.gun, bevel=0.08)
        b.box((s * 1.85, -0.7, 0.62), (0.42, 0.08, 0.2), (0, s * 0.28, 0), b.slot, bevel=0.02, line=0.02)
        b.rod((s * 1.42, 0, 0.42), (s * 1.12, 0, 0.26), 0.52, 0.46, 10, b.pale, bevel=0.05)
    n = 26
    for strand in range(3):
        c = bpy.data.curves.new('strand', 'CURVE')
        c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', 0.155, 3
        p = c.splines.new('POLY')
        p.points.add(n - 1)
        for i in range(n):
            u = i / (n - 1) * 2 - 1
            a = u * 5.4 + strand / 3 * math.tau
            p.points[i].co = (u * 1.25, 0.21 * math.cos(a), 0.3 - 0.62 * (1 - u * u) + 0.21 * math.sin(a), 1)
        o = bpy.data.objects.new('strand', c)
        bpy.context.scene.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target='MESH')
        b.done((b.core, b.glow, b.glow)[strand], bevel=0, line=0.06)
    b.shoot('tether', (0, 0, 0.3), 5.5, (-2.4, -7.6, 4.6))


def evade():
    """A side thruster pod; two nozzles fire short ice-white jets to one side."""
    b = Bench('#bfe2ff')
    b.box((1.0, 0, 0), (1.5, 2.3, 1.7), mat=b.gun, bevel=0.22)
    b.box((1.55, 0, 0.75), (1.0, 1.5, 0.5), (0, 0.2, 0), b.dark, bevel=0.1)
    b.box((1.95, 0, -0.1), (0.55, 1.2, 1.0), mat=b.dark, bevel=0.1)
    for y in (-0.62, 0.62):
        b.rod((0.4, y, 0), (-0.45, y, 0), 0.4, 0.58, 14, b.pale, bevel=0.04)
        b.ring((-0.45, y, 0), 0.55, 0.09, (1, 0, 0), b.dark, line=0.04)
        b.rod((-0.4, y, 0), (-2.35, y, 0), 0.42, 0.0, 12, b.glow, bevel=0, line=0.05)
        b.rod((-0.42, y, 0.02), (-1.7, y - 0.02, 0.05), 0.27, 0.0, 10, b.core, bevel=0, line=0)
        b.box((0.75, y, 0.9), (0.55, 0.2, 0.1), mat=b.slot, bevel=0.02, line=0.02)
    for x in (0.55, 1.4):
        b.bolt((x, -1.17, 0.5), (0, -1, 0), 0.12)
        b.bolt((x, -1.17, -0.5), (0, -1, 0), 0.12)
    b.shoot('evade', (-0.1, 0, 0.05), 4.6, (-4.6, -7.0, 5.0))


def avenger():
    """A broken crown with three crimson shards, one for each ally that must fall."""
    b = Bench('#e8304f')
    b.rod((0, 0, -1.0), (0, 0, -0.45), 1.55, 1.7, 10, b.gun, bevel=0.1)
    b.rod((0, 0, -0.5), (0, 0, -0.38), 1.3, 1.3, 10, b.glow, bevel=0, line=0)
    for k in range(7):
        if k == 5:
            continue
        a = k / 7 * math.tau + 0.35
        d = Vector((math.cos(a), math.sin(a), 0))
        b.box(d * 1.5 + Vector((0, 0, 0.0)), (0.36, 0.72, 1.1 if k % 2 else 0.75), (0, -0.22, a), b.gun, bevel=0.08)
        b.box(d * 1.72 + Vector((0, 0, -0.7)), (0.08, 0.36, 0.16), (0, 0, a), b.slot, bevel=0.02, line=0.02)
    for x, y, h, lean in ((0, 0.25, 2.5, 0.0), (-0.72, -0.3, 1.9, -0.24), (0.72, -0.35, 1.9, 0.24)):
        foot, tip = Vector((x, y, -0.6)), Vector((x + lean * 2.4, y, -0.6 + h))
        waist = foot.lerp(tip, 0.55)
        b.rod(foot, waist, 0.22, 0.44, 6, b.glow, bevel=0.02, line=0.05)
        b.rod(waist, tip, 0.44, 0.0, 6, b.core if x == 0 else b.glow, bevel=0.02, line=0.05)
    b.shoot('avenger', (0, 0, 0.3), 4.6, (-3.0, -7.6, 4.4))


def salvo():
    """AKINCI's ability (phase 14D, 2026-12-29): three fat rockets leave together, fire behind them."""
    b = Bench('#ff9a2e')
    way = Vector((0.82, 0, 0.57)).normalized()
    side = Vector((-0.57, 0, 0.82))
    for k, (off, back, y) in enumerate(((1.05, 0.55, 0.5), (0.0, 0.0, -0.55), (-1.05, 0.75, 0.2))):
        at = side * off - way * back + Vector((0, y, 0))
        b.rod(at - way * 1.05, at + way * 0.75, 0.4, 0.4, 12, b.gun, bevel=0.05)
        b.rod(at + way * 0.72, at + way * 0.95, 0.42, 0.38, 12, b.glow, bevel=0.03)
        b.rod(at + way * 0.93, at + way * 1.75, 0.38, 0.0, 12, b.pale, bevel=0.02)
        for r in range(4):
            a = r / 4 * math.tau + 0.6
            out = side * math.cos(a) + Vector((0, 1, 0)) * math.sin(a)
            b.rod(at - way * 1.0 + out * 0.4, at - way * 1.25 + out * 0.85, 0.24, 0.08, 4, b.dark, bevel=0.03)
        b.rod(at - way * 1.05, at - way * 1.25, 0.3, 0.36, 12, b.dark, bevel=0.03)
        b.rod(at - way * 1.2, at - way * 2.55, 0.36, 0.0, 10, b.glow, bevel=0, line=0.05)
        b.rod(at - way * 1.22, at - way * 2.0, 0.22, 0.0, 8, b.core, bevel=0, line=0)
    b.shoot('salvo', (-0.55, 0, -0.3), 6.0, (-0.6, -8.4, 3.6))


def aegis():
    """HISAR's ability: a curved wall of hexagonal light stands up in front of its emitter."""
    b = Bench('#3fb4ff')
    b.rod((0, 1.0, -1.65), (0, 1.0, -1.1), 1.15, 0.95, 8, b.gun, bevel=0.1)
    b.rod((0, 1.0, -1.1), (0, 1.0, -0.35), 0.42, 0.34, 8, b.dark, bevel=0.05)
    b.rod((0, 1.0, -0.4), (0, 1.0, 0.1), 0.5, 0.2, 8, b.glow, bevel=0.03)
    for x in (-0.62, 0.62):
        b.box((x, 0.12, -1.38), (0.42, 0.08, 0.16), mat=b.slot, bevel=0.02, line=0.02)
    reach = 2.35
    for row, z in enumerate((-0.95, 0.02, 0.99)):
        n = 4 if row % 2 else 5
        for k in range(n):
            a = (k - (n - 1) / 2) * 0.47
            out = Vector((math.sin(a), -math.cos(a), 0))
            at = Vector((0, 1.0, 0)) + out * reach + Vector((0, 0, z))
            b.rod(at, at + out * 0.12, 0.54, 0.5, 6, b.core if (row + k) % 3 == 0 else b.glow, bevel=0.03, line=0.07)
    for s in (-1, 1):
        a = s * 1.2
        at = Vector((math.sin(a) * reach, 1.0 - math.cos(a) * reach, 0))
        b.box(at + Vector((0, 0, 0)), (0.42, 0.42, 3.1), (0, 0, a), b.gun, bevel=0.1)
        b.box(at + Vector((0, -0.25, 0.9)), (0.2, 0.1, 0.5), (0, 0, a), b.slot, bevel=0.02, line=0.02)
    b.shoot('aegis', (0, 0, -0.1), 5.2, (-2.6, -7.8, 3.4))


def breaker():
    """KILAVUZ's ability: a bolt splits a shield plate in two, and the halves fall apart."""
    b = Bench('#8f6bff')
    for s in (-1, 1):
        lean = s * 0.2
        b.rod((s * 0.78, 0.25, 0.05), (s * 0.78, 0.0, 0.05), 1.5, 1.42, 6, b.gun, bevel=0.1)
        b.rod((s * 0.82, 0.02, 0.05), (s * 0.82, -0.1, 0.05), 1.05, 1.0, 6, b.dark, bevel=0.04)
        b.box((s * 1.5, -0.14, 0.62), (0.16, 0.08, 0.5), (0, lean, 0), b.slot, bevel=0.02, line=0.02)
        b.box((s * 1.5, -0.14, -0.55), (0.16, 0.08, 0.5), (0, -lean, 0), b.slot, bevel=0.02, line=0.02)
        for x, z, r in ((s * 2.25, 1.25, 0.2), (s * 2.35, -1.05, 0.26)):
            b.rod((x, -0.2, z), (x + 0.1, -0.45, z + 0.12), r, r * 0.7, 5, b.gun, bevel=0.02)
    path = [Vector((0.55, -0.45, 2.2)), Vector((-0.42, -0.5, 0.5)), Vector((0.36, -0.5, 0.32)), Vector((-0.5, -0.45, -2.2))]
    for a, c, r0, r1 in zip(path, path[1:], (0.42, 0.3, 0.36), (0.32, 0.34, 0.0)):
        b.rod(a, c, r0, r1, 4, b.core, bevel=0, line=0.09)
    b.shoot('breaker', (0, 0, 0), 5.5, (-1.8, -8.2, 2.6))


for name, make in (('ricochet', ricochet), ('reactive-plates', reactive_plates), ('run-up', run_up), ('tether', tether), ('evade', evade), ('avenger', avenger),
                   ('salvo', salvo), ('aegis', aegis), ('breaker', breaker)):
    if not ONLY or name in ONLY:
        make()
