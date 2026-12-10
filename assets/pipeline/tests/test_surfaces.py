import json
import os
import tempfile
import unittest

import bpy
import numpy as np

from astera_pipe import look, surfaces


def stack(path: str) -> np.ndarray:
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1]  # top row first, as a browser decodes it


@unittest.skipUnless(os.path.isdir(surfaces.LIBRARY), "the game-assets library is not on this machine")
class SurfacesTest(unittest.TestCase):
    """Owner 2026-12-10: the base is drawn from one shared set of photographed metal surfaces (ambientCG, FreePBR),
    every building tints them; one array of layers serves all buildings."""

    @classmethod
    def setUpClass(cls):
        cls.out = tempfile.mkdtemp()
        cls.web = tempfile.mkdtemp()
        cls.meta = surfaces.build(cls.out, cls.web, size=32)

    def test_every_material_draws_on_a_known_layer(self):
        names = [s.name for s in look.SURFACES]
        self.assertEqual(len(names), len(set(names)))
        for key, m in look.MATERIALS.items():
            self.assertIn(m.surface, names, key)

    def test_the_game_gets_both_stacks_and_their_order(self):
        meta = json.load(open(os.path.join(self.web, "surfaces.json")))
        self.assertEqual(meta["layers"], [s.name for s in look.SURFACES])
        self.assertEqual(meta["size"], 32)
        for k in ("edgeLight", "edgeMix", "roughDetail", "roughEdge"):
            self.assertIn(k, meta["shade"])
        n = len(look.SURFACES)
        for name in ("detail.webp", "normal.webp"):
            a = stack(os.path.join(self.web, name))
            self.assertEqual(a.shape[:2], (32 * n, 32), name)

    def test_a_layer_keeps_its_pattern_but_not_its_colour(self):
        # Detail is light and dark around 0.5 (×2 in the shader = the tint as given), so a tint sets the colour.
        a = stack(os.path.join(self.web, "detail.webp"))
        for i, s in enumerate(look.SURFACES):
            layer = a[i * 32:(i + 1) * 32]
            self.assertLess(float(np.abs(layer[..., 0] - layer[..., 1]).max()), 0.05, s.name)
            if s.name != "hazard":
                self.assertAlmostEqual(float(layer[..., 0].mean()), 0.5, delta=0.06, msg=s.name)
        plates = a[[s.name for s in look.SURFACES].index("plates") * 32:][:32, :, 0]
        self.assertGreater(float(plates.std()), 0.01)

    def test_normals_point_out_of_the_surface(self):
        a = stack(os.path.join(self.web, "normal.webp"))
        z = a[..., 2] * 2 - 1
        self.assertGreater(float(z.mean()), 0.8)

    def test_blender_gets_each_layer_on_its_own(self):
        for s in look.SURFACES:
            for kind in ("detail", "normal"):
                self.assertTrue(os.path.isfile(os.path.join(self.out, f"{s.name}_{kind}.webp")), (s.name, kind))
