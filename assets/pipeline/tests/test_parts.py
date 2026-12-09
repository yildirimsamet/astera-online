import math
import unittest

import bpy

from astera_pipe.parts import Kit
from helpers import fresh


class PartsTest(unittest.TestCase):
    def setUp(self):
        fresh()
        self.k = Kit("command_center")

    def test_a_box_is_bevelled_and_painted_from_the_library(self):
        o = self.k.box((1, 2, 0.5), at=(0, 0, 0), mat="alu")
        bevel = next(m for m in o.modifiers if m.type == "BEVEL")
        self.assertGreater(bevel.width, 0)
        self.assertTrue(any(m.type == "WEIGHTED_NORMAL" for m in o.modifiers))
        self.assertEqual(o.data.materials[0].name, "alu")
        self.assertAlmostEqual(o.dimensions.z, 0.5, places=3)
        self.assertAlmostEqual(min((o.matrix_world @ v.co).z for v in o.data.vertices), 0, places=4)

    def test_group_materials_take_the_buildings_colour(self):
        o = self.k.box((1, 1, 1), at=(0, 0, 0), mat="paint")
        self.assertEqual(o.data.materials[0].name, "paint.core")

    def test_parts_stand_under_their_moving_node(self):
        yaw = self.k.node("yaw", at=(0, 0, 1))
        o = self.k.cyl(0.3, 0.4, at=(0, 0, 0), mat="steel", parent=yaw)
        self.assertIs(o.parent, yaw)
        self.assertAlmostEqual((o.matrix_world @ o.data.vertices[0].co).z >= 1 - 1e-4, True)

    def test_the_pad_fills_the_footprint_inside_its_margin(self):
        pad = self.k.pad(4)
        xs = [(pad.matrix_world @ v.co).x for v in pad.data.vertices]
        self.assertAlmostEqual(max(xs), 2 - self.k.MARGIN, places=3)
        self.assertAlmostEqual(min(xs), -(2 - self.k.MARGIN), places=3)

    def test_panelled_faces_carry_seams(self):
        plain = self.k.box((1, 1, 1), at=(0, 0, 0), mat="alu")
        panels = self.k.box((1, 1, 1), at=(2, 0, 0), mat="alu", panels=(2, 2))
        self.assertGreater(len(panels.data.polygons), len(plain.data.polygons) + 8)

    def test_a_prism_has_its_sides_and_a_dome_closes(self):
        p = self.k.prism(8, 1.0, 0.5, at=(0, 0, 0), mat="gunmetal")
        self.assertEqual(sum(1 for f in p.data.polygons if abs(f.normal.z) < 0.01), 8)
        d = self.k.dome(0.8, 0.5, at=(0, 0, 0.5), mat="glass")
        self.assertAlmostEqual(d.dimensions.z, 0.5, places=2)

    def test_a_pipe_follows_its_points(self):
        pipe = self.k.pipe([(0, 0, 0.2), (1, 0, 0.2), (1, 1, 0.6)], 0.05, mat="steel")
        self.assertEqual(pipe.type, "MESH")
        # Flat caps at the ends; the bend at (1, 0) bulges one radius past x = 1.
        self.assertAlmostEqual(pipe.dimensions.x, 1.05, delta=0.01)
        self.assertAlmostEqual(pipe.dimensions.z, 0.4 + 0.1, delta=0.02)

    def test_a_spin_clip_loops_whole_turns(self):
        dish = self.k.node("dish", at=(0, 0, 2))
        self.k.spin(dish, "idle", seconds=8)
        track = dish.animation_data.nla_tracks["idle"]
        self.assertEqual(track.strips[0].name, "idle")
        start, end = track.strips[0].frame_start, track.strips[0].frame_end
        self.assertAlmostEqual((end - start) / bpy.context.scene.render.fps, 8, places=3)
        bpy.context.scene.frame_set(int(start))
        a = dish.rotation_euler.z
        bpy.context.scene.frame_set(int(end))
        self.assertAlmostEqual(abs(dish.rotation_euler.z - a), 2 * math.pi, places=3)
