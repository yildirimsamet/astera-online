"""
The base's debris as models (owner 2026-12-11: "Üs'de yerdeki hurda, gemi harabesi gibi collectable'lar için
kütüphanemizden modeller bul ve uygula"). Each kind of debris (rules `OBSTACLES`) is one model from the shared asset
library (~/Desktop/Coding/MyProjects/game-assets): joined into one mesh, its pack's colour map on it, sized to its tiles
less EDGE across, centred and stood on the ground (a rock sunk a share of its height), then written where the buildings'
models are (assets/source/models/buildings/<id>/<id>.glb) for tools/v2-buildings.mjs to ship.
Run: assets/pipeline/obstacles.py.
"""
import math
import os
import tempfile
from dataclasses import dataclass

import bpy
import numpy as np
from mathutils import Vector

from astera_pipe.intake import EDGE

LIB = os.path.expanduser("~/Desktop/Coding/MyProjects/game-assets/library/models")
SRC = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "source/models/buildings")
WORLDS = "textures/polygon-scifi-worlds/polygonscifiworlds--textures--alts--polygonscifiworlds-01-a.png"
SCC = "space-props/space-combat-kit/demos--content--asteroid--asteroid"


@dataclass(frozen=True)
class Debris:
    """A library model (under LIB), its colour map (and normal map), its tiles, how deep it sinks, how it turns, and
    the colour its map is multiplied by: the packs' flat colours read pale beside the base's buildings."""
    model: str
    colour: str
    tiles: int
    normal: str | None = None
    sink: float = 0.0
    turn: float = 0.0
    rough: float = 0.75
    tint: tuple[float, float, float] = (1.0, 1.0, 1.0)


W = "buildings/polygon-scifi-worlds/polygonscifiworlds--models--sm-"
E = "environment/polygon-scifi-worlds/polygonscifiworlds--models--sm-"
DEBRIS: dict[str, Debris] = {
    # Scrap: a scavenger's heap of hull plates and drums.
    "debris": Debris(f"{W}bld-scav-scrap-01.fbx", WORLDS, 2, tint=(0.8, 0.66, 0.5)),
    # A ship's wreck, broken in two, its pieces strewn across its tiles.
    "wreck": Debris(f"{W}bld-scav-wreckage-03.fbx", WORLDS, 2, turn=45.0, tint=(0.85, 0.82, 0.8)),
    # A frozen mound with shards breaking through it.
    "ice_shard": Debris(f"{E}env-detail-crater-spike-01.fbx", WORLDS, 2, tint=(0.5, 0.66, 0.8)),
    # An alien bulb, its spore heads lit.
    "spore": Debris(f"{E}env-plant-bulb-01.fbx", WORLDS, 2, tint=(0.72, 0.72, 0.72)),
    # A real rock: its own colour and normal maps, half a fifth of it in the ground.
    "asteroid": Debris(f"{SCC}.fbx", f"{SCC}-albedo.png", 3, normal=f"{SCC}-normal.png", sink=0.2, rough=0.9,
                       tint=(0.34, 0.31, 0.28)),
}


def joined() -> bpy.types.Object:
    """Every mesh of the scene as one, its transforms applied."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def fit(obj: bpy.types.Object, tiles: int, sink: float, turn: float = 0.0) -> bpy.types.Object:
    """Turned `turn` degrees about up, sized to `tiles` less EDGE across, centred, its foot `sink` of its height down."""
    obj.rotation_euler = (0.0, 0.0, math.radians(turn))
    bpy.ops.object.transform_apply(rotation=True)
    pts = [v.co.copy() for v in obj.data.vertices]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    k = (tiles - EDGE) / max(hi.x - lo.x, hi.y - lo.y)
    mid = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    for v in obj.data.vertices:
        v.co = (v.co - mid) * k
    tall = (hi.z - lo.z) * k
    for v in obj.data.vertices:
        v.co.z -= sink * tall
    obj.data.update()
    return obj


def tinted(path: str, tint: tuple[float, float, float]) -> bpy.types.Image:
    """A copy of the colour map at `path`, its colour multiplied by `tint`; the library's file is left alone."""
    img = bpy.data.images.load(path, check_existing=False)
    px = np.empty(len(img.pixels), np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, :3] *= np.array(tint, np.float32)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(tempfile.mkdtemp(), os.path.basename(path))
    img.file_format = "PNG"
    img.save()
    return img


def painted(obj: bpy.types.Object, d: Debris) -> None:
    """One material: the pack's colour map (and its normal map), not metal."""
    m = bpy.data.materials.new(obj.name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes["Principled BSDF"]
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = tinted(os.path.join(LIB, d.colour), d.tint)
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if d.normal:
        nt = nodes.new("ShaderNodeTexImage")
        nt.image = bpy.data.images.load(os.path.join(LIB, d.normal))
        nt.image.colorspace_settings.name = "Non-Color"
        nm = nodes.new("ShaderNodeNormalMap")
        links.new(nt.outputs["Color"], nm.inputs["Color"])
        links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = d.rough
    obj.data.materials.clear()
    obj.data.materials.append(m)


def build(name: str, d: Debris) -> str:
    """The debris' game model, written under SRC; returns its path."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(LIB, d.model))
    obj = fit(joined(), d.tiles, d.sink, d.turn)
    obj.name = name
    painted(obj, d)
    folder = os.path.join(SRC, name)
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, f"{name}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_image_format="AUTO",
                              export_animations=False)
    return path
