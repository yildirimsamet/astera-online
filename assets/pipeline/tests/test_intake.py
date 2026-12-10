"""
Owner 2026-12-10: level-1 buildings come from an image-to-3D tool (Meshy / Tripo) as one textured mesh; the pipeline
repairs what the tool got wrong (one side flatter, one chimney smaller), polishes it razor-sharp and fits it to its tiles.
"""
import math
import os
import tempfile
import unittest

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

from astera_pipe import intake, qc
from helpers import fresh
from test_finish import glb_json


def _image(name: str, fill) -> bpy.types.Image:
    img = bpy.data.images.new(name, 32, 32, alpha=True)
    px = np.zeros((32, 32, 4), np.float32)
    fill(px)
    px[..., 3] = 1
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def _meshy_material() -> bpy.types.Material:
    """Wired as Meshy's glb comes into Blender: colour → Base Color, ORM (G roughness, B metal), a tangent normal map."""
    m = bpy.data.materials.new("Material_0")
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    def checker(px):
        px[..., :3] = 0.3
        px[::4, :, :3] = 0.7

    def orm(px):
        px[..., 0] = 1
        px[..., 1] = 0.6
        px[:, :16, 2] = 1.0   # left half metal, right half paint

    def flat(px):
        px[..., 0] = px[..., 1] = 0.5
        px[..., 2] = 1

    colour = nt.nodes.new("ShaderNodeTexImage")
    colour.image = _image("Image_0", checker)
    nt.links.new(colour.outputs["Color"], bsdf.inputs["Base Color"])
    orm_node = nt.nodes.new("ShaderNodeTexImage")
    orm_node.image = _image("Image_2", orm)
    orm_node.image.colorspace_settings.name = "Non-Color"
    split = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(orm_node.outputs["Color"], split.inputs["Color"])
    nt.links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(split.outputs["Blue"], bsdf.inputs["Metallic"])
    normal = nt.nodes.new("ShaderNodeTexImage")
    normal.image = _image("Image_1", flat)
    normal.image.colorspace_settings.name = "Non-Color"
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(normal.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def _boxes(name: str, boxes: list[tuple[tuple[float, float, float], tuple[float, float, float]]]) -> bpy.types.Object:
    """Boxes (min corner, max corner) as one mesh with split corners and a uv, as a generated model arrives."""
    bm = bmesh.new()
    for lo, hi in boxes:
        made = bmesh.ops.create_cube(bm, size=1.0)["verts"]
        for v in made:
            v.co.x = lo[0] if v.co.x < 0 else hi[0]
            v.co.y = lo[1] if v.co.y < 0 else hi[1]
            v.co.z = lo[2] if v.co.z < 0 else hi[2]
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co.x * 0.3 + 0.5, loop.vert.co.y * 0.3 + 0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(_meshy_material())
    return obj


def _export(obj: bpy.types.Object, parent_turn: bool = True) -> str:
    """Meshy hangs its mesh under a turned, scaled node; the glb keeps that."""
    if parent_turn:
        node = bpy.data.objects.new("Node_1", None)
        bpy.context.scene.collection.objects.link(node)
        node.matrix_world = Matrix.Rotation(math.radians(90), 4, "Z") @ Matrix.Scale(0.5, 4)
        obj.parent = node
    path = os.path.join(tempfile.mkdtemp(), "take.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="AUTO")
    return path


def _world(obj: bpy.types.Object) -> np.ndarray:
    return np.array([obj.matrix_world @ v.co for v in obj.data.vertices])


# A slab, a tower on its -x side only and a short chimney at +x: a lopsided generated building.
LOPSIDED = [((-1.0, -1.0, 0.0), (1.0, 1.0, 0.2)), ((-0.8, -0.3, 0.2), (-0.4, 0.3, 1.0)),
            ((0.4, 0.5, 0.2), (0.6, 0.7, 0.5)), ((-0.6, 0.5, 0.2), (-0.4, 0.7, 0.9))]


class LoadTest(unittest.TestCase):
    def test_one_welded_mesh_in_world_space_and_nothing_else(self):
        fresh()
        path = _export(_boxes("take", LOPSIDED))
        fresh()
        obj = intake.load(path)
        self.assertEqual([o.name for o in bpy.data.objects], [obj.name])
        self.assertEqual(obj.matrix_world, Matrix.Identity(4))
        self.assertEqual(len(obj.data.vertices), 8 * len(LOPSIDED))  # split corners welded
        pts = _world(obj)
        # The node's quarter turn and half scale are in the mesh now: the slab spans 1 m along x and y.
        self.assertAlmostEqual(pts[:, 0].max() - pts[:, 0].min(), 1.0, places=3)
        self.assertAlmostEqual(pts[:, 2].max(), 0.5, places=3)

    def test_finds_its_three_maps_by_what_they_drive(self):
        fresh()
        obj = _boxes("take", LOPSIDED[:1])
        maps = intake.maps(obj.data.materials[0])
        self.assertEqual({k: v.name for k, v in maps.items()}, {"albedo": "Image_0", "orm": "Image_2", "normal": "Image_1"})


class RepairTest(unittest.TestCase):
    def setUp(self):
        fresh()
        self.obj = _boxes("take", LOPSIDED)
        bm = bmesh.new()
        bm.from_mesh(self.obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(self.obj.data)
        bm.free()

    def test_mirror_keeps_one_side_and_copies_it_onto_the_other(self):
        before = _world(self.obj)
        kept = {tuple(np.round(p, 4)) for p in before if p[0] < -1e-4}
        intake.mirror(self.obj, intake.Mirror("x", -1))
        after = _world(self.obj)
        points = {tuple(np.round(p, 4)) for p in after}
        for p in points:
            self.assertIn((round(-p[0], 4) + 0.0, p[1], p[2]), {(x + 0.0, y, z) for x, y, z in points})
        self.assertTrue(kept <= points)
        # The short chimney on the +x side is gone; the tower stands on both sides now.
        self.assertAlmostEqual(after[after[:, 0] > 0.3][:, 2].max(), 1.0, places=4)
        self.assertFalse(any(abs(p[0] - 0.5) < 1e-4 and abs(p[2] - 0.5) < 1e-4 for p in after))

    def test_replace_puts_a_copy_of_one_part_where_a_wrong_one_stood(self):
        # The tall chimney at x -0.5 is copied onto the short one at x 0.5 (above the slab, z 0.2).
        intake.replace(self.obj, intake.Replace(source=(-0.65, -0.35, 0.45, 0.75), above=0.2, offset=(1.0, 0.0),
                                                target=(0.35, 0.65, 0.45, 0.75)))
        pts = _world(self.obj)
        right = pts[(pts[:, 0] > 0.35) & (pts[:, 0] < 0.65) & (pts[:, 1] > 0.45)]
        left = pts[(pts[:, 0] > -0.65) & (pts[:, 0] < -0.35) & (pts[:, 1] > 0.45)]
        self.assertAlmostEqual(right[:, 2].max(), 0.9, places=4)
        self.assertAlmostEqual(left[:, 2].max(), 0.9, places=4)
        self.assertFalse(any(abs(p[2] - 0.5) < 1e-4 for p in right))
        # The slab under it is untouched.
        self.assertAlmostEqual(pts[:, 0].max(), 1.0, places=4)


class PolishTest(unittest.TestCase):
    def test_hard_edges_read_hard_and_soft_curves_stay_soft(self):
        fresh()
        obj = _boxes("take", LOPSIDED[:1])
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.3, depth=0.5, location=(0, 0, 0.45))
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.join()
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(obj.data)
        bm.free()
        intake.polish(obj)
        me = obj.data
        normals = [me.corner_normals[i].vector for i in range(len(me.loops))]
        for p in me.polygons:
            if abs(p.normal.z) > 0.99 or max(abs(p.normal.x), abs(p.normal.y)) > 0.99:
                if p.center.z < 0.21:   # the slab: every corner points as its face
                    for i in p.loop_indices:
                        self.assertGreater(normals[i].dot(p.normal), 0.999)
        side = [p for p in me.polygons if abs(p.normal.z) < 0.01 and p.center.z > 0.25]
        shared = {}
        for p in side:
            for i in p.loop_indices:
                shared.setdefault(me.loops[i].vertex_index, []).append(normals[i])
        smooth = [vs for vs in shared.values() if len(vs) >= 2]
        self.assertTrue(smooth)
        for vs in smooth:
            self.assertGreater(min(vs[0].dot(v) for v in vs), 0.999)  # one normal per corner around the curve

    def test_the_colour_gets_crisper_and_the_metal_glossier(self):
        fresh()
        obj = _boxes("take", LOPSIDED[:1])
        maps = intake.maps(obj.data.materials[0])
        colour = intake.texels(maps["albedo"])[..., 0].copy()
        rough = intake.texels(maps["orm"])[..., 1].copy()
        intake.polish(obj)
        sharper = intake.texels(maps["albedo"])[..., 0]
        self.assertGreater(np.abs(np.diff(sharper, axis=0)).mean(), np.abs(np.diff(colour, axis=0)).mean())
        after = intake.texels(maps["orm"])[..., 1]
        self.assertTrue(np.all(after[:, :16] < rough[:, :16]))      # metal: glossier
        self.assertTrue(np.allclose(after[:, 16:], rough[:, 16:]))  # paint: as it was


class FitTest(unittest.TestCase):
    def test_stands_on_the_ground_centred_and_as_wide_as_its_tiles(self):
        fresh()
        obj = _boxes("take", [((0.5, 0.2, 0.3), (2.5, 1.2, 0.8))])
        intake.fit(obj, 3)
        pts = _world(obj)
        self.assertAlmostEqual(max(np.ptp(pts[:, 0]), np.ptp(pts[:, 1])), 3 - intake.EDGE, places=4)
        self.assertAlmostEqual(pts[:, 0].min() + pts[:, 0].max(), 0.0, places=4)
        self.assertAlmostEqual(pts[:, 1].min() + pts[:, 1].max(), 0.0, places=4)
        self.assertAlmostEqual(pts[:, 2].min(), 0.0, places=4)


# A gun: a pad, a neck at x 0.3 it turns on, a head, and a barrel pointing -x past the pad's edge.
GUN = [((-1.0, -1.0, 0.0), (1.0, 1.0, 0.2)), ((0.1, -0.2, 0.2), (0.5, 0.2, 0.6)), ((-0.2, -0.4, 0.6), (0.8, 0.4, 0.9)),
       ((-1.4, -0.1, 0.7), (-0.2, 0.1, 0.8))]


def _gun_take() -> bpy.types.Object:
    fresh()
    path = _export(_boxes("take", GUN), parent_turn=False)
    fresh()
    return intake.take(path, intake.Take("gun.glb", head=intake.Head(above=0.4, facing="-x")), "bastion")


class PadFitTest(unittest.TestCase):
    def test_a_barrel_past_the_edge_does_not_move_or_shrink_the_pad(self):
        fresh()
        obj = _boxes("take", GUN)
        intake.fit(obj, 3)
        pts = _world(obj)
        pad = pts[pts[:, 2] < 0.05]
        self.assertAlmostEqual(np.ptp(pad[:, 0]), 3 - intake.EDGE, places=4)
        self.assertAlmostEqual(pad[:, 0].min() + pad[:, 0].max(), 0.0, places=4)
        self.assertAlmostEqual(pad[:, 1].min() + pad[:, 1].max(), 0.0, places=4)
        self.assertLess(pts[:, 0].min(), pad[:, 0].min() - 0.3)    # the barrel still reaches out
        self.assertEqual(intake.check(obj, "bastion"), [])          # and that is not "too wide"


class RectFitTest(unittest.TestCase):
    """A rectangular building (owner 2026-12-11: the Fleet Hangar on 4 × 3 tiles): its pad, its long side along x, is
    scaled to fit both sides of its tiles less EDGE, and the check measures each side against its own."""

    def test_a_long_pad_fits_its_short_side_too(self):
        fresh()
        obj = _boxes("take", [((-2.0, -1.0, 0.0), (2.0, 1.0, 0.3)), ((-0.5, -0.5, 0.3), (0.5, 0.5, 1.0))])
        intake.fit(obj, (4, 3))
        pad = _world(obj)
        pad = pad[pad[:, 2] < 0.05]
        k = min((4 - intake.EDGE) / 4.0, (3 - intake.EDGE) / 2.0)
        self.assertAlmostEqual(np.ptp(pad[:, 0]), 4.0 * k, places=4)
        self.assertLessEqual(np.ptp(pad[:, 1]), 3 - intake.EDGE + 1e-4)
        self.assertEqual(intake.span("fleet_hangar"), (4, 3))

    def test_a_take_made_long_along_y_is_turned_long_along_x(self):
        """Meshy made the runway hangar (2026-12-11) long across: `facing` turns its front to the game's front first."""
        fresh()
        path = _export(_boxes("take", [((-1.0, -2.0, 0.0), (1.0, 2.0, 0.3)), ((-0.5, 0.5, 0.3), (0.5, 1.5, 1.0))]),
                       parent_turn=False)
        fresh()
        obj = intake.take(path, intake.Take("x.glb", facing="+x"), "fleet_hangar")
        pts = _world(obj)
        self.assertGreater(np.ptp(pts[:, 0]), 3.5)
        self.assertLess(np.ptp(pts[:, 1]), 3 - intake.EDGE + 1e-3)
        self.assertEqual(intake.span("bastion"), (3, 3))

    def test_the_check_holds_each_side_to_its_own_tiles(self):
        fresh()
        obj = _boxes("take", [((-1.9, -1.9, 0.0), (1.9, 1.9, 0.3))])
        self.assertTrue(any("wide" in f for f in intake.check(obj, "fleet_hangar")))
        fresh()
        obj = _boxes("take", [((-1.9, -1.4, 0.0), (1.9, 1.4, 0.3))])
        self.assertFalse(any("wide" in f for f in intake.check(obj, "fleet_hangar")))


class WholeFitTest(unittest.TestCase):
    def test_a_whole_fit_holds_what_reaches_past_the_pad_inside_too(self):
        """The interception ramp's missile (2026-12-11) noses past its pad and does not turn: all of it fits."""
        fresh()
        obj = _boxes("take", [((-1.0, -1.0, 0.0), (1.0, 1.0, 0.2)), ((-1.3, -0.2, 0.2), (0.5, 0.2, 0.6))])
        intake.fit(obj, 3, whole=True)
        pts = _world(obj)
        self.assertAlmostEqual(float(max(np.ptp(pts[:, 0]), np.ptp(pts[:, 1]))), 3 - intake.EDGE, places=4)
        self.assertAlmostEqual(float(pts[:, 0].min() + pts[:, 0].max()), 0.0, places=4)


class HeadTest(unittest.TestCase):
    """The game turns a gun by its `yaw` node (buildingRig.ts; idle look-about, owner 2026-12-08): a taken gun's head
    is cut off its base onto that node, turning on its neck, its barrel to the game's front (glTF +z, Blender -y)."""

    def test_the_head_hangs_on_a_yaw_node_over_its_neck(self):
        root = _gun_take()
        self.assertEqual([c.name for c in root.children], ["yaw"])
        head = root.children[0]
        cut = head.matrix_world.translation.z
        self.assertTrue(np.all(_world(head)[:, 2] >= cut - 1e-4))
        self.assertTrue(np.all(_world(root)[:, 2] <= cut + 1e-4))
        # Scaled 1.4 (pad 2 m → 2.8 m), turned a quarter (-x → -y): the neck at x 0.3 stands at y 0.42.
        self.assertAlmostEqual(cut, 0.4 * 1.4, places=3)
        self.assertAlmostEqual(head.matrix_world.translation.x, 0.0, places=3)
        self.assertAlmostEqual(head.matrix_world.translation.y, 0.3 * 1.4, places=3)
        self.assertTrue(np.allclose(np.array(head.matrix_world.to_3x3()), np.eye(3), atol=1e-6))

    def test_the_barrel_points_to_the_game_front(self):
        root = _gun_take()
        head = root.children[0]
        local = np.array([v.co for v in head.data.vertices])
        tip = local[np.argmax(np.hypot(local[:, 0], local[:, 1]))]
        self.assertLess(tip[1], -1.0)
        self.assertLess(abs(tip[0]), 0.2)

    def test_both_parts_count_and_both_leave_in_the_glb(self):
        root = _gun_take()
        root.data.calc_loop_triangles()
        root.children[0].data.calc_loop_triangles()
        self.assertEqual(intake.triangles(root),
                         len(root.data.loop_triangles) + len(root.children[0].data.loop_triangles))
        path = os.path.join(tempfile.mkdtemp(), "bastion.glb")
        intake.export(root, "bastion", path)
        gltf = glb_json(path)
        yaw = [n for n in gltf["nodes"] if n.get("name") == "yaw"]
        self.assertEqual(len(yaw), 1)
        self.assertIn("mesh", yaw[0])
        self.assertNotIn("rotation", yaw[0])
        parent = next(n for n in gltf["nodes"] if gltf["nodes"].index(yaw[0]) in n.get("children", []))
        self.assertIn("mesh", parent)
        self.assertEqual(len(gltf["images"]), 3)


def _dense(cuts: int) -> bpy.types.Object:
    """A 2 m sheet of fine faces raised into a 0.8 m dome: as many triangles as `cuts` asks."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=cuts, y_segments=cuts, size=1.0)
    for v in bm.verts:
        v.co.z = 0.8 * max(0.0, 1 - (v.co.x ** 2 + v.co.y ** 2))
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co.x * 0.25 + 0.5, loop.vert.co.y * 0.25 + 0.5)
    me = bpy.data.meshes.new("take")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("take", me)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(_meshy_material())
    return obj


class ThinTest(unittest.TestCase):
    """A take over its footprint's budget is thinned to it (a 2-tile building from a 10k-triangle tool setting)."""

    def test_an_over_budget_take_is_thinned_under_its_budget_and_keeps_its_shape(self):
        fresh()
        path = _export(_dense(70), parent_turn=False)
        fresh()
        loaded = intake.load(path)
        before = intake.triangles(loaded)
        self.assertGreater(before, intake.budget("probe_battery"))
        fresh()
        obj = intake.take(path, intake.Take("x.glb"), "probe_battery")
        self.assertLessEqual(intake.triangles(obj), intake.budget("probe_battery"))
        self.assertGreater(intake.triangles(obj), intake.budget("probe_battery") * 0.7)
        pts = _world(obj)
        self.assertAlmostEqual(float(pts[:, 2].max()), 0.8 * (2 - intake.EDGE) / 2, delta=0.03)
        self.assertEqual(len(obj.data.uv_layers), 1)
        self.assertEqual(intake.check(obj, "probe_battery"), [])

    def test_a_take_within_its_budget_keeps_every_triangle(self):
        fresh()
        path = _export(_dense(30), parent_turn=False)
        fresh()
        before = intake.triangles(intake.load(path))
        self.assertLess(before, intake.budget("bastion"))
        fresh()
        self.assertEqual(intake.triangles(intake.take(path, intake.Take("x.glb"), "bastion")), before)


class RecoilTest(unittest.TestCase):
    """A gun's barrels, past `barrel` in front of its neck, hang on a `recoil` node under its head: the game kicks them
    back along their front when it fires (buildingRig.ts; owner 2026-12-10, "taretlere hafif bir geri tepme")."""

    def _take(self) -> bpy.types.Object:
        fresh()
        path = _export(_boxes("take", GUN), parent_turn=False)
        fresh()
        return intake.take(path, intake.Take("gun.glb", head=intake.Head(above=0.4, facing="-x", barrel=0.6)), "bastion")

    def test_the_barrels_hang_under_the_head_in_front_of_it(self):
        root = self._take()
        head = root.children[0]
        self.assertEqual([c.name for c in head.children], ["recoil"])
        recoil = head.children[0]
        self.assertTrue(np.allclose(np.array(recoil.location), 0, atol=1e-6))
        ys = np.array([v.co.y for v in recoil.data.vertices])
        self.assertTrue(np.all(ys <= -0.6 * 1.4 + 1e-4))       # in front of the neck (front is -y), scaled 1.4
        self.assertLess(ys.min(), -1.0)
        self.assertTrue(np.all(np.array([v.co.y for v in head.data.vertices]) >= -0.6 * 1.4 - 1e-4))

    def test_the_glb_nests_recoil_in_yaw(self):
        root = self._take()
        path = os.path.join(tempfile.mkdtemp(), "bastion.glb")
        intake.export(root, "bastion", path)
        nodes = glb_json(path)["nodes"]
        yaw = next(n for n in nodes if n.get("name") == "yaw")
        recoil = next(i for i, n in enumerate(nodes) if n.get("name") == "recoil")
        self.assertIn(recoil, yaw.get("children", []))
        self.assertIn("mesh", nodes[recoil])


# A pad with a post standing on it: the post's top is a part that moves on its own.
POST = [((-1.0, -1.0, 0.0), (1.0, 1.0, 0.2)), ((-0.2, -0.2, 0.2), (0.2, 0.2, 1.0))]


class MovingTest(unittest.TestCase):
    """Parts that move on their own (owner 2026-12-10: a drill digging, a dish turning): the faces in a box above a
    height are cut onto a named node, and its motion keyed into the clip the game loops (`idle`)."""

    def _take(self, motion) -> bpy.types.Object:
        fresh()
        path = _export(_boxes("take", POST), parent_turn=False)
        fresh()
        part = intake.Moving("drill", box=(-0.3, -0.3, 0.3, 0.3), above=0.5, motion=motion)
        return intake.take(path, intake.Take("post.glb", moving=(part,)), "crystal_extractor")

    def _clip(self, root):
        path = os.path.join(tempfile.mkdtemp(), "crystal_extractor.glb")
        intake.export(root, "crystal_extractor", path)
        self.path = path
        gltf = glb_json(path)
        (clip,) = gltf["animations"]
        drill = next(i for i, n in enumerate(gltf["nodes"]) if n.get("name") == "drill")
        return gltf, clip, drill

    def _floats(self, gltf, index: int) -> np.ndarray:
        """An accessor's floats from the glb's binary chunk, one row per element."""
        data = open(self.path, "rb").read()
        size = int.from_bytes(data[12:16], "little")
        binary = data[20 + size + 8:]
        acc = gltf["accessors"][index]
        view = gltf["bufferViews"][acc["bufferView"]]
        width = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[acc["type"]]
        start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        return np.frombuffer(binary, np.float32, acc["count"] * width, start).reshape(-1, width)

    def test_the_part_is_cut_onto_its_node(self):
        root = self._take(intake.Spin(2.0))
        (drill,) = [c for c in root.children if c.name == "drill"]
        k = (3 - intake.EDGE) / 2
        self.assertTrue(np.all(_world(drill)[:, 2] >= 0.5 * k - 1e-4))
        self.assertTrue(np.all(_world(root)[:, 2] <= 0.5 * k + 1e-4))
        self.assertAlmostEqual(drill.matrix_world.translation.z, 0.5 * k, places=3)

    def test_a_spin_loops_one_turn_in_its_seconds(self):
        gltf, clip, drill = self._clip(self._take(intake.Spin(2.0)))
        self.assertEqual(clip["name"], "idle")
        channels = [c for c in clip["channels"] if c["target"]["node"] == drill]
        self.assertEqual([c["target"]["path"] for c in channels], ["rotation"])
        time = gltf["accessors"][clip["samplers"][channels[0]["sampler"]]["input"]]
        self.assertAlmostEqual(time["max"][0] - time["min"][0], 2.0, places=2)

    def test_a_part_between_two_heights_leaves_what_stands_over_it(self):
        fresh()
        path = _export(_boxes("take", POST), parent_turn=False)
        fresh()
        part = intake.Moving("drill", box=(-0.3, -0.3, 0.3, 0.3), above=0.5, under=0.8, motion=intake.Spin(2.0))
        root = intake.take(path, intake.Take("post.glb", moving=(part,)), "crystal_extractor")
        (drill,) = [c for c in root.children if c.name == "drill"]
        k = (3 - intake.EDGE) / 2
        z = _world(drill)[:, 2]
        self.assertTrue(np.all((z >= 0.5 * k - 1e-4) & (z <= 0.8 * k + 1e-4)))
        self.assertAlmostEqual(float(_world(root)[:, 2].max()), 1.0 * k, places=3)   # the post's top stays put

    def test_a_drill_spins_and_digs_in_one_clip(self):
        gltf, clip, drill = self._clip(self._take((intake.Spin(1.5), intake.Bob(1.5, -0.08))))
        paths = sorted(c["target"]["path"] for c in clip["channels"] if c["target"]["node"] == drill)
        self.assertEqual(paths, ["rotation", "translation"])

    def test_a_bob_rises_its_height_and_comes_back(self):
        gltf, clip, drill = self._clip(self._take(intake.Bob(1.5, 0.1)))
        channels = [c for c in clip["channels"] if c["target"]["node"] == drill]
        self.assertEqual([c["target"]["path"] for c in channels], ["translation"])
        out = self._floats(gltf, clip["samplers"][channels[0]["sampler"]]["output"])
        self.assertAlmostEqual(float(np.ptp(out[:, 1])), 0.1, places=3)    # glTF y is up
        self.assertAlmostEqual(float(out[0, 1]), float(out[-1, 1]), places=4)


class CheckTest(unittest.TestCase):
    def test_passes_a_fitted_model_and_names_what_is_wrong_otherwise(self):
        fresh()
        obj = _boxes("take", LOPSIDED)
        intake.fit(obj, 3)
        self.assertEqual(intake.check(obj, "alloy_storage"), [])
        dense = obj.modifiers.new("dense", "SUBSURF")
        dense.levels = 5
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier="dense")
        self.assertTrue(any("triangles" in f for f in intake.check(obj, "alloy_storage")))
        intake.fit(obj, 4)
        self.assertTrue(any("wide" in f for f in intake.check(obj, "alloy_storage")))

    def test_a_take_may_draw_more_than_a_recipe_but_not_without_limit(self):
        self.assertEqual(intake.budget("alloy_storage"), round(qc.SPECS["alloy_storage"]["tris"] * intake.SLACK))


def _painted(fill) -> bpy.types.Object:
    """A box wearing the Meshy material, its colour map painted by `fill`."""
    obj = _boxes("take", [((-1, -1, 0), (1, 1, 1))])
    albedo = intake.maps(obj.data.materials[0])["albedo"]
    px = intake.texels(albedo).copy()
    fill(px)
    albedo.pixels.foreach_set(px.ravel())
    return obj


class InkTest(unittest.TestCase):
    """The building's own colour, for the thin border the game draws round it (owner 2026-12-10, as the ships')."""

    def test_its_ink_is_its_most_used_paint(self):
        fresh()

        def paint(px):
            px[..., :3] = 0.35
            px[:8, :, :3] = (0.85, 0.42, 0.10)    # a quarter orange
            px[8:10, :, :3] = (0.10, 0.35, 0.85)  # a sixteenth blue
        ink = intake.ink(_painted(paint))
        self.assertIsNotNone(ink)
        r, g, b = (int(ink[i:i + 2], 16) / 255 for i in (1, 3, 5))
        self.assertAlmostEqual(r, 0.85, delta=0.03)
        self.assertAlmostEqual(g, 0.42, delta=0.03)
        self.assertAlmostEqual(b, 0.10, delta=0.03)

    def test_a_bare_metal_building_has_no_ink(self):
        fresh()

        def paint(px):
            px[..., :3] = 0.35
            px[::3, :, :3] = 0.8
        self.assertIsNone(intake.ink(_painted(paint)))

    def test_the_game_glb_carries_its_ink_on_its_root(self):
        fresh()

        def paint(px):
            px[..., :3] = (0.10, 0.70, 0.30)
        obj = _painted(paint)
        path = os.path.join(tempfile.mkdtemp(), "crystal_storage.glb")
        intake.export(obj, "crystal_storage", path)
        gltf = glb_json(path)
        root = gltf["nodes"][gltf["scenes"][0]["nodes"][0]]
        self.assertEqual(root["extras"]["ink"], intake.ink(obj))


def _molten(px) -> None:
    px[..., :3] = 0.35                     # the box's top covers texels 7..25 each way
    px[8:16, :, :3] = (1.0, 0.62, 0.15)   # the melt: bright orange-yellow
    px[16:24, :, :3] = (0.55, 0.27, 0.08)  # orange paint: as orange, darker


def _paint(px) -> None:
    px[..., :3] = (0.5, 0.3, 0.2)
    px[:16, :, :3] = (0.2, 0.25, 0.4)


class ToneTest(unittest.TestCase):
    """One base, one look (owner 2026-12-11: none dull, none dim, none too bright or too saturated): a take's `Tone`
    scales its colour map's light and its colour, measured against the set in game light (assets/pipeline/README)."""

    def test_light_scales_the_colour_and_colour_scales_its_saturation(self):
        fresh()
        obj = _painted(_paint)
        before = intake.texels(intake.maps(obj.data.materials[0])["albedo"])[..., :3].copy()
        intake.tone(obj, intake.Tone(light=1.2, colour=0.5))
        after = intake.texels(intake.maps(obj.data.materials[0])["albedo"])[..., :3]
        luma = lambda a: a @ np.array([0.2126, 0.7152, 0.0722])
        self.assertTrue(np.allclose(luma(after), np.clip(luma(before) * 1.2, 0, 1), atol=1e-3))
        chroma = lambda a: a - luma(a)[..., None]
        self.assertTrue(np.allclose(chroma(after), chroma(before) * 0.5 * 1.2, atol=2e-3))

    def test_no_tone_leaves_it_as_it_was(self):
        fresh()
        obj = _painted(_paint)
        before = intake.texels(intake.maps(obj.data.materials[0])["albedo"]).copy()
        intake.tone(obj, intake.Tone())
        self.assertTrue(np.array_equal(intake.texels(intake.maps(obj.data.materials[0])["albedo"]), before))


class MeltTest(unittest.TestCase):
    """Molten metal (owner 2026-12-10, "alaşım rafineriye lav akma"): the melt's hot texels on the faces in its box
    become the model's emissive map, and the material is marked for the game's flowing glow."""

    def test_the_melt_glows_and_the_paint_does_not(self):
        fresh()
        obj = _painted(_molten)
        intake.melt(obj, intake.Melt((-2, -2, -2, 2, 2, 2)))
        a = intake.texels(intake.maps(obj.data.materials[0])["emissive"])[..., :3]
        self.assertGreater(float(a[9:15, 9:23].mean()), 0.4)
        self.assertLess(float(a[16:].max()), 0.02)
        self.assertLess(float(a[:7].max()), 0.02)

    def test_only_the_faces_in_its_box_glow(self):
        fresh()
        obj = _painted(_molten)
        intake.melt(obj, intake.Melt((5, 5, 5, 6, 6, 6)))
        a = intake.texels(intake.maps(obj.data.materials[0])["emissive"])[..., :3]
        self.assertLess(float(a.max()), 0.02)

    def test_the_glb_carries_its_glow_and_its_mark(self):
        fresh()
        obj = _painted(_molten)
        intake.melt(obj, intake.Melt((-2, -2, -2, 2, 2, 2)))
        path = os.path.join(tempfile.mkdtemp(), "alloy_refinery.glb")
        intake.export(obj, "alloy_refinery", path)
        gltf = glb_json(path)
        (mat,) = gltf["materials"]
        self.assertIn("emissiveTexture", mat)
        self.assertTrue(mat["extras"]["melt"])
        self.assertIn("alloy_refinery_emissive", [i["name"] for i in gltf["images"]])


class ExportTest(unittest.TestCase):
    def test_the_game_glb_names_its_maps_for_the_ship_tool(self):
        fresh()
        obj = _boxes("take", LOPSIDED)
        path = os.path.join(tempfile.mkdtemp(), "alloy_storage.glb")
        intake.export(obj, "alloy_storage", path)
        gltf = glb_json(path)
        # tools/v2-buildings.mjs shrinks maps whose names end in normal / orm; the colour keeps its own size.
        self.assertEqual(sorted(i["name"] for i in gltf["images"]),
                         ["alloy_storage_albedo", "alloy_storage_normal", "alloy_storage_orm"])
        self.assertEqual(len(gltf["meshes"]), 1)
        self.assertNotIn("animations", gltf)


if __name__ == "__main__":
    unittest.main()
