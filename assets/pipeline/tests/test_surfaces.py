import dataclasses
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


@unittest.skipUnless(os.path.isdir(surfaces.LIBRARY), "the game-assets library is not on this machine")
class SurfaceLabTest(unittest.TestCase):
    """Owner 2026-12-10: a panel to try every surface in the library on a model, and its colours and shine. The lab
    gets each shipped layer as the game draws it and every library surface as photographed, and the table of
    materials it starts from."""

    @classmethod
    def setUpClass(cls):
        cls.out = tempfile.mkdtemp()
        cls.meta = surfaces.lab(cls.out, size=16)

    def test_every_shipped_layer_and_every_library_surface_is_a_choice(self):
        ids = [c["id"] for c in self.meta["candidates"]]
        self.assertEqual(len(ids), len(set(ids)))
        for s in look.SURFACES:
            self.assertIn(f"layer:{s.name}", ids)
        library = [f for f in os.listdir(surfaces.LIBRARY)
                   if surfaces._find(os.path.join(surfaces.LIBRARY, f), "color", "albedo")]
        for folder in library:
            self.assertIn(f"lib:{folder}", ids)
        for c in self.meta["candidates"]:
            for kind in ("detail", "normal"):
                a = stack(os.path.join(self.out, c[kind]))
                self.assertEqual(a.shape[:2], (16, 16), c["id"])

    def test_a_shipped_layer_comes_raw_so_the_panel_owns_its_contrast_and_bump(self):
        plates = next(x for x in look.SURFACES if x.name == "plates")
        raw = surfaces._photo(dataclasses.replace(plates, contrast=1.0, bump=1.0), 16)
        shipped = surfaces._photo(plates, 16)
        # Contrast and bump spread the picture's values: the lab's must spread like the raw photo's, not the shipped.
        def spread(a: np.ndarray, name: str) -> float:  # saved and read back as the lab's are
            path = os.path.join(self.out, name)
            surfaces._save(a, path, 92)
            return float(stack(path)[..., 0].std())

        for i, kind in enumerate(("detail", "normal")):
            got = float(stack(os.path.join(self.out, f"layer-plates_{kind}.webp"))[..., 0].std())
            want, shipped_spread = spread(raw[i], f"raw-{kind}.webp"), spread(shipped[i], f"shipped-{kind}.webp")
            self.assertLess(abs(got - want), abs(got - shipped_spread), kind)

    def test_the_lab_starts_from_the_shipped_table(self):
        meta = json.load(open(os.path.join(self.out, "lab.json")))
        self.assertEqual(meta["size"], 16)
        brushed = meta["layers"]["brushed"]
        s = next(x for x in look.SURFACES if x.name == "brushed")
        self.assertEqual((brushed["metres"], brushed["contrast"], brushed["bump"]), (s.metres, s.contrast, s.bump))
        self.assertEqual(meta["order"], [x.name for x in look.SURFACES])
        alu = meta["materials"]["alloy"]["alu"]
        self.assertEqual(alu["surface"], look.MATERIALS["alu"].surface)
        self.assertAlmostEqual(alu["metallic"], look.MATERIALS["alu"].metallic)
        paint = meta["materials"]["alloy"]["paint"]
        self.assertEqual(paint["tint"], list(look.material("paint", "alloy").base))
        self.assertEqual(meta["groups"]["alloy_refinery"], "alloy")
        self.assertIn("command_center", meta["models"])
        self.assertEqual(meta["groupKeys"], list(look.GROUP_KEYS))
