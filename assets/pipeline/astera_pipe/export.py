"""The game model: one GLB per building, Y up, its moving nodes and clips by name (the game's contract).

Every mesh leaves with one material, `surface`: the game draws it with the shared surface material from the corners
finish.py wrote (`_SURF`, `_MAT`, `tile` UVs) and the building's bake, carried as the material's normal map on the
`bake` uv (red, green: relief; blue: depth; the game reads it so, not as a plain normal map). The review materials
stay in the .blend."""
from __future__ import annotations

import os
import shutil

import bpy

from .parts import Kit

SHARED = "surface"


def _shared(bake: bpy.types.Image | None) -> bpy.types.Material:
    m = bpy.data.materials.get(SHARED) or bpy.data.materials.new(SHARED)
    nt = m.node_tree
    if bake is None or any(n.type == "TEX_IMAGE" for n in nt.nodes):
        return m
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "bake"
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bake
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.uv_map = "bake"
    nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def export_glb(kit: Kit, path: str) -> str:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    shared = _shared(bpy.data.images.get("bake"))
    meshes = [o for o in kit.root_objects() if o.type == "MESH"]
    kept = {o.name: (list(o.data.materials), [p.material_index for p in o.data.polygons]) for o in meshes}
    for o in meshes:
        o.data.materials.clear()
        o.data.materials.append(shared)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in kit.root_objects():
        o.select_set(True)
    has_clips = any(o.animation_data and o.animation_data.nla_tracks for o in kit.root_objects())
    try:
        bpy.ops.export_scene.gltf(
            filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
            export_texcoords=True, export_normals=True, export_materials="EXPORT", export_image_format="AUTO",
            export_vertex_color="NONE", export_attributes=True, export_cameras=False, export_lights=False,
            export_extras=False, export_animations=has_clips, export_animation_mode="NLA_TRACKS",
            export_force_sampling=True, export_draco_mesh_compression_enable=False,
        )
    finally:
        for o in meshes:
            mats, index = kept[o.name]
            o.data.materials.clear()
            for m in mats:
                o.data.materials.append(m)
            for p, i in zip(o.data.polygons, index):
                p.material_index = i
    return path


def keep_old(folder: str) -> None:
    """agy's B2 files move to <id>/_b2 the first time, so nothing of the old model is lost."""
    old = os.path.join(folder, "_b2")
    if os.path.isdir(folder) and not os.path.isdir(old) and not os.path.exists(os.path.join(folder, "recipe.lock")):
        files = [f for f in os.listdir(folder) if f != "_b2"]
        if files:
            os.makedirs(old)
            for f in files:
                shutil.move(os.path.join(folder, f), os.path.join(old, f))
    os.makedirs(folder, exist_ok=True)
    open(os.path.join(folder, "recipe.lock"), "w").close()
