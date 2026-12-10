import json
import os
import struct
import tempfile
import unittest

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


def glb_json(path: str) -> dict:
    with open(path, "rb") as f:
        data = f.read()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + length])


def layer(name: str) -> int:
    return [s.name for s in look.SURFACES].index(name)


class FinishTest(unittest.TestCase):
    def setUp(self):
        fresh()
        self.k = Kit("crystal_storage")
        tiny(self.k)
        self.done = finish.finish(self.k)
        self.body = next(o for o in self.done.meshes if o.parent.name == "crystal_storage")
        self.head = next(o for o in self.done.meshes if o.parent.name == "yaw")

    def corners(self, obj, attr):
        a = obj.data.attributes[attr].data
        return [(p, [tuple(a[i].color if hasattr(a[i], "color") else a[i].vector) for i in p.loop_indices])
                for p in obj.data.polygons]

    def test_one_mesh_per_moving_part(self):
        self.assertEqual(len(self.done.meshes), 2)
        self.assertEqual({o.parent.name for o in self.done.meshes}, {"crystal_storage", "yaw"})
        for o in self.done.meshes:
            self.assertFalse(o.modifiers)

    def ao(self, obj):
        """Each corner's baked depth: `_SURF` carries tint × ao (a light keeps its tint: lights are not shaded)."""
        out = []
        for p, corners in self.corners(obj, "_SURF"):
            m = look.material(look.key_of(obj.data.materials[p.material_index].name), "crystal")
            out += [(m, c[0] / m.base[0], c) for c in corners]
        return out

    def test_each_face_carries_its_surface_tint_and_finish(self):
        # The game draws every building with one shared material; what a face is made of rides on its corners.
        for m, depth, c in self.ao(self.body):
            self.assertAlmostEqual(c[3], layer(m.surface), delta=1e-4)
            for got, want in zip(c[:3], m.base):
                self.assertAlmostEqual(got, want * depth, delta=1e-4)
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

    def test_shading_depth_is_baked_and_never_black(self):
        depth = [d for m, d, _ in self.ao(self.body) if m.emission == 0]
        self.assertGreaterEqual(min(depth), finish.AO_FLOOR - 1e-3)
        self.assertLess(min(depth), 0.95)
        self.assertGreaterEqual(max(depth), 0.95)
        lights = [d for m, d, _ in self.ao(self.head) if m.emission > 0]
        self.assertTrue(lights)
        for d in lights:
            self.assertAlmostEqual(d, 1.0, delta=1e-4)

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

    def test_the_game_model_has_one_shared_material_and_no_images(self):
        out = os.path.join(tempfile.mkdtemp(), "t.glb")
        export_glb(self.k, out)
        doc = glb_json(out)
        self.assertEqual([m["name"] for m in doc["materials"]], ["surface"])
        self.assertFalse(doc.get("images"))
        self.assertIn("yaw", [n.get("name") for n in doc["nodes"]])
        self.assertEqual([a["name"] for a in doc["animations"]], ["idle"])
        for mesh in doc["meshes"]:
            for p in mesh["primitives"]:
                self.assertEqual(sorted(p["attributes"]), ["NORMAL", "POSITION", "TEXCOORD_0", "_MAT", "_SURF"])
