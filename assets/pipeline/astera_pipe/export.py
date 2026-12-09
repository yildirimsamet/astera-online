"""The game model: one GLB per building, Y up, its moving nodes and clips by name (the game's contract)."""
from __future__ import annotations

import os

import bpy

from .parts import Kit


def export_glb(kit: Kit, path: str) -> str:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in kit.root_objects():
        o.select_set(True)
    has_clips = any(o.animation_data and o.animation_data.nla_tracks for o in kit.root_objects())
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
        export_texcoords=True, export_normals=True, export_materials="EXPORT", export_image_format="AUTO",
        export_vertex_color="MATERIAL", export_cameras=False, export_lights=False, export_extras=False,
        export_animations=has_clips, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        export_draco_mesh_compression_enable=False,
    )
    return path
