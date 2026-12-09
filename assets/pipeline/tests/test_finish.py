import os
import struct
import json
import tempfile
import unittest

import bpy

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


class FinishTest(unittest.TestCase):
    def setUp(self):
        fresh()
        self.k = Kit("crystal_storage")
        tiny(self.k)
        self.done = finish.finish(self.k)

    def test_one_mesh_per_moving_part_with_one_material(self):
        meshes = [o for o in self.k.root_objects() if o.type == "MESH"]
        owners = {o.parent.name if o.parent else None for o in meshes}
        self.assertEqual(len(meshes), 2)
        self.assertEqual(owners, {"crystal_storage", "yaw"})
        for o in meshes:
            self.assertEqual([m.name for m in o.data.materials], ["palette.crystal_storage"])
            self.assertFalse(o.modifiers)

    def test_each_face_reads_its_materials_cell(self):
        body = next(o for o in self.k.root_objects() if o.type == "MESH" and o.parent.name == "crystal_storage")
        base = self.done.palette.base
        uv = body.data.uv_layers.active.data
        for poly in body.data.polygons:
            us = {(round(uv[i].uv.x, 5), round(uv[i].uv.y, 5)) for i in poly.loop_indices}
            self.assertEqual(len(us), 1)
        # The pad's gunmetal is somewhere in the colour map, as sRGB.
        want = look.to_srgb(look.MATERIALS["gunmetal"].base)
        cells = self.done.palette.cells
        x, y = cells["gunmetal"]
        px = self.done.palette.pixel(base, x, y)
        for a, b in zip(px, want):
            self.assertAlmostEqual(a, b, delta=0.01)

    def test_shading_depth_is_baked_and_never_black(self):
        body = next(o for o in self.k.root_objects() if o.type == "MESH" and o.parent.name == "crystal_storage")
        ao = body.data.color_attributes["ao"]
        values = [d.color[0] for d in ao.data]
        self.assertGreaterEqual(min(values), finish.AO_FLOOR - 1e-3)
        self.assertLess(min(values), 0.95)
        self.assertGreaterEqual(max(values), 0.95)

    def test_the_game_model_keeps_names_clips_and_one_material(self):
        out = os.path.join(tempfile.mkdtemp(), "t.glb")
        export_glb(self.k, out)
        doc = glb_json(out)
        self.assertEqual(len(doc["materials"]), 1)
        self.assertIn("yaw", [n.get("name") for n in doc["nodes"]])
        self.assertEqual([a["name"] for a in doc["animations"]], ["idle"])
        for mesh in doc["meshes"]:
            for p in mesh["primitives"]:
                self.assertIn("COLOR_0", p["attributes"])
                self.assertIn("TEXCOORD_0", p["attributes"])
        mat = doc["materials"][0]
        self.assertIn("baseColorTexture", mat["pbrMetallicRoughness"])
        self.assertIn("metallicRoughnessTexture", mat["pbrMetallicRoughness"])
        self.assertIn("emissiveTexture", mat)
        nearest = {s.get("magFilter") for s in doc.get("samplers", [])}
        self.assertEqual(nearest, {9728})
