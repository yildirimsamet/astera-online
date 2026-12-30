"""
Thins one model for `tools/v2-commander-lods.mjs`, headless: joins the vertices the export split, collapses to the asked
number of triangles and gives the plates their hard edges back (an edge over 32 degrees stays sharp). Thinning with the
old normals kept smeared light over flat plates.

Usage: blender -b -P tools/v2-commander-lods.py -- <in.glb> <out.glb> <triangles>
"""
import math
import sys

import bpy

source, target, triangles = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
for ship in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = ship
    ship.select_set(True)
    if ship.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0002)
    bpy.ops.object.mode_set(mode='OBJECT')
    count = sum(len(p.vertices) - 2 for p in ship.data.polygons)
    if count > int(triangles):
        thin = ship.modifiers.new('thin', 'DECIMATE')
        thin.ratio = int(triangles) / count
        bpy.ops.object.modifier_apply(modifier=thin.name)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
for skin in bpy.data.materials:
    for link in [l for l in skin.node_tree.links if l.to_node.type == 'BSDF_PRINCIPLED' and l.to_socket.identifier == 'Normal']:
        skin.node_tree.links.remove(link)
bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_animations=False)
