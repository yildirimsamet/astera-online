"""
Turn a recipe's parts into the game model (owner 2026-12-10, the shared-surface pipeline):

1. apply the bevels and weighted normals, mark each chamfer as an edge (the bevel's face weight ≤ 0);
2. lay the surface on every face by the metre (`tile` UVs: planar per face, around the axis on round parts), so
   plates and brushing keep their real size on every building;
3. join everything one moving part carries into one mesh (one draw each);
4. bake ambient occlusion into the corners, floored so a crevice never goes black;
5. write what each face is made of onto its corners: `_SURF` (tint × ao, surface layer) and `_MAT` (metallic,
   roughness, light, edge × wear). The game draws every building with one shared material from these. Two attributes,
   not three: three.js 0.185 binds only the attributes a shader declares, and every byte rides on 29 models.

The meshes keep their review materials (one per library key) for Blender's renders; export.py swaps in `surface`.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import bpy
from mathutils import Matrix, Vector

from . import look
from .parts import Kit

AO_FLOOR = 0.45   # the deepest a crevice goes: recesses stay readable, never black
AO_DISTANCE = 0.6 # metres the occlusion looks for neighbours (a tile is 1 m)
LAYER = {s.name: i for i, s in enumerate(look.SURFACES)}
METRES = {s.name: s.metres for s in look.SURFACES}


@dataclass
class Done:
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
    scene.render.engine = engine


def _corners(obj: bpy.types.Object, group: str) -> None:
    mesh = obj.data
    ao = mesh.color_attributes["ao"]
    edge = mesh.attributes["_edge"]
    surf = mesh.attributes.new("_SURF", "FLOAT_COLOR", "CORNER")
    mat = mesh.attributes.new("_MAT", "FLOAT_COLOR", "CORNER")
    for p in mesh.polygons:
        m = _spec(obj, p.material_index, group)
        wear = edge.data[p.index].value * m.wear
        for i in p.loop_indices:
            # A light is not shaded by the crevices around it: it keeps its full tint.
            depth = 1.0 if m.emission > 0 else AO_FLOOR + (1 - AO_FLOOR) * ao.data[i].color[0]
            surf.data[i].color = (*(c * depth for c in m.base), float(LAYER[m.surface]))
            mat.data[i].color = (m.metallic, m.roughness, m.emission, wear)
    mesh.color_attributes.remove(ao)
    mesh.attributes.remove(mesh.attributes["_edge"])


def finish(kit: Kit) -> Done:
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
    _bake_ao(joined)
    for o in joined:
        _corners(o, kit.group)
    return Done(joined)
