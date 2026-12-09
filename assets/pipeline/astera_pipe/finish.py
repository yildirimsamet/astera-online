"""
Turn a built model into a game model: bevels and weighted normals applied, one mesh per moving part, the shading depth
(ambient occlusion) baked into its vertices, and every library material packed into one small palette so the whole
building is one material, one draw per moving part (EN-19: draw calls are the phone's budget, not triangles).

The palette is three tiny maps the faces read at one texel each: colour, ORM (occlusion 1, roughness, metal) and light.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import bpy

from . import look
from .parts import Kit

CELL = 8          # texels per palette cell: wide enough that no filtering reaches a neighbour
CELLS = 8         # cells per side: 64 materials, far more than a building uses
AO_FLOOR = 0.45   # the deepest a crevice goes: recesses stay readable, never black
AO_DISTANCE = 0.6 # metres the occlusion looks for neighbours (a tile is 1 m)
GLOW = 4.0        # the material's light strength; each cell's light is its own share of it


@dataclass
class Palette:
    base: bpy.types.Image
    orm: bpy.types.Image
    light: bpy.types.Image
    cells: dict[str, tuple[int, int]] = field(default_factory=dict)

    @staticmethod
    def pixel(image: bpy.types.Image, cx: int, cy: int) -> tuple[float, float, float]:
        size = CELL * CELLS
        x, y = cx * CELL + CELL // 2, cy * CELL + CELL // 2
        i = (y * size + x) * 4
        px = image.pixels[i:i + 3]
        return (px[0], px[1], px[2])


@dataclass
class Done:
    palette: Palette
    meshes: list[bpy.types.Object]


def _apply_modifiers(obj: bpy.types.Object) -> None:
    for m in list(obj.modifiers):
        with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj], selected_editable_objects=[obj]):
            bpy.ops.object.modifier_apply(modifier=m.name)


def _owner(obj: bpy.types.Object, kit: Kit) -> bpy.types.Object:
    p = obj.parent
    while p is not None and p.name not in kit.moving and p is not kit.root:
        p = p.parent
    return p or kit.root


def _join(objs: list[bpy.types.Object], owner: bpy.types.Object, name: str) -> bpy.types.Object:
    target = objs[0]
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=target, object=target, selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
    world = target.matrix_world.copy()
    target.parent = owner
    target.matrix_parent_inverse = owner.matrix_world.inverted()
    target.matrix_world = world
    target.name = name
    target.data.name = name
    return target


def _bake_ao(meshes: list[bpy.types.Object]) -> None:
    scene = bpy.context.scene
    engine = scene.render.engine
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 96
    scene.cycles.device = "CPU"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("bake")
    scene.world.light_settings.distance = AO_DISTANCE
    scene.render.bake.target = "VERTEX_COLORS"
    for obj in meshes:
        attr = obj.data.color_attributes.get("ao") or obj.data.color_attributes.new("ao", "FLOAT_COLOR", "CORNER")
        obj.data.color_attributes.active_color = attr
        with bpy.context.temp_override(active_object=obj, object=obj, selected_objects=[obj], selected_editable_objects=[obj]):
            bpy.ops.object.bake(type="AO")
        for d in attr.data:
            v = AO_FLOOR + (1 - AO_FLOOR) * d.color[0]
            d.color = (v, v, v, 1.0)
    scene.render.engine = engine


def _palette(kit: Kit, meshes: list[bpy.types.Object]) -> Palette:
    size = CELL * CELLS
    def image(kind: str, colour: bool) -> bpy.types.Image:
        img = bpy.data.images.new(f"{kit.building}_{kind}", size, size, alpha=False)
        img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        img.file_format = "PNG"
        return img
    pal = Palette(image("colour", True), image("orm", False), image("light", True))
    names = sorted({m.name for o in meshes for m in o.data.materials if m is not None})
    buffers = {k: [0.0] * (size * size * 4) for k in ("base", "orm", "light")}
    for index, name in enumerate(names):
        cx, cy = index % CELLS, index // CELLS
        pal.cells[name] = (cx, cy)
        spec = look.material(look.key_of(name), kit.group)
        light = tuple(min(1.0, c * spec.emission / GLOW) for c in spec.glow)
        texels = {"base": (*look.to_srgb(spec.base), 1.0), "orm": (1.0, spec.roughness, spec.metallic, 1.0),
                  "light": (*look.to_srgb(light), 1.0)}  # type: ignore[arg-type]
        for y in range(cy * CELL, cy * CELL + CELL):
            for x in range(cx * CELL, cx * CELL + CELL):
                i = (y * size + x) * 4
                for k, t in texels.items():
                    buffers[k][i:i + 4] = t
    for k, img in (("base", pal.base), ("orm", pal.orm), ("light", pal.light)):
        img.pixels.foreach_set(buffers[k])
        img.pack()
    return pal


def _palette_material(kit: Kit, pal: Palette) -> bpy.types.Material:
    m = bpy.data.materials.new(f"palette.{kit.building}")
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    def tex(img: bpy.types.Image) -> bpy.types.ShaderNode:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        t.interpolation = "Closest"
        return t
    base, orm, light = tex(pal.base), tex(pal.orm), tex(pal.light)
    ao = nt.nodes.new("ShaderNodeVertexColor")
    ao.layer_name = "ao"
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    a = next(i for i in mix.inputs if i.name == "A" and i.type == "RGBA")
    b = next(i for i in mix.inputs if i.name == "B" and i.type == "RGBA")
    out = next(o for o in mix.outputs if o.type == "RGBA")
    nt.links.new(base.outputs["Color"], a)
    nt.links.new(ao.outputs["Color"], b)
    nt.links.new(out, bsdf.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(light.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = GLOW
    return m


def finish(kit: Kit) -> Done:
    meshes = [o for o in kit.root_objects() if o.type == "MESH"]
    for o in meshes:
        _apply_modifiers(o)
    groups: dict[str, tuple[bpy.types.Object, list[bpy.types.Object]]] = {}
    for o in meshes:
        owner = _owner(o, kit)
        groups.setdefault(owner.name, (owner, []))[1].append(o)
    joined = [_join(objs, owner, f"{owner.name}.mesh" if owner is not kit.root else f"{kit.building}.body")
              for owner, objs in groups.values()]
    _bake_ao(joined)
    pal = _palette(kit, joined)
    mat = _palette_material(kit, pal)
    size = CELL * CELLS
    for o in joined:
        mesh = o.data
        uv = mesh.uv_layers.get("uv") or mesh.uv_layers.new(name="uv")
        mesh.uv_layers.active = uv
        for poly in mesh.polygons:
            src = mesh.materials[poly.material_index]
            cx, cy = pal.cells[src.name]
            u, v = (cx * CELL + CELL / 2) / size, (cy * CELL + CELL / 2) / size
            for li in poly.loop_indices:
                uv.data[li].uv = (u, v)
        for poly in mesh.polygons:
            poly.material_index = 0
        mesh.materials.clear()
        mesh.materials.append(mat)
    return Done(pal, joined)
