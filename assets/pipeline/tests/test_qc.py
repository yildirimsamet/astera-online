import unittest

from astera_pipe import look, qc
from astera_pipe.parts import Kit
from helpers import fresh


class QcTest(unittest.TestCase):
    def setUp(self):
        fresh()
        self.k = Kit("bastion")

    def spec(self, **over):
        s = dict(qc.SPECS["bastion"])
        s.update(over)
        return s

    def test_a_good_turret_passes(self):
        self.k.pad(3)
        self.k.box((2, 2, 0.8), at=(0, 0, 0.12), mat="paint")
        self.k.box((1.6, 1.6, 0.2), at=(0, 0, 0.92), mat="alu")
        yaw = self.k.node("yaw", at=(0, 0, 1.2))
        self.k.box((0.8, 0.8, 0.5), at=(0, 0, 0), mat="gunmetal", parent=yaw)
        pitch = self.k.node("pitch", at=(0, 0, 0.3), parent=yaw)
        self.k.cyl(0.08, 1.0, at=(0.4, 0, 0), mat="steel", parent=pitch, axis="X")
        self.k.node("muzzle", at=(1.4, 0, 0), parent=pitch)
        self.k.box((0.3, 0.05, 0.05), at=(0, 0.42, 0.3), mat="red", parent=yaw)
        self.k.spin(yaw, "idle", seconds=12)
        self.k.recoil(pitch, "fire")
        report = qc.audit(self.k)
        self.assertEqual(qc.gate(report, self.spec()), [])

    def test_a_model_past_its_footprint_fails(self):
        self.k.box((3.4, 1, 1), at=(0, 0, 0), mat="alu")
        fails = qc.gate(qc.audit(self.k), self.spec())
        self.assertTrue(any("footprint" in f for f in fails), fails)

    def test_missing_clips_and_pivots_fail(self):
        self.k.box((1, 1, 1), at=(0, 0, 0), mat="alu")
        fails = qc.gate(qc.audit(self.k), self.spec())
        self.assertTrue(any("clip fire" in f for f in fails), fails)
        self.assertTrue(any("node yaw" in f for f in fails), fails)

    def test_too_many_triangles_fail(self):
        self.k.box((1, 1, 1), at=(0, 0, 0), mat="alu")
        fails = qc.gate(qc.audit(self.k), self.spec(tris=10))
        self.assertTrue(any("triangles" in f for f in fails), fails)

    def test_a_dark_model_fails(self):
        # Art direction: a dark gunmetal-only body is what the owner rejected (2026-12-09).
        self.k.box((2, 2, 1.5), at=(0, 0, 0), mat="graphite")
        fails = qc.gate(qc.audit(self.k), self.spec())
        self.assertTrue(any("too dark" in f for f in fails), fails)

    def test_a_model_wrapped_in_light_fails(self):
        self.k.box((2, 2, 1.5), at=(0, 0, 0), mat="cyan")
        fails = qc.gate(qc.audit(self.k), self.spec())
        self.assertTrue(any("emissive" in f for f in fails), fails)

    def test_detail_parts_cost_no_triangles(self):
        # They only feed the bake (finish.py): the game never draws them.
        self.k.box((1, 1, 1), at=(0, 0, 0), mat="alu")
        before = qc.audit(self.k)["tris"]
        with self.k.detail():
            self.k.box((0.5, 0.5, 0.05), at=(0, 0, 1), mat="steel")
        self.assertEqual(qc.audit(self.k)["tris"], before)

    def test_glass_is_a_window_not_a_light(self):
        # Owner 2026-12-10 (the dome reference): glass reflects with a faint inner light; only lights count as glow.
        self.k.box((2, 2, 1.5), at=(0, 0, 0), mat="glass")
        report = qc.audit(self.k)
        self.assertEqual(report["glow"], 0.0)
        self.assertLess(look.MATERIALS["glass"].emission, 1.0)

    def test_a_model_without_its_identity_colour_fails(self):
        self.k.box((2, 2, 1.5), at=(0, 0, 0), mat="alu")
        fails = qc.gate(qc.audit(self.k), self.spec())
        self.assertTrue(any("identity" in f for f in fails), fails)
