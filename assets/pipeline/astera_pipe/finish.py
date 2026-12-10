"""
Turn a recipe's parts into the game model (owner 2026-12-10, the shared-surface pipeline and the bake):

1. apply the bevels and weighted normals, mark each chamfer as an edge (the bevel's face weight ≤ 0);
2. lay each face's surface by the metre (`tile` UVs: planar per face, or round a cylinder's axis);
3. join the parts into one mesh per moving node (the body, each pivot), so a building is a few draws;
4. bake: a second uv (`bake`) lays every game mesh side by side on one texture, and the detail parts (Kit.detail)
   plus the mesh itself are baked onto it: relief as a tangent-space normal in red and green, ambient occlusion,
   floored so a crevice never goes black, in blue. The game reads it as the material's normal map (export.py);
5. write what each face is made of onto its corners: `_SURF` (tint, surface layer) and `_MAT` (metallic,
   roughness, light, edge × wear). The game draws every building with one shared material from these and its bake.

The meshes keep their review materials (one per library key, reading the bake too) for Blender's renders.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import bpy
import numpy as np
from mathutils import Matrix, Vector

from . import look, shading
from .adopt import SOURCE_UV, chamfers
from .parts import Kit

AO_FLOOR = 0.45   # the deepest a crevice goes: recesses stay readable, never black
AO_DISTANCE = 0.6 # metres the occlusion looks for neighbours (a tile is 1 m)
AO_SAMPLES = 48
CAGE = 0.05       # metres above the game mesh the bake looks down from: a detail part must stand within this
PAD = 6           # texels each island bleeds into the gap around it, so mip levels never mix in the background
ISLAND_GAP = 0.006
LAYER = {s.name: i for i, s in enumerate(look.SURFACES)}
METRES = {s.name: s.metres for s in look.SURFACES}


@dataclass
class Done:
    meshes: list[bpy.types.Object]
    bake: bpy.types.Image
    laid: np.ndarray   # the bake's texels a mesh covers (row 0 at the bottom, as Blender stores them)


def _apply_modifiers(obj: bpy.types.Object) -> None:
    for m in list(obj.modifiers):
        with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj], selected_editable_objects=[obj]):
            bpy.ops.object.modifier_apply(modifier=m.name)


def _owner(obj: bpy.types.Object, kit: Kit) -> bpy.types.Object:
    p = obj.parent
    while p is not None and p.name not in kit.moving and p is not kit.root:
        p = p.parent
    return p or kit.root


def _spec(obj: bpy.types.Object, index: int, group: str) -> look.Mat:
    return look.material(look.key_of(obj.data.materials[index].name), group)


def _mark_edges(obj: bpy.types.Object) -> None:
    mesh = obj.data
    weight = mesh.attributes.get("__mod_weightednormals_faceweight")
    edge = mesh.attributes.new("_edge", "FLOAT", "FACE")
    if weight is not None:
        for p in mesh.polygons:
            edge.data[p.index].value = 1.0 if weight.data[p.index].value <= 0 else 0.0
        mesh.attributes.remove(weight)
    elif obj.get("edges") == "shape":
        # An adopted model's bevels came applied: its chamfers are told by shape.
        for i, found in enumerate(chamfers(mesh)):
            edge.data[i].value = 1.0 if found else 0.0


def _frame(n: Vector) -> tuple[Vector, Vector]:
    """A face's own axes: across it horizontally and up it (or x and y on a floor or roof), so nothing stretches."""
    if abs(n.z) > 0.7:
        t = Vector((1, 0, 0))
    else:
        t = Vector((0, 0, 1)).cross(n).normalized()
    return t, n.cross(t).normalized()


def _tile_uv(obj: bpy.types.Object, owner: bpy.types.Object, group: str) -> None:
    mesh = obj.data
    for layer in list(mesh.uv_layers):
        if layer.name != SOURCE_UV:
            mesh.uv_layers.remove(layer)
    uv = mesh.uv_layers.new(name="tile")
    to_owner = owner.matrix_world.inverted() @ obj.matrix_world
    rot = to_owner.to_3x3()
    normal_m = rot.inverted().transposed()
    mode = obj.get("uv", "planar")
    axis = centre = e1 = e2 = None
    if mode.startswith("cyl:"):
        local = {"X": Vector((1, 0, 0)), "Y": Vector((0, 1, 0)), "Z": Vector((0, 0, 1))}[mode[4:]]
        axis = (rot @ local).normalized()
        centre = to_owner @ Vector((0, 0, 0))
        e1 = axis.orthogonal().normalized()
        e2 = axis.cross(e1)
    for p in mesh.polygons:
        span = METRES[_spec(obj, p.material_index, group).surface]
        n = (normal_m @ p.normal).normalized()
        pts = [to_owner @ mesh.vertices[mesh.loops[i].vertex_index].co for i in p.loop_indices]
        if axis is not None and abs(n.dot(axis)) < 0.7:
            rows = []
            for q in pts:
                rel = q - centre
                h = rel.dot(axis)
                radial = rel - axis * h
                rows.append((math.atan2(radial.dot(e2), radial.dot(e1)), radial.length, h))
            if max(r[0] for r in rows) - min(r[0] for r in rows) > math.pi:
                rows = [(a + 2 * math.pi if a < 0 else a, r, h) for a, r, h in rows]
            radius = sum(r for _, r, _ in rows) / len(rows)
            coords = [(a * radius, h) for a, _, h in rows]
        else:
            t, b = _frame(n)
            coords = [(q.dot(t), q.dot(b)) for q in pts]
        for i, (u, v) in zip(p.loop_indices, coords):
            uv.data[i].uv = (u / span, v / span)
    mesh.uv_layers.active = uv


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


def _select(objs: list[bpy.types.Object], active: bpy.types.Object) -> None:
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def _bake_uv(meshes: list[bpy.types.Object]) -> None:
    """The `bake` uv: every game mesh unfolded at one texel density and packed side by side into one square."""
    for o in meshes:
        o.data.uv_layers.active = o.data.uv_layers.new(name="bake")
    _select(meshes, meshes[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True,
                             scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin=ISLAND_GAP)
    bpy.ops.object.mode_set(mode="OBJECT")


def _pixels(image: bpy.types.Image) -> np.ndarray:
    a = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)


def _bleed(rgb: np.ndarray, laid: np.ndarray, steps: int) -> np.ndarray:
    """Grow each island's texels outward `steps` texels into the empty gap (mean of the laid neighbours)."""
    rgb, laid = rgb.copy(), laid.copy()
    for _ in range(steps):
        total = np.zeros_like(rgb)
        count = np.zeros(laid.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            total += np.roll(rgb * laid[..., None], (dy, dx), (0, 1))
            count += np.roll(laid.astype(np.float32), (dy, dx), (0, 1))
        grow = (~laid) & (count > 0)
        rgb[grow] = total[grow] / count[grow][:, None]
        laid = laid | grow
    return rgb


def _bake(meshes: list[bpy.types.Object], details: list[bpy.types.Object], px: int,
          relief: bpy.types.Material | None) -> tuple[bpy.types.Image, np.ndarray]:
    scene = bpy.context.scene
    engine = scene.render.engine
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("bake")
    scene.world.light_settings.distance = AO_DISTANCE
    bake = scene.render.bake
    bake.target = "IMAGE_TEXTURES"
    bake.margin = 0
    bake.use_clear = False
    bake.use_selected_to_active = True
    bake.cage_extrusion = CAGE
    bake.max_ray_distance = CAGE * 2
    bake.normal_space = "TANGENT"
    # The mesh itself is baked from a copy of it, so where no detail stands the relief reads flat. The copy wears a
    # plain material: the shared surface lays its own relief by the metre in the game, so baking it too would double
    # it; an adopted model's copy wears its old material, whose relief is what the bake is for (adopt.py).
    plain = bpy.data.materials.get("bake.plain") or bpy.data.materials.new("bake.plain")
    materials = {m for o in meshes for m in o.data.materials} | {relief or plain}
    copies = []
    for o in meshes:
        c = o.copy()
        c.data = o.data.copy()
        for i in range(len(c.data.materials)):
            c.data.materials[i] = relief or plain
        c.name = f"{o.name}.high"
        bpy.context.scene.collection.objects.link(c)
        copies.append(c)
    for d in details:
        for i in range(len(d.data.materials)):
            d.data.materials[i] = plain
    shots = {}
    for kind, samples in (("NORMAL", 1), ("AO", AO_SAMPLES)):
        scene.cycles.samples = samples
        image = bpy.data.images.new(f"bake.{kind.lower()}", px, px, alpha=True, float_buffer=True)
        image.generated_color = (0, 0, 0, 0)
        image.colorspace_settings.name = "Non-Color"
        for m in materials:
            node = m.node_tree.nodes.get("bake.target") or m.node_tree.nodes.new("ShaderNodeTexImage")
            node.name = "bake.target"
            node.image = image
            m.node_tree.nodes.active = node
        for o, c in zip(meshes, copies):
            o.data.uv_layers.active = o.data.uv_layers["bake"]
            _select([c, *details, o], o)
            bpy.ops.object.bake(type=kind)
        shots[kind] = _pixels(image)
        bpy.data.images.remove(image)
    for m in materials:
        m.node_tree.nodes.remove(m.node_tree.nodes["bake.target"])
    for c in copies:
        bpy.data.objects.remove(c)
    scene.render.engine = engine
    laid = shots["NORMAL"][..., 3] > 0.5
    rgb = np.dstack([shots["NORMAL"][..., 0], shots["NORMAL"][..., 1],
                     AO_FLOOR + (1 - AO_FLOOR) * shots["AO"][..., 0]])
    rgb = _bleed(np.where(laid[..., None], rgb, 0.0), laid, PAD)
    rgb[~laid & (rgb.sum(-1) == 0)] = (0.5, 0.5, 1.0)
    out = bpy.data.images.new("bake", px, px, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels.foreach_set(np.dstack([rgb, np.ones(laid.shape, np.float32)]).ravel())
    out.pack()
    return out, laid


def _corners(obj: bpy.types.Object, group: str) -> None:
    mesh = obj.data
    edge = mesh.attributes["_edge"]
    surf = mesh.attributes.new("_SURF", "FLOAT_COLOR", "CORNER")
    mat = mesh.attributes.new("_MAT", "FLOAT_COLOR", "CORNER")
    for p in mesh.polygons:
        m = _spec(obj, p.material_index, group)
        wear = edge.data[p.index].value * m.wear
        for i in p.loop_indices:
            surf.data[i].color = (*m.base, float(LAYER[m.surface]))
            mat.data[i].color = (m.metallic, m.roughness, m.emission, wear)
    mesh.attributes.remove(mesh.attributes["_edge"])


def finish(kit: Kit, bake_px: int = 512) -> Done:
    meshes = [o for o in kit.root_objects() if o.type == "MESH"]
    groups: dict[str, tuple[bpy.types.Object, list[bpy.types.Object]]] = {}
    for o in meshes:
        _apply_modifiers(o)
        _mark_edges(o)
        owner = _owner(o, kit)
        _tile_uv(o, owner, kit.group)
        groups.setdefault(owner.name, (owner, []))[1].append(o)
    joined = [_join(objs, owner, f"{owner.name}.mesh" if owner is not kit.root else f"{kit.building}.body")
              for owner, objs in groups.values()]
    details = kit.detail_objects()
    _bake_uv(joined)
    image, laid = _bake(joined, details, bake_px, kit.relief)
    for o in joined:
        if SOURCE_UV in o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[SOURCE_UV])
        o.data.uv_layers.active = o.data.uv_layers["tile"]
        _corners(o, kit.group)
    for m in {m for o in joined for m in o.data.materials}:
        shading.read_bake(m, image)
    kit.details.hide_render = True
    kit.details.hide_viewport = True
    return Done(joined, image, laid)
