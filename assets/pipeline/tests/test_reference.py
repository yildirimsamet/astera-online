import math
import os
import tempfile
import unittest

import numpy as np

from astera_pipe import look, reference
from astera_pipe.parts import Kit
from helpers import fresh

NO_REFERENCE = {"energy_wall", "thorn", "intercept_ramp", "arc_pylon", "capsule_lab", "probe_battery", "repair_yard"}


def grey_with(blobs: list[tuple[int, int, int, int]], w: int = 200, h: int = 100) -> np.ndarray:
    """A flat grey picture with dark rectangles (x0, y0, x1, y1), each with a grey hole in it."""
    rgb = np.full((h, w, 3), 194.0)
    for x0, y0, x1, y1 in blobs:
        rgb[y0:y1, x0:x1] = (40, 50, 60)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        rgb[cy - 2:cy + 2, cx - 2:cx + 2] = 194.0
    return rgb


class ReferenceTest(unittest.TestCase):
    def test_every_building_with_a_picture_is_mapped(self):
        every = {b for g in look.GROUPS.values() for b in g.members}
        self.assertEqual(set(reference.REFS) | NO_REFERENCE, every)
        self.assertFalse(set(reference.REFS) & NO_REFERENCE)

    def test_buildings_are_cut_out_left_to_right_whole(self):
        rgb = grey_with([(120, 20, 180, 80), (10, 30, 60, 90)])
        found = reference.blobs(reference.object_mask(rgb), min_area=100)
        self.assertEqual(len(found), 2)
        first, second = found
        self.assertTrue(first[60, 35])          # the left one first, its hole filled
        self.assertFalse(first[50, 150])
        self.assertTrue(second[50, 150])

    def test_the_ground_grey_is_read_from_the_pictures_border(self):
        # Pictures differ in their flat grey (the modeling sheet is lighter than the group pictures).
        rgb = grey_with([(60, 20, 140, 80)])
        rgb[rgb == 194.0] = 218.0
        found = reference.blobs(reference.object_mask(rgb), min_area=100)
        self.assertEqual(len(found), 1)
        self.assertTrue(found[0][25, 100])
        self.assertFalse(found[0][10, 100])

    def test_a_sheet_is_read_inside_its_main_panel(self):
        # The Command Center's modeling sheet (owner 2026-12-10): the main view sits inside a framed panel.
        name, place, box = reference.REFS["command_center"]
        self.assertEqual(name, "ref-core-sheet.jpg")
        self.assertIsNotNone(box)
        x0, y0, x1, y1 = box
        self.assertLess(x1, 1400)
        self.assertGreater(y1 - y0, 1000)

    def test_overlap_score(self):
        a = np.zeros((10, 10), bool)
        a[2:6, 2:6] = True
        self.assertAlmostEqual(reference.iou(a, a), 1.0)
        self.assertAlmostEqual(reference.iou(a, ~a), 0.0)

    def test_the_pictures_camera_is_found_from_its_pad(self):
        # Draw a 4-tile pad with a known orthographic camera, then recover that camera from its corners alone.
        fresh()
        k = Kit("command_center")
        k.pad(4, height=0.14)
        truth = reference.Fit(yaw=math.radians(40), elev=math.radians(33), scale=80.0, u0=260.0, v0=200.0, residual=0)
        out = os.path.join(tempfile.mkdtemp(), "pad.png")
        mask = reference.silhouette(k, truth, (520, 360), out)
        fit = reference.fit_camera(reference.pad_corners(mask), half=2 - Kit.MARGIN)
        self.assertAlmostEqual(math.degrees(fit.yaw), 40, delta=2.0)
        self.assertAlmostEqual(math.degrees(fit.elev), 33, delta=2.5)
        self.assertAlmostEqual(fit.scale, 80, delta=4)
        again = reference.silhouette(k, fit, (520, 360), out)
        self.assertGreater(reference.iou(mask, again), 0.93)


if __name__ == "__main__":
    unittest.main()
