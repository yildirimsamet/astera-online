import unittest

from astera_pipe import look

# The game's model list (apps/web/src/v2base/buildingModels.generated.ts), every building the pipeline must own.
GAME_BUILDINGS = """ALLOY_REFINERY ALLOY_STORAGE ARC_PYLON BASTION BUILDER_DOCK CAPSULE_LAB CLAN_HANGAR COMMAND_CENTER
CRYSTAL_EXTRACTOR CRYSTAL_STORAGE DEUTERIUM_DRILL DEUTERIUM_STORAGE EMP_TRAP ENERGY_WALL FLEET_HANGAR HARPOON
INTERCEPT_RAMP LAUNCH_PAD MINING_DOCK MORTAR PLASMA_MINE PROBE_BATTERY PULSE_SPRING RADAR_STATION REPAIR_YARD
RESEARCH_LAB SHIPYARD THORN WEAPONS_WORKSHOP""".split()


class LookTest(unittest.TestCase):
    def test_every_building_has_a_group(self):
        for b in GAME_BUILDINGS:
            self.assertIn(look.group_of(b.lower()), look.GROUPS, b)

    def test_groups_read_apart_from_far(self):
        # Owner 2026-12-09: one coherent base, but no two groups in one colour; a building is known by eye from far.
        names = list(look.GROUPS)
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                d = look.delta_e(look.GROUPS[a].paint, look.GROUPS[b].paint)
                self.assertGreaterEqual(d, 25, f"{a} vs {b}: ΔE {d:.1f}")

    def test_resource_groups_wear_their_resources_colour(self):
        # Owner 2026-12-10: a resource's buildings are painted in the colour the game gives that resource
        # (tokens.css --gk-crystal ice blue, --gk-alloy copper, --color-deuterium lime): hue in degrees.
        import colorsys
        hue = lambda c: colorsys.rgb_to_hsv(*look.to_srgb(c))[0] * 360
        self.assertTrue(185 <= hue(look.GROUPS["crystal"].paint) <= 215)
        self.assertTrue(15 <= hue(look.GROUPS["alloy"].paint) <= 35)
        self.assertTrue(80 <= hue(look.GROUPS["deuterium"].paint) <= 110)

    def test_army_is_not_a_second_green(self):
        # Owner 2026-12-10: olive army read as deuterium's green in the reference set; army takes teal.
        import colorsys
        hue = lambda c: colorsys.rgb_to_hsv(*look.to_srgb(c))[0] * 360
        self.assertGreater(abs(hue(look.GROUPS["army"].paint) - hue(look.GROUPS["deuterium"].paint)), 60)

    def test_nothing_is_too_dark(self):
        # Art direction: avoid excessively dark bodies; only recesses and glass (a window reads by what it mirrors,
        # dark like the reference dome, owner 2026-12-10) may go darker, never below 0.04 linear.
        for name, m in look.MATERIALS.items():
            floor = 0.04 if name in ("recess", "glass") else 0.06
            self.assertGreaterEqual(look.luminance(m.base), floor, name)
        for g in look.GROUPS.values():
            self.assertGreaterEqual(look.luminance(g.paint), 0.06)

    def test_metals_and_paints_answer_light_differently(self):
        alu, gun, graphite, ceramic = (look.MATERIALS[n] for n in ("alu", "gunmetal", "graphite", "ceramic"))
        # Owner 2026-12-10 "parlak titanyum": the metal is real metal, lit by the game's studio (look.MATERIALS).
        self.assertGreaterEqual(alu.metallic, 0.9)
        self.assertGreaterEqual(gun.metallic, 0.8)
        self.assertLess(graphite.metallic, 0.4)
        self.assertLess(ceramic.metallic, 0.2)
        self.assertGreater(graphite.roughness - alu.roughness, 0.2)
        self.assertGreater(look.luminance(alu.base) / look.luminance(gun.base), 3)

    def test_a_groups_materials_are_resolved(self):
        m = look.material("paint", "crystal")
        self.assertEqual(m.base, look.GROUPS["crystal"].paint)
        self.assertGreater(look.material("accent", "crystal").emission, 0)
        self.assertEqual(look.material("alu", "crystal"), look.MATERIALS["alu"])
