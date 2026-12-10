"""
Blender's review material for a library key: the same sum the game's shader does (apps/web/src/v2base/surfaceMaterial.ts),
so a render here and the Asset Lab tell the same story.

    albedo    = (tint × ao) × (detail × 2), lightened toward edgeLight by (edge × wear) × edgeMix
    roughness = roughness + (1 − detail × 2) × roughDetail − (edge × wear) × roughEdge
    normal    = the layer's normal map on the `tile` UVs;  light = tint × emission

`tint × ao` is the mesh's `_SURF` corner and `edge × wear` the `_MAT` corner's w (finish.py); before the finish they
read 0, so render after it. The material's own numbers (metal, roughness, light) come from the library key.
"""
from __future__ import annotations

import os

import bpy

from . import look

SOURCE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
                      "assets", "source", "surfaces")


def _image(name: str) -> bpy.types.Image:
    path = os.path.join(SOURCE, name)
    img = bpy.data.images.get(name)
    if img is None:
        if not os.path.isfile(path):
            raise FileNotFoundError(f"{path}: run assets/pipeline/make_surfaces.py first")
        img = bpy.data.images.load(path)
        img.name = name
        img.colorspace_settings.name = "Non-Color"
    return img


def review(name: str, m: look.Mat) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*m.base, 1.0)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    sh = look.SHADE
    link = nt.links.new

    def math(op: str, a, b=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "tile"
    detail = nt.nodes.new("ShaderNodeTexImage")
    detail.image = _image(f"{m.surface}_detail.webp")
    normal = nt.nodes.new("ShaderNodeTexImage")
    normal.image = _image(f"{m.surface}_normal.webp")
    for t in (detail, normal):
        link(uv.outputs["UV"], t.inputs["Vector"])
    surf = nt.nodes.new("ShaderNodeAttribute")
    surf.attribute_name = "_SURF"
    corner = nt.nodes.new("ShaderNodeAttribute")
    corner.attribute_name = "_MAT"
    worn_edge = corner.outputs["Alpha"]

    d2 = math("MULTIPLY", detail.outputs["Color"], 2.0)
    body = nt.nodes.new("ShaderNodeVectorMath")
    body.operation = "SCALE"
    link(surf.outputs["Color"], body.inputs[0])
    link(d2, body.inputs["Scale"])
    worn = math("MULTIPLY", worn_edge, sh["edgeMix"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    link(worn, mix.inputs["Factor"])
    link(body.outputs[0], mix.inputs[6])
    mix.inputs[7].default_value = (sh["edgeLight"],) * 3 + (1.0,)
    link(mix.outputs[2], bsdf.inputs["Base Color"])

    rough = math("ADD", math("MULTIPLY", math("SUBTRACT", 1.0, d2), sh["roughDetail"]), m.roughness)
    rough = math("SUBTRACT", rough, math("MULTIPLY", worn_edge, sh["roughEdge"]))
    clamp = nt.nodes.new("ShaderNodeClamp")
    clamp.inputs["Min"].default_value = 0.04
    link(rough, clamp.inputs["Value"])
    link(clamp.outputs[0], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = m.metallic

    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.uv_map = "tile"
    link(normal.outputs["Color"], nm.inputs["Color"])
    link(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if m.emission > 0:
        bsdf.inputs["Emission Color"].default_value = (*m.base, 1.0)
        bsdf.inputs["Emission Strength"].default_value = m.emission
    return mat


def read_bake(mat: bpy.types.Material, image: bpy.types.Image) -> None:
    """Teach a review material the building's bake (finish.py), the same sum the game does: relief from red and green
    on the `bake` uv, laid over the surface's own relief; the base colour times the depth in blue."""
    nt = mat.node_tree
    if any(n.type == "TEX_IMAGE" and n.image == image for n in nt.nodes):
        return
    link = nt.links.new
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "bake"
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    link(uv.outputs["UV"], tex.inputs["Vector"])
    rgb = nt.nodes.new("ShaderNodeSeparateColor")
    link(tex.outputs["Color"], rgb.inputs["Color"])

    def op(kind: str, operation: str, a, b=None):
        n = nt.nodes.new(kind)
        n.operation = operation
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    # Blue holds the depth, so the normal's z is rebuilt from red and green: z = √(1 − x² − y²), stored as (z + 1) / 2.
    x = op("ShaderNodeMath", "SUBTRACT", op("ShaderNodeMath", "MULTIPLY", rgb.outputs["Red"], 2.0), 1.0)
    y = op("ShaderNodeMath", "SUBTRACT", op("ShaderNodeMath", "MULTIPLY", rgb.outputs["Green"], 2.0), 1.0)
    zz = op("ShaderNodeMath", "SUBTRACT", 1.0, op("ShaderNodeMath", "ADD", op("ShaderNodeMath", "MULTIPLY", x, x),
                                                  op("ShaderNodeMath", "MULTIPLY", y, y)))
    z = op("ShaderNodeMath", "MULTIPLY", op("ShaderNodeMath", "ADD", op("ShaderNodeMath", "SQRT",
                                                                          op("ShaderNodeMath", "MAXIMUM", zz, 0.0)), 1.0), 0.5)
    enc = nt.nodes.new("ShaderNodeCombineColor")
    link(rgb.outputs["Red"], enc.inputs["Red"])
    link(rgb.outputs["Green"], enc.inputs["Green"])
    link(z, enc.inputs["Blue"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.uv_map = "bake"
    link(enc.outputs["Color"], nm.inputs["Color"])
    # Two reliefs on one surface: add each one's tilt from the face's own normal.
    tile = bsdf.inputs["Normal"].links[0].from_socket
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    both = op("ShaderNodeVectorMath", "SUBTRACT", op("ShaderNodeVectorMath", "ADD", nm.outputs["Normal"], tile),
              geo.outputs["Normal"])
    link(op("ShaderNodeVectorMath", "NORMALIZE", both), bsdf.inputs["Normal"])
    base = bsdf.inputs["Base Color"].links[0].from_socket
    shade = nt.nodes.new("ShaderNodeVectorMath")
    shade.operation = "SCALE"
    link(base, shade.inputs[0])
    link(rgb.outputs["Blue"], shade.inputs["Scale"])
    link(shade.outputs[0], bsdf.inputs["Base Color"])
