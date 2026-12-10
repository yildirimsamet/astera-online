"""
Adopt an existing building model into the pipeline (owner 2026-12-10: "Tüm modelleri baştan yaptırmasak? Var olan
modellerimize doku ekletebilir miyiz?"). agy's B2 glb keeps its shape, its moving nodes and its clips; what changes is
what it is made of:

- each face wears the library material its old colour stands for (`classify`): paint where it was painted, a light
  where it glowed, and its greys ranked by area: the darkest share gunmetal, the rest bright titanium (owner
  2026-12-10, "parlak titanyum, aralarda renkli");
- its old relief (the normal map) is baked onto the game mesh: the bake looks at the old material (`kit.relief`),
  read on the old uv (`SOURCE_UV`), which finish.py drops once baked;
- its bevels are already applied, so its chamfers are found by shape (`chamfers`) for the worn bright edges;
- a moving part becomes a node (an empty with its clip) holding its mesh, as a recipe's are.

A recipe adopts with `adopt(kit, source(kit.building))`.
"""
from __future__ import annotations

import colorsys
import math
import os
from itertools import combinations

import bpy
import numpy as np
from mathutils import Matrix

from .parts import Kit

SOURCE_UV = "source"
SOURCES = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
                       "assets", "source", "models", "buildings")

GLOWING = 0.2         # an old emissive texel brighter than this makes its face a light
COLOURED = 0.35       # saturation from which a face was painted, not bare metal
RECESS_SHARE = 0.03   # the darkest grey area: gaps and vents
GUNMETAL_SHARE = 0.3  # the darkest grey area up to here: dark structure; above it bright titanium
CHAMFER_WIDTH = 0.06  # metres: a face thinner than this between two big faces at an angle is a bevel's chamfer
BIG = 4.0             # a neighbour this many times a face's area is one of the faces it bevels


def source(building: str) -> str:
    """agy's model of a building: moved to <id>/_b2 by the first pipeline build, before that still <id>/<id>.glb."""
    folder = os.path.join(SOURCES, building)
    old = os.path.join(folder, "_b2", f"{building}.glb")
    return old if os.path.exists(old) else os.path.join(folder, f"{building}.glb")


def classify(base: tuple[float, float, float], glow: tuple[float, float, float], grey_rank: float) -> str:
    """The library key an old face stands for, from its colour and light (sRGB) and, for a grey, its rank by area."""
    if max(glow) > GLOWING:
        hue = colorsys.rgb_to_hsv(*glow)[0] * 360
        if 160 <= hue <= 230:
            return "cyan"
        if hue < 12 or hue > 340:
            return "red"
        return "accent"
    hue, sat, val = colorsys.rgb_to_hsv(*base)
    if sat > COLOURED and val > 0.15:
        if 40 <= hue * 360 <= 65 and val > 0.6:
            return "hazard"
        return "paint_dark" if val < 0.4 else "paint"
    if grey_rank < RECESS_SHARE:
        return "recess"
    return "gunmetal" if grey_rank < GUNMETAL_SHARE else "alu"


def ranks(values: np.ndarray, areas: np.ndarray) -> np.ndarray:
    """Each grey's rank: the share of the grey area darker than it plus half its own tone's, so equal tones rank alike."""
    total = areas.sum()
    out = np.empty(len(values))
    for v in np.unique(values):
        same = values == v
        out[same] = (areas[values < v].sum() + areas[same].sum() / 2) / total
    return out


def chamfers(mesh: bpy.types.Mesh) -> list[bool]:
    """The faces a bevel made: thin, beside two bigger faces that meet at an angle, leaning between them."""
    polys = mesh.polygons
    by_vert: list[list[int]] = [[] for _ in mesh.vertices]
    for p in polys:
        for v in p.vertices:
            by_vert[v].append(p.index)
    out = []
    for p in polys:
        longest = max((mesh.vertices[a].co - mesh.vertices[b].co).length for a, b in p.edge_keys)
        if longest == 0 or p.area / longest > CHAMFER_WIDTH:
            out.append(False)
            continue
        big = {q for v in p.vertices for q in by_vert[v] if polys[q].area >= BIG * p.area}
        normals = [polys[q].normal for q in big]
        out.append(any(a.angle(b, 0) >= math.radians(45) and p.normal.angle(a, 0) >= math.radians(15)
                       and p.normal.angle(b, 0) >= math.radians(15) for a, b in combinations(normals, 2)))
    return out


def _image_into(node: bpy.types.Node, socket: str) -> bpy.types.Image | None:
    """The image feeding a node's input, through any mixes and maths between."""
    seen = set()
    todo = list(node.inputs[socket].links) if socket in node.inputs else []
    while todo:
        n = todo.pop().from_node
        if n in seen:
            continue
        seen.add(n)
        if n.type == "TEX_IMAGE" and n.image is not None:
            return n.image
        todo += [link for i in n.inputs for link in i.links]
    return None


def _texels(image: bpy.types.Image | None) -> np.ndarray | None:
    if image is None:
        return None
    a = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)[..., :3]


def _sample(texels: np.ndarray | None, uvs: list) -> tuple[float, float, float]:
    """The mean of a face's old colour at its uv centre and three points toward its corners."""
    if texels is None:
        return (0.0, 0.0, 0.0)
    h, w = texels.shape[:2]
    cu = sum(u.x for u in uvs) / len(uvs)
    cv = sum(u.y for u in uvs) / len(uvs)
    pts = [(cu, cv)] + [(cu + (u.x - cu) * 0.6, cv + (u.y - cv) * 0.6) for u in uvs[:3]]
    got = [texels[int(v * h) % h, int(u * w) % w] for u, v in pts]
    return tuple(float(c) for c in np.mean(got, axis=0))  # type: ignore[return-value]


def _relief(old: bpy.types.Material) -> bpy.types.Material:
    """The old material as the bake sees it: every texture and its normal map read on the old uv."""
    m = old.copy()
    m.name = f"{old.name}.relief"
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "TEX_IMAGE":
            vec = n.inputs["Vector"]
            if vec.links:
                upstream = vec.links[0].from_node
                if upstream.type == "UVMAP":
                    upstream.uv_map = SOURCE_UV
                    continue
                if upstream.type == "MAPPING" and upstream.inputs["Vector"].links:
                    upstream = upstream.inputs["Vector"].links[0].from_node
                    if upstream.type == "UVMAP":
                        upstream.uv_map = SOURCE_UV
                    continue
            uv = nt.nodes.new("ShaderNodeUVMap")
            uv.uv_map = SOURCE_UV
            nt.links.new(uv.outputs["UV"], vec)
        elif n.type == "NORMAL_MAP":
            n.uv_map = SOURCE_UV
    return m


def _as_node(kit: Kit, obj: bpy.types.Object) -> None:
    """A moving part becomes a node (an empty taking its place, transform and clips) holding its mesh."""
    parent = obj.parent
    if parent is not None and parent is not kit.root and not np.allclose(parent.matrix_world, Matrix.Identity(4)):
        raise ValueError(f"{obj.name}: its parent {parent.name} is moved; adopt expects the model's root at rest")
    name = obj.name
    obj.name = f"{name}.part"
    obj.data.name = obj.name
    node = bpy.data.objects.new(name, None)
    kit.collection.objects.link(node)
    node.parent = kit.root
    node.rotation_mode = obj.rotation_mode
    node.matrix_basis = obj.matrix_basis.copy()
    node.animation_data_create()
    for track in obj.animation_data.nla_tracks:
        copy = node.animation_data.nla_tracks.new()
        copy.name = track.name
        for strip in track.strips:
            s = copy.strips.new(strip.name, int(strip.frame_start), strip.action)
            s.action_slot = strip.action_slot
            s.frame_end = strip.frame_end
    obj.animation_data_clear()
    obj.parent = node
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.matrix_basis = Matrix.Identity(4)
    kit.moving.add(name)


def adopt(kit: Kit, path: str) -> int:
    """Bring the model at `path` into `kit`, dressed in the library; returns the triangles it came with."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        kit.collection.objects.link(o)
    for o in new:
        if o.parent is None:
            if not np.allclose(o.matrix_world, Matrix.Identity(4), atol=1e-5):
                raise ValueError(f"{o.name}: adopt expects the model's root at rest")
            o.parent = kit.root
    meshes = [o for o in new if o.type == "MESH"]
    olds = {m for o in meshes for m in o.data.materials if m is not None}
    if len(olds) != 1:
        raise ValueError(f"{path}: adopt reads one atlas material, found {len(olds)}")
    old = olds.pop()
    bsdf = next(n for n in old.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    base, glow = _texels(_image_into(bsdf, "Base Color")), _texels(_image_into(bsdf, "Emission Color"))

    faces = []  # (object, polygon index, area, base, glow)
    for o in meshes:
        o.data.uv_layers[0].name = SOURCE_UV
        uv = o.data.uv_layers[SOURCE_UV].data
        scale = o.matrix_world.to_scale()
        for p in o.data.polygons:
            uvs = [uv[i].uv for i in p.loop_indices]
            faces.append((o, p.index, p.area * abs(scale.x * scale.y * scale.z) ** (2 / 3), _sample(base, uvs), _sample(glow, uvs)))
    keys = [classify(b, g, 1.0) for _, _, _, b, g in faces]
    grey = [i for i, k in enumerate(keys) if k == "alu"]
    if grey:
        tone = np.array([colorsys.rgb_to_hsv(*faces[i][3])[2] for i in grey])
        rank = ranks(tone, np.array([faces[i][2] for i in grey]))
        for i, r in zip(grey, rank):
            keys[i] = classify(faces[i][3], faces[i][4], float(r))

    by_object: dict[str, dict[int, str]] = {}
    for (o, index, *_), key in zip(faces, keys):
        by_object.setdefault(o.name, {})[index] = key
    for o in meshes:
        chosen = by_object.get(o.name, {})
        order = sorted(set(chosen.values()))
        o.data.materials.clear()
        for key in order:
            o.data.materials.append(kit.mat(key))
        for p in o.data.polygons:
            p.material_index = order.index(chosen[p.index])
        o["edges"] = "shape"
    kit.relief = _relief(old)
    for o in [o for o in new if o.animation_data and o.animation_data.nla_tracks]:
        _as_node(kit, o)
    bpy.context.view_layer.update()
    tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    kit.source_tris = tris
    return tris
