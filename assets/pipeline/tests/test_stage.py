import os
import tempfile
import unittest

import bpy

from astera_pipe import finish, stage
from astera_pipe.parts import Kit
from helpers import fresh
from test_finish import tiny


class StageTest(unittest.TestCase):
    def test_every_review_picture_is_rendered_at_its_size(self):
        fresh()
        k = Kit("command_center")
        tiny(k)
        finish.finish(k)
        out = tempfile.mkdtemp()
        shots = stage.render_all(k, out, tiles=2, beauty_px=256)
        self.assertEqual(set(shots), {"beauty", "clay", "wire", "game_far", "game_near", "silhouette"})
        for name, path in shots.items():
            self.assertTrue(os.path.getsize(path) > 0, name)
        img = bpy.data.images.load(shots["game_far"])
        # Phone scale: a tile is 28 device px at the opening zoom (350 css px / 25 tiles × DPR 2).
        self.assertEqual(tuple(img.size), (stage.FAR_PX, stage.FAR_PX))
        sil = bpy.data.images.load(shots["silhouette"])
        px = list(sil.pixels)
        dark = sum(1 for i in range(0, len(px), 4) if px[i] < 0.1)
        self.assertGreater(dark, 50)
        self.assertLess(dark, len(px) // 4 // 2)

    def test_the_game_camera_looks_down_55_degrees_from_the_front_right(self):
        fresh()
        cam = stage.game_camera(4)
        d = cam.matrix_world.to_3x3() @ __import__("mathutils").Vector((0, 0, -1))
        self.assertAlmostEqual(d.z, -0.819, places=2)
        self.assertLess(d.x, 0)
        self.assertGreater(d.y, 0)
