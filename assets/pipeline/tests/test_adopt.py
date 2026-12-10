"""
Owner 2026-12-10: "Tüm modelleri baştan yaptırmasak? Var olan modellerimize doku ekletebilir miyiz?" An existing model
(agy's B2 glb) is adopted into the pipeline as it is: its shape, nodes and clips kept; each face dressed in the library
material its old colour stands for; its old relief (normal map) baked onto the game mesh.
"""
import os
import tempfile
import unittest

import bmesh
import bpy
import numpy as np

from astera_pipe import adopt, finish, look, qc
from astera_pipe.export import export_glb
from astera_pipe.parts import Kit
from helpers import fresh
from test_finish import glb_json

ORANGE = (0.77, 0.38, 0.12)
GREY_DARK = (0.22, 0.22, 0.23)
GREY_LIGHT = (0.45, 0.45, 0.46)


def _texture(name: str, w: int, fill) -> bpy.types.Image:
    img = bpy.data.images.new(name, w, w, alpha=True)
    px = np.zeros((w, w, 4), np.float32)
    fill(px)
    px[..., 3] = 1
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def _old_material() -> bpy.types.Material:
    """agy's kind of material: one atlas for colour, light and relief."""
    def colour(px):
        px[:, :32, :3] = ORANGE          # u < 0.5: orange paint
        px[:32, 32:48, :3] = GREY_DARK   # u 0.5–0.75, v < 0.5: dark metal
        px[32:, 32:48, :3] = GREY_LIGHT  # u 0.5–0.75, v ≥ 0.5: lighter metal
        px[:, 48:, :3] = GREY_LIGHT      # u ≥ 0.75: lighter metal, glowing amber below
    m = bpy.data.materials.new("bld_old")
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    base = nt.nodes.new("ShaderNodeTexImage")
    base.image = _texture("old_base_color", 64, colour)
    nt.links.new(base.outputs["Color"], bsdf.inputs["Base Color"])
    glow = nt.nodes.new("ShaderNodeTexImage")
    glow.image = _texture("old_emissive", 64, lambda px: px.__setitem__((slice(None, 32), slice(48, None), slice(0, 3)), (1.0, 0.5, 0.1)))
    nt.links.new(glow.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 3.0
    bumps = nt.nodes.new("ShaderNodeTexImage")
    def ridges(px):
        px[..., 0] = 0.5 + 0.35 * np.sign(np.sin(np.arange(64) * 1.3))[None, :]
        px[..., 1] = 0.5
        px[..., 2] = 0.9
    bumps.image = _texture("old_normal", 64, ridges)
    bumps.image.colorspace_settings.name = "Non-Color"
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(bumps.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def _cube(name: str, size, at, uv_square, mat) -> bpy.types.Object:
    """A box whose every face samples one square of the atlas (u0, v0, u1, v1)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    uv = bm.loops.layers.uv.new("UVMap")
    u0, v0, u1, v1 = uv_square
    for f in bm.faces:
        for loop, (a, b) in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
            loop[uv].uv = (a, b)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    return o


def old_model(path: str) -> None:
    """A stand-in for a B2 building: a still `base` (orange and metal), a spinning `fan` child (light below, metal)."""
    fresh()
    mat = _old_material()
    base = _cube("base", (2.4, 2.4, 0.3), (0, 0, 0), (0.05, 0.05, 0.45, 0.95), mat)
    hull = _cube("hull", (0.6, 0.6, 0.4), (0, 0, 0.5), (0.52, 0.05, 0.73, 0.45), mat)
    hull.parent = base
    hull.matrix_parent_inverse = base.matrix_world.inverted()
    top = _cube("top", (1.4, 1.4, 0.3), (0, 0, 0.85), (0.52, 0.55, 0.73, 0.95), mat)
    top.parent = base
    top.matrix_parent_inverse = base.matrix_world.inverted()
    fan = _cube("fan", (0.6, 0.1, 0.05), (0.0, 0.0, 1.1), (0.8, 0.05, 0.95, 0.45), mat)
    fan.parent = base
    fan.matrix_parent_inverse = base.matrix_world.inverted()
    fan.rotation_mode = "QUATERNION"
    fan.animation_data_create()
    action = bpy.data.actions.new("work")
    fan.animation_data.action = action
    for frame, angle in ((1, 0.0), (25, 3.0)):
        fan.rotation_quaternion = (np.cos(angle / 2), 0, 0, np.sin(angle / 2))
        fan.keyframe_insert("rotation_quaternion", frame=frame)
    track = fan.animation_data.nla_tracks.new()
    track.name = "work"
    track.strips.new("work", 1, action)
    fan.animation_data.action = None
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_animation_mode="NLA_TRACKS", export_yup=True)
    fresh()


class AdoptTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp()
        cls.src = os.path.join(cls.dir, "old.glb")
        old_model(cls.src)
        cls.k = Kit("alloy_refinery")
        cls.source_tris = adopt.adopt(cls.k, cls.src)

    def keys_of(self, name: str) -> set[str]:
        o = bpy.data.objects[name]
        return {look.key_of(o.data.materials[p.material_index].name) for p in o.data.polygons}

    def test_colours_read_as_the_library(self):
        # Hue and saturation say paint, light says a lamp; greys are ranked: the darkest share is gunmetal, the rest
        # bright titanium (owner 2026-12-10: "parlak titanyum, aralarda renkli").
        dark = (0.0, 0.0, 0.0)
        self.assertEqual(adopt.classify((0.77, 0.38, 0.12), dark, 0.5), "paint")
        self.assertEqual(adopt.classify((0.30, 0.15, 0.05), dark, 0.5), "paint_dark")
        self.assertEqual(adopt.classify((0.90, 0.75, 0.10), dark, 0.5), "hazard")
        self.assertEqual(adopt.classify((0.4, 0.4, 0.4), (0.9, 0.5, 0.1), 0.5), "accent")
        self.assertEqual(adopt.classify((0.4, 0.4, 0.4), (0.2, 0.8, 0.95), 0.5), "cyan")
        self.assertEqual(adopt.classify((0.4, 0.4, 0.4), (1.0, 0.1, 0.05), 0.5), "red")
        self.assertEqual(adopt.classify((0.25, 0.25, 0.26), dark, 0.01), "recess")
        self.assertEqual(adopt.classify((0.25, 0.25, 0.26), dark, 0.2), "gunmetal")
        self.assertEqual(adopt.classify((0.25, 0.25, 0.26), dark, 0.6), "alu")

    def test_grey_ranks_are_by_area(self):
        # A grey's rank: the share of grey area darker than it, plus half its own tone's (equal tones rank alike).
        ranks = adopt.ranks(np.array([0.5, 0.1, 0.3, 0.3]), np.array([1.0, 1.0, 1.0, 1.0]))
        self.assertAlmostEqual(ranks[1], 0.125)
        self.assertAlmostEqual(ranks[2], 0.5)
        self.assertAlmostEqual(ranks[3], 0.5)
        self.assertAlmostEqual(ranks[0], 0.875)

    def test_faces_wear_the_material_their_old_colour_stands_for(self):
        body = [o for o in self.k.root_objects() if o.type == "MESH" and o.name.startswith("base")]
        self.assertEqual(len(body), 1)
        self.assertEqual(self.keys_of(body[0].name), {"paint"})
        self.assertEqual(self.keys_of("hull"), {"gunmetal"})
        self.assertEqual(self.keys_of("top"), {"alu"})
        self.assertEqual(self.keys_of("fan.part"), {"accent"})

    def test_moving_parts_become_nodes_keeping_their_clip(self):
        fan = bpy.data.objects["fan"]
        self.assertEqual(fan.type, "EMPTY")
        self.assertIn("fan", self.k.moving)
        self.assertEqual([t.name for t in fan.animation_data.nla_tracks], ["work"])
        part = bpy.data.objects["fan.part"]
        self.assertIs(part.parent, fan)
        self.assertAlmostEqual((part.matrix_world.translation - fan.matrix_world.translation).length, 0.0, places=5)
        self.assertAlmostEqual(fan.matrix_world.translation.z, 1.1, places=3)
        self.assertEqual(qc.audit(self.k)["clips"], ["work"])

    def test_the_old_relief_is_kept_for_the_bake(self):
        self.assertIsNotNone(self.k.relief)
        uv_nodes = [n for n in self.k.relief.node_tree.nodes if n.type == "UVMAP"]
        self.assertTrue(uv_nodes)
        self.assertTrue(all(n.uv_map == adopt.SOURCE_UV for n in uv_nodes))
        self.assertEqual(self.source_tris, 4 * 12)

    def test_the_finished_model_is_a_pipeline_model(self):
        done = finish.finish(self.k, bake_px=64)
        for o in done.meshes:
            self.assertEqual([u.name for u in o.data.uv_layers], ["tile", "bake"])
        # The old relief (ridges in the old normal map) shows in the bake.
        tilt = np.abs(finish._pixels(done.bake)[..., 0][done.laid] - 0.5)
        self.assertGreater(tilt.max(), 0.15)
        out = os.path.join(self.dir, "t.glb")
        export_glb(self.k, out)
        doc = glb_json(out)
        self.assertEqual([m["name"] for m in doc["materials"]], ["surface"])
        self.assertEqual([a["name"] for a in doc["animations"]], ["work"])
        self.assertIn("fan", [n["name"] for n in doc["nodes"]])


class EdgeTest(unittest.TestCase):
    def test_chamfers_are_found_from_the_shape_alone(self):
        # An adopted model's bevels are already applied: its chamfers are told by shape (thin, between two big faces).
        fresh()
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.03, segments=1, affect="EDGES")
        me = bpy.data.meshes.new("b")
        bm.to_mesh(me)
        found = adopt.chamfers(me)
        big = [p.index for p in me.polygons if p.area > 0.5]
        self.assertEqual(len(big), 6)
        for i in big:
            self.assertFalse(found[i])
        # The 12 edge strips and the 8 corner facets are all worn metal.
        self.assertEqual(sum(found), len(me.polygons) - 6)


class QcTest(unittest.TestCase):
    def test_an_adopted_model_may_keep_the_triangles_it_came_with(self):
        spec = qc.SPECS["alloy_refinery"]
        self.assertEqual(qc.budget(spec, None), spec["tris"])
        self.assertEqual(qc.budget(spec, spec["tris"] + 5000), spec["tris"] + 5000)
        self.assertEqual(qc.budget(spec, 10), spec["tris"])


if __name__ == "__main__":
    unittest.main()
