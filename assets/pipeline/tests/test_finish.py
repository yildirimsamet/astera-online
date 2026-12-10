import json
import os
import struct
import tempfile
import unittest

import numpy as np

import bmesh

from astera_pipe import finish, look
from astera_pipe.export import export_glb
from astera_pipe.parts import Kit
from helpers import fresh


def tiny(kit: Kit):
    kit.pad(2)
    kit.box((1, 1, 0.8), at=(0, 0, 0.12), mat="alu", panels=(2, 1))
    yaw = kit.node("yaw", at=(0, 0, 0.92))
    kit.cyl(0.3, 0.3, at=(0, 0, 0), mat="paint", parent=yaw)
    kit.box((0.1, 0.1, 0.05), at=(0.3, 0, 0.1), mat="cyan", parent=yaw)
    kit.spin(yaw, "idle", seconds=4)
    with kit.detail():
        # A raised plate only the bake sees: its bevels become relief on the block's top.
        kit.box((0.22, 0.22, 0.03), at=(0.3, -0.3, 0.92), mat="steel", bevel=0.01)


def glb_json(path: str) -> dict:
    with open(path, "rb") as f:
        data = f.read()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + length])


def layer(name: str) -> int:
    return [s.name for s in look.SURFACES].index(name)


PX = 64


def texels(image) -> np.ndarray:
    a = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)


class FinishTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fresh()
        cls.k = Kit("crystal_storage")
        tiny(cls.k)
        cls.done = finish.finish(cls.k, bake_px=PX)
        cls.body = next(o for o in cls.done.meshes if o.parent.name == "crystal_storage")
        cls.head = next(o for o in cls.done.meshes if o.parent.name == "yaw")
        cls.bake = texels(cls.done.bake)

    def corners(self, obj, attr):
        a = obj.data.attributes[attr].data
        return [(p, [tuple(a[i].color if hasattr(a[i], "color") else a[i].vector) for i in p.loop_indices])
                for p in obj.data.polygons]

    def test_one_mesh_per_moving_part(self):
        self.assertEqual(len(self.done.meshes), 2)
        self.assertEqual({o.parent.name for o in self.done.meshes}, {"crystal_storage", "yaw"})
        for o in self.done.meshes:
            self.assertFalse(o.modifiers)

    def test_each_face_carries_its_surface_tint_and_finish(self):
        # The game draws every building with one shared material; what a face is made of rides on its corners.
        for p, corners in self.corners(self.body, "_SURF"):
            m = look.material(look.key_of(self.body.data.materials[p.material_index].name), "crystal")
            for c in corners:
                self.assertAlmostEqual(c[3], layer(m.surface), delta=1e-4)
                for got, want in zip(c[:3], m.base):
                    self.assertAlmostEqual(got, want, delta=1e-4)
        paint = look.material("paint", "crystal")
        mats = {tuple(round(v, 4) for v in c) for _, cs in self.corners(self.head, "_MAT") for c in cs}
        self.assertIn((round(paint.metallic, 4), round(paint.roughness, 4), 0.0, 0.0), mats)
        cyan = look.material("cyan", "crystal")
        self.assertTrue(any(abs(c[2] - cyan.emission) < 1e-4 for c in mats))

    def test_bevels_are_marked_as_worn_edges_and_big_faces_are_not(self):
        # `_MAT.w` = edge × wear: a chamfer of brushed aluminium (wear 1) is fully worn, its big top face not at all.
        wear = self.body.data.attributes["_MAT"].data
        top = max(self.body.data.polygons, key=lambda p: p.area if p.normal.z > 0.99 else 0)
        for i in top.loop_indices:
            self.assertEqual(wear[i].color[3], 0.0)
        edges = [p for p in self.body.data.polygons if all(wear[i].color[3] == 1.0 for i in p.loop_indices)]
        self.assertGreater(len(edges), 8)
        self.assertLess(max(p.area for p in edges), 0.05)

    def test_detail_parts_only_feed_the_bake(self):
        names = {o.name for o in self.k.root_objects()}
        self.assertTrue(self.k.detail_objects())
        for o in self.k.detail_objects():
            self.assertNotIn(o.name, names)

    def test_every_part_has_its_own_place_on_the_bake(self):
        # Owner 2026-12-10, the bake: a second uv lays every game mesh, moving parts too, side by side on one texture.
        area = 0.0
        for o in self.done.meshes:
            self.assertEqual([u.name for u in o.data.uv_layers], ["tile", "bake"])
            uv = o.data.uv_layers["bake"].data
            for p in o.data.polygons:
                pts = [uv[i].uv for i in p.loop_indices]
                for q in pts:
                    self.assertTrue(-1e-4 <= q.x <= 1 + 1e-4 and -1e-4 <= q.y <= 1 + 1e-4)
                area += abs(sum(a.x * b.y - b.x * a.y for a, b in zip(pts, pts[1:] + pts[:1]))) / 2
        self.assertLess(area, 1.0)
        self.assertGreater(area, 0.3)

    def test_the_bake_holds_relief_and_depth_never_black(self):
        self.assertEqual(tuple(self.done.bake.size), (PX, PX))
        laid = self.done.laid
        self.assertGreater(laid.mean(), 0.3)
        ao = self.bake[..., 2][laid]
        self.assertGreaterEqual(ao.min(), finish.AO_FLOOR - 0.02)
        self.assertLess(ao.min(), 0.9)
        self.assertGreater(ao.max(), 0.95)
        # Tangent-space relief in red and green: flat is 0.5; the detail plate's bevels tilt it.
        tilt = np.abs(self.bake[..., :2][laid] - 0.5).max(axis=-1)
        self.assertLess(np.median(tilt), 0.05)
        self.assertGreater(tilt.max(), 0.15)

    def test_the_review_materials_read_the_bake(self):
        m = self.body.data.materials[0]
        self.assertTrue(any(n.type == "TEX_IMAGE" and n.image == self.done.bake for n in m.node_tree.nodes))

    def test_surfaces_repeat_by_the_metre_without_stretching(self):
        # The 1 m wide alu block's top: its UVs span 1 m over the brushed layer's repeat on both axes.
        bm = bmesh.new()
        bm.from_mesh(self.body.data)
        uv = bm.loops.layers.uv["tile"]
        mat = {i: look.key_of(m.name) for i, m in enumerate(self.body.data.materials)}
        tops = [f for f in bm.faces if f.normal.z > 0.99 and mat[f.material_index] == "alu" and f.calc_area() > 0.15]
        self.assertTrue(tops)
        span = look.SURFACES[layer("brushed")].metres
        f = max(tops, key=lambda f: f.calc_area())
        us = [l[uv].uv.x for l in f.loops]
        vs = [l[uv].uv.y for l in f.loops]
        xs = [l.vert.co.x for l in f.loops]
        ys = [l.vert.co.y for l in f.loops]
        self.assertAlmostEqual((max(us) - min(us)) * span, max(xs) - min(xs), delta=0.02)
        self.assertAlmostEqual((max(vs) - min(vs)) * span, max(ys) - min(ys), delta=0.02)
        bm.free()

    def test_the_game_model_has_one_shared_material_and_its_bake(self):
        out = os.path.join(tempfile.mkdtemp(), "t.glb")
        export_glb(self.k, out)
        doc = glb_json(out)
        self.assertEqual([m["name"] for m in doc["materials"]], ["surface"])
        self.assertEqual(doc["materials"][0]["normalTexture"]["texCoord"], 1)
        self.assertEqual(len(doc["images"]), 1)
        self.assertNotIn("detail", " ".join(n.get("name", "") for n in doc["nodes"]))
        self.assertIn("yaw", [n.get("name") for n in doc["nodes"]])
        self.assertEqual([a["name"] for a in doc["animations"]], ["idle"])
        for mesh in doc["meshes"]:
            for p in mesh["primitives"]:
                self.assertEqual(sorted(p["attributes"]), ["NORMAL", "POSITION", "TEXCOORD_0", "TEXCOORD_1", "_MAT", "_SURF"])


class FlatBakeTest(unittest.TestCase):
    def test_a_surfaces_own_relief_is_not_baked_twice(self):
        # The shared surface already lays its relief (rivets, plates) by the metre; the bake holds only the shape's.
        fresh()
        k = Kit("crystal_storage")
        k.box((1.6, 1.6, 0.6), at=(0, 0, 0), mat="tread")
        with k.detail():
            # Details, too, are baked plain (and more than one is baked at all).
            k.box((0.2, 0.2, 0.03), at=(0.5, 0.5, 0.6), mat="tread")
            k.box((0.2, 0.2, 0.03), at=(-0.5, 0.5, 0.6), mat="tread")
        done = finish.finish(k, bake_px=64)
        tilt = np.abs(texels(done.bake)[..., :2][done.laid] - 0.5).max(axis=-1)
        self.assertLess(np.percentile(tilt, 90), 0.03)
