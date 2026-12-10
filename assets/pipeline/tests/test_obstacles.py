"""The base's debris (owner 2026-12-11: scrap, a ship's wreck… as library models): a library model is joined, sized to
its tiles less EDGE across, centred, and stood on the ground, sunk by its share of its height."""
import unittest

import bpy
import numpy as np

from astera_pipe import obstacles


def _box(name: str, lo: tuple[float, float, float], hi: tuple[float, float, float]) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = [(h - l) / 2 for l, h in zip(lo, hi)]
    obj.location = [(h + l) / 2 for l, h in zip(lo, hi)]
    return obj


def _points(obj: bpy.types.Object) -> np.ndarray:
    return np.array([tuple(obj.matrix_world @ v.co) for v in obj.data.vertices])


class FitTest(unittest.TestCase):
    def setUp(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)

    def test_parts_become_one_sized_centred_and_on_the_ground(self):
        _box("a", (10, 10, 5), (30, 20, 9))
        _box("b", (10, 20, 5), (14, 50, 7))
        obj = obstacles.fit(obstacles.joined(), tiles=2, sink=0.0)
        pts = _points(obj)
        self.assertEqual(len([o for o in bpy.context.scene.objects if o.type == "MESH"]), 1)
        self.assertAlmostEqual(float(max(np.ptp(pts[:, 0]), np.ptp(pts[:, 1]))), 2 - obstacles.EDGE, places=4)
        self.assertAlmostEqual(float(pts[:, 0].min() + pts[:, 0].max()), 0.0, places=4)
        self.assertAlmostEqual(float(pts[:, 1].min() + pts[:, 1].max()), 0.0, places=4)
        self.assertAlmostEqual(float(pts[:, 2].min()), 0.0, places=4)

    def test_a_rock_sinks_by_its_share_of_its_height(self):
        _box("rock", (-1, -1, 0), (1, 1, 2))
        pts = _points(obstacles.fit(obstacles.joined(), tiles=3, sink=0.25))
        tall = float(np.ptp(pts[:, 2]))
        self.assertAlmostEqual(float(pts[:, 2].min()), -0.25 * tall, places=4)


class TintTest(unittest.TestCase):
    def test_the_colour_map_is_tinted_and_the_library_file_is_left_alone(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        import os
        import tempfile
        src = os.path.join(tempfile.mkdtemp(), "atlas.png")
        img = bpy.data.images.new("atlas", 4, 4)
        img.pixels.foreach_set(np.full(64, 0.8, np.float32))
        img.filepath_raw = src
        img.file_format = "PNG"
        img.save()
        base = np.array(bpy.data.images.load(src, check_existing=False).pixels[:]).reshape(-1, 4)[:, :3]
        tinted = obstacles.tinted(src, (0.5, 1.0, 0.25))
        px = np.array(tinted.pixels[:]).reshape(-1, 4)
        self.assertTrue(np.allclose(px[:, :3], base * (0.5, 1.0, 0.25), atol=0.01))
        self.assertNotEqual(os.path.abspath(bpy.path.abspath(tinted.filepath)), os.path.abspath(src))
        back = np.array(bpy.data.images.load(src, check_existing=False).pixels[:]).reshape(-1, 4)
        self.assertTrue(np.allclose(back[:, :3], base, atol=0.01))
