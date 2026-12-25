"""
THE LOOK OF WHAT STANDS ROUND THE BASE (owner 2026-12-25: "biraz fazla gerçekçi... farklı iki oyunun assetleri gibi").
The buildings are chunky, bevelled, painted, their edges worn lighter; so is everything here. One painted surface,
used by rocks.py and colony.py: a flat colour, large soft brush patches, crevices darker, edges lighter, feet darker.
"""
import bpy
import numpy as np

# Linear colours. SLATE is the land's own rock (assets/source/moonbase/concept/rocks.jpg).
SLATE, PALE = (0.104, 0.128, 0.162), (0.32, 0.375, 0.45)
MATS = {}


def srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055)


def painted(name, colour, edge=None, edge_mix=0.7, patch=0.16, scale=1.2, bevel=0.03, ao=0.75, ao_reach=0.5, light=None, power=0.0, rough=0.7, metal=0.0, top=None, shine=0.0):
    """`edge`: the colour its edges are worn to; `patch`: how much the brush varies; `top`: what lies on faces turned up; `shine`: how much of its paint it gives off by itself."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    new, link = nt.nodes.new, nt.links.new
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal

    def mix(fac, a, c, kind='MIX'):
        n = new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', kind
        for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], c)):
            if hasattr(v, 'links'):
                link(v, sock)
            elif sock.type == 'RGBA':
                sock.default_value = (*v[:3], 1)
            else:
                sock.default_value = v
        return n.outputs[2]

    def ramp(v, a, c, lo=0.0, hi=1.0):
        n = new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        for k, w in (('From Min', a), ('From Max', c), ('To Min', lo), ('To Max', hi)):
            n.inputs[k].default_value = w
        link(v, n.inputs['Value'])
        return n.outputs['Result']

    geo, at = new('ShaderNodeNewGeometry'), new('ShaderNodeTexCoord')
    # Brush patches: soft cells of a warped Voronoi, two sizes; nothing finer than a hand's stroke.
    warp = new('ShaderNodeTexNoise')
    warp.inputs['Scale'].default_value = scale * 1.3
    link(at.outputs['Object'], warp.inputs['Vector'])
    add = new('ShaderNodeVectorMath')
    add.operation = 'ADD'
    link(at.outputs['Object'], add.inputs[0])
    link(warp.outputs['Color'], add.inputs[1])
    col = colour
    for s, k in ((scale, patch), (scale * 2.7, patch * 0.6)):
        v = new('ShaderNodeTexVoronoi')
        v.feature = 'SMOOTH_F1'
        v.inputs['Scale'].default_value, v.inputs['Smoothness'].default_value = s, 0.5
        link(add.outputs[0], v.inputs['Vector'])
        g = new('ShaderNodeSeparateColor')
        link(v.outputs['Color'], g.inputs[0])
        shade = new('ShaderNodeCombineColor')
        r = ramp(g.outputs[0], 0.15, 0.85, 1 - k, 1 + k)
        for i in range(3):
            link(r, shade.inputs[i])
        col = mix(1.0, col, shade.outputs[0], 'MULTIPLY')
    if top is not None:
        up = new('ShaderNodeSeparateXYZ')
        link(geo.outputs['True Normal'], up.inputs[0])
        col = mix(ramp(up.outputs['Z'], 0.55, 0.9), col, top)
    if ao:
        o = new('ShaderNodeAmbientOcclusion')
        o.samples, o.inputs['Distance'].default_value = 16, ao_reach
        col = mix(1.0, col, mix(ramp(o.outputs['AO'], 0.25, 0.95), (1 - ao, 1 - ao * 0.96, 1 - ao * 0.88), (1, 1, 1)), 'MULTIPLY')
    if edge is not None:
        # Where a rounded corner's normal leaves the flat face's own, an edge is near: worn, and only outward ones.
        bev, dot = new('ShaderNodeBevel'), new('ShaderNodeVectorMath')
        bev.samples, bev.inputs['Radius'].default_value = 8, bevel
        dot.operation = 'DOT_PRODUCT'
        link(bev.outputs[0], dot.inputs[0])
        link(geo.outputs['True Normal'], dot.inputs[1])
        inside = new('ShaderNodeAmbientOcclusion')
        inside.samples, inside.inputs['Distance'].default_value = 8, bevel * 2.5
        n = new('ShaderNodeMath')
        n.operation = 'MULTIPLY'
        link(ramp(dot.outputs['Value'], 0.985, 0.86, 0, edge_mix), n.inputs[0])
        link(ramp(inside.outputs['AO'], 0.55, 0.9), n.inputs[1])
        col = mix(n.outputs[0], col, edge)
    link(col, b.inputs['Base Color'])
    if light:
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*light, 1), power
    for kind, value in (('paint', col), ('glow', (1, 1, 1) if light else (shine, shine, shine))):  # its bare colour, and whether it shines: what the game lights itself
        out = new('ShaderNodeEmission')
        out.name = kind
        if hasattr(value, 'links'):
            link(value, out.inputs['Color'])
        else:
            out.inputs['Color'].default_value = (*value, 1)
    MATS[name] = m
    return m


def shown_as(kind):
    """Every painted surface shown as its bare 'paint', its 'glow', or lit ('Principled BSDF')."""
    for m in MATS.values():
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        nt.links.new(nt.nodes[kind].outputs[0], out.inputs['Surface'])


def paint_and_glow(scene, objects, size):
    """RGBA bytes: the paint, and in alpha what shines (255 none, 128 whole: never 0, or the colour under it is lost)."""
    shown_as('paint')
    paint = srgb(bake(scene, objects, size, 'EMIT'))
    shown_as('glow')
    glow = bake(scene, objects, size, 'EMIT')[..., :1]
    shown_as('Principled BSDF')
    return (np.concatenate([paint * 255, 255 - 127 * glow], -1) + 0.5).astype(np.uint8)


def gpu(scene, samples):
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for d in prefs.devices:
                d.use = d.type == kind
            if any(d.use for d in prefs.devices):
                scene.cycles.device = 'GPU'
                break
        except TypeError:
            continue
    scene.cycles.samples, scene.cycles.max_bounces = samples, 3
    scene.view_settings.view_transform = 'Standard'


def bake(scene, objects, size, kind, margin=4):
    """`objects` (one uv layer in use) baked onto one picture; linear, top row first."""
    image = bpy.data.images.new('bake', size, size, float_buffer=True)
    for m in {m for o in objects for m in o.data.materials}:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        m.node_tree.nodes.active = t
    for o in scene.collection.all_objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]
    scene.render.bake.margin = margin
    scene.render.bake.use_clear = True
    bpy.ops.object.bake(type=kind)
    a = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(a)
    a = np.clip(a.reshape(size, size, 4)[::-1, :, :3], 0, None)
    return a / np.maximum(1, a.max(-1, keepdims=True))
