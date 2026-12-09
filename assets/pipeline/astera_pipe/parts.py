"""
The parts a building is made of (hard-surface, mid-poly): every part is a mesh with a bevel and weighted normals still
as modifiers, painted from the shared library (look.py), standing under the building's root or one of its moving
nodes. Units are tiles (1 tile = 1 m); the origin is the footprint's centre on the ground; Blender's Z is up.

Positions: `at` is where a part stands, (x, y, z) of the middle of its base (a cylinder laid along X starts there).
"""
from __future__ import annotations

import math
from typing import Iterable, Sequence

import bmesh
import bpy
from bpy_extras import anim_utils
from mathutils import Matrix, Vector

from . import look

Vec3 = Sequence[float]


class Kit:
    # What a model keeps free of its footprint's edge (the game's footprint marks and neighbours need it).
    MARGIN = 0.11

    def __init__(self, building: str):
        self.building = building
        self.group = look.group_of(building)
        self.collection = bpy.data.collections.new(building)
        bpy.context.scene.collection.children.link(self.collection)
        self.root = bpy.data.objects.new(building, None)
        self.collection.objects.link(self.root)
        self.moving: set[str] = set()
        self._count = 0

    # ---- bookkeeping -------------------------------------------------------------------------------------------
    def root_objects(self) -> list[bpy.types.Object]:
        return list(self.collection.objects)

    def mat(self, key: str) -> bpy.types.Material:
        name = look.material_name(key, self.group)
        m = bpy.data.materials.get(name)
        if m is not None:
            return m
        spec = look.material(key, self.group)
        m = bpy.data.materials.new(name)
        bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = (*spec.base, 1.0)
        bsdf.inputs["Metallic"].default_value = spec.metallic
        bsdf.inputs["Roughness"].default_value = spec.roughness
        bsdf.inputs["Emission Color"].default_value = (*spec.glow, 1.0)
        bsdf.inputs["Emission Strength"].default_value = spec.emission
        m.diffuse_color = (*spec.base, 1.0)
        return m

    def _name(self, kind: str) -> str:
        self._count += 1
        return f"{self.building}.{kind}.{self._count:03d}"

    def _object(self, kind: str, bm: bmesh.types.BMesh, mat: str, at: Vec3, parent, bevel: float,
                rot: float = 0.0) -> bpy.types.Object:
        mesh = bpy.data.meshes.new(self._name(kind))
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        mesh.materials.append(self.mat(mat))
        obj = bpy.data.objects.new(mesh.name, mesh)
        self.collection.objects.link(obj)
        obj.parent = parent or self.root
        obj.location = Vector(at)
        obj.rotation_euler.z = rot
        if bevel > 0:
            b = obj.modifiers.new("bevel", "BEVEL")
            b.width = bevel
            # One chamfer reads as the bevel's highlight at phone size and costs half of two segments.
            b.segments = 1
            b.limit_method = "ANGLE"
            b.angle_limit = math.radians(35)
            b.harden_normals = True
            b.use_clamp_overlap = True
            b.miter_outer = "MITER_ARC"
        w = obj.modifiers.new("normals", "WEIGHTED_NORMAL")
        w.keep_sharp = True
        w.mode = "FACE_AREA"
        bpy.context.view_layer.update()
        return obj

    # ---- moving nodes and clips --------------------------------------------------------------------------------
    def node(self, name: str, at: Vec3 = (0, 0, 0), parent=None) -> bpy.types.Object:
        """A pivot the game moves (`yaw`, `pitch`) or a clip animates; its name is the game's contract."""
        if bpy.data.objects.get(name) is not None:
            raise ValueError(f"node {name} already exists")
        obj = bpy.data.objects.new(name, None)
        self.collection.objects.link(obj)
        obj.parent = parent or self.root
        obj.location = Vector(at)
        obj.empty_display_size = 0.2
        self.moving.add(name)
        bpy.context.view_layer.update()
        return obj

    def _clip(self, obj, clip: str, keys: Iterable[tuple[float, str, int, float]], cyclic: bool) -> None:
        """Keys (seconds, data path, index, value) into an action pushed onto the NLA track `clip`."""
        fps = bpy.context.scene.render.fps
        obj.animation_data_create()
        rest = {p: tuple(getattr(obj, p)) for p in ("location", "rotation_euler", "scale")}
        action = bpy.data.actions.new(f"{obj.name}.{clip}")
        obj.animation_data.action = action
        end = 0
        for seconds, path, index, value in keys:
            frame = 1 + round(seconds * fps)
            end = max(end, frame)
            getattr(obj, path)[index] = value
            obj.keyframe_insert(data_path=path, index=index, frame=frame)
        bag = anim_utils.action_get_channelbag_for_slot(action, obj.animation_data.action_slot)
        for fc in bag.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR" if cyclic else "BEZIER"
        obj.animation_data.action = None
        for p, v in rest.items():
            setattr(obj, p, v)
        track = obj.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 1, action)
        strip.name = clip
        strip.frame_end = end
        if clip not in self.moving:
            self.moving.add(obj.name)

    def spin(self, obj, clip: str, seconds: float, axis: str = "Z", turns: int = 1) -> None:
        i = "XYZ".index(axis)
        start = obj.rotation_euler[i]
        self._clip(obj, clip, [(0, "rotation_euler", i, start), (seconds, "rotation_euler", i, start + turns * 2 * math.pi)], True)

    def sway(self, obj, clip: str, seconds: float, angle: float, axis: str = "Z") -> None:
        """Back and forth about its rest (a dish scanning, an arm working)."""
        i = "XYZ".index(axis)
        a = obj.rotation_euler[i]
        self._clip(obj, clip, [(0, "rotation_euler", i, a), (seconds / 4, "rotation_euler", i, a + angle),
                               (seconds * 3 / 4, "rotation_euler", i, a - angle), (seconds, "rotation_euler", i, a)], False)

    def slide(self, obj, clip: str, seconds: float, offset: Vec3, hold: float = 0.0) -> None:
        """Out to `offset` and back (a door, a piston, a recoil)."""
        rest = tuple(obj.location)
        keys = []
        for i in range(3):
            if abs(offset[i]) > 1e-9:
                keys += [(0, "location", i, rest[i]), (seconds / 2 - hold / 2, "location", i, rest[i] + offset[i]),
                         (seconds / 2 + hold / 2, "location", i, rest[i] + offset[i]), (seconds, "location", i, rest[i])]
        self._clip(obj, clip, keys, False)

    def recoil(self, obj, clip: str, distance: float = 0.12, seconds: float = 0.45) -> None:
        rest = obj.location.x
        self._clip(obj, clip, [(0, "location", 0, rest), (0.06, "location", 0, rest - distance), (seconds, "location", 0, rest)], False)

    def pulse(self, obj, clip: str, seconds: float, scale: float = 1.15) -> None:
        self._clip(obj, clip, [(0, "scale", i, 1.0) for i in range(3)] + [(seconds / 2, "scale", i, scale) for i in range(3)]
                   + [(seconds, "scale", i, 1.0) for i in range(3)], False)

    # ---- shapes ------------------------------------------------------------------------------------------------
    def box(self, size: Vec3, at: Vec3 = (0, 0, 0), mat: str = "alu", bevel: float = 0.03,
            panels: tuple[int, int] | None = None, parent=None, rot: float = 0.0, taper: float = 1.0) -> bpy.types.Object:
        """A bevelled block; `panels` (along x, along y) cuts its faces into plates with seams; `taper` narrows its top."""
        sx, sy, sz = size
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector((0, 0, sz / 2)), verts=bm.verts)
        if taper != 1.0:
            for v in bm.verts:
                if v.co.z > sz / 2:
                    v.co.x *= taper
                    v.co.y *= taper
        gap = 0.0
        if panels:
            nx, ny = panels
            for axis, n, length in ((0, nx, sx), (1, ny, sy)):
                for k in range(1, n):
                    co = Vector((0, 0, 0))
                    co[axis] = -length / 2 + length * k / n
                    no = Vector((0, 0, 0))
                    no[axis] = 1
                    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
                    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)
            gap = min(0.03, 0.08 * min(sx, sy) / max(nx, ny))
            faces = [f for f in bm.faces if f.normal.z > -0.5]
            bmesh.ops.inset_individual(bm, faces=faces, thickness=gap, depth=-gap * 0.6, use_even_offset=True)
        return self._object("box", bm, mat, at, parent, min(bevel, gap * 0.45) if gap else bevel, rot)

    def cyl(self, r: float, h: float, at: Vec3 = (0, 0, 0), mat: str = "alu", sides: int = 16, bevel: float = 0.02,
            parent=None, axis: str = "Z", r_top: float | None = None) -> bpy.types.Object:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides, radius1=r,
                              radius2=r if r_top is None else r_top, depth=h)
        bmesh.ops.translate(bm, vec=Vector((0, 0, h / 2)), verts=bm.verts)
        if axis != "Z":
            m = Matrix.Rotation(math.pi / 2, 4, "Y" if axis == "X" else "X")
            if axis == "Y":
                m = Matrix.Rotation(-math.pi / 2, 4, "X")
            bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
        return self._object("cyl", bm, mat, at, parent, bevel)

    def prism(self, sides: int, r: float, h: float, at: Vec3 = (0, 0, 0), mat: str = "alu", bevel: float = 0.03,
              parent=None, r_top: float | None = None, panels: bool = False) -> bpy.types.Object:
        """A faceted drum (octagonal hulls read sturdier than round ones from far); `panels` seams each facet."""
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides, radius1=r,
                              radius2=r if r_top is None else r_top, depth=h)
        bmesh.ops.rotate(bm, cent=Vector(), matrix=Matrix.Rotation(math.pi / sides, 3, "Z"), verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector((0, 0, h / 2)), verts=bm.verts)
        gap = 0.0
        if panels:
            gap = min(0.03, 0.25 * r / sides)
            sides_f = [f for f in bm.faces if abs(f.normal.z) < 0.9]
            bmesh.ops.inset_individual(bm, faces=sides_f, thickness=gap, depth=-gap * 0.6, use_even_offset=True)
        return self._object("prism", bm, mat, at, parent, min(bevel, gap * 0.45) if gap else bevel)

    def dome(self, r: float, h: float, at: Vec3 = (0, 0, 0), mat: str = "alu", sides: int = 16, rings: int = 6,
             parent=None, bevel: float = 0.0) -> bpy.types.Object:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=sides, v_segments=rings * 2, radius=1.0)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context="VERTS")
        rim = [e for e in bm.edges if e.is_boundary]
        bmesh.ops.holes_fill(bm, edges=rim)
        bmesh.ops.scale(bm, vec=Vector((r, r, h)), verts=bm.verts)
        return self._object("dome", bm, mat, at, parent, bevel)

    def pipe(self, points: Sequence[Vec3], r: float, mat: str = "steel", parent=None, sides: int = 8) -> bpy.types.Object:
        """A pipe through `points` (local to its parent), capped at both ends."""
        curve = bpy.data.curves.new(self._name("pipe.curve"), "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = r
        curve.bevel_resolution = max(1, sides // 4 - 1)
        curve.use_fill_caps = True
        spline = curve.splines.new("POLY")
        spline.points.add(len(points) - 1)
        for p, co in zip(spline.points, points):
            p.co = (*co, 1.0)
        tmp = bpy.data.objects.new(curve.name, curve)
        self.collection.objects.link(tmp)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
        bpy.data.objects.remove(tmp)
        bpy.data.curves.remove(curve)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        return self._object("pipe", bm, mat, (0, 0, 0), parent, 0.0)

    def strip(self, size: Vec3, at: Vec3 = (0, 0, 0), mat: str = "cyan", parent=None, rot: float = 0.0) -> bpy.types.Object:
        """A light strip or a painted band: a thin block with a tiny bevel."""
        return self.box(size, at, mat, bevel=min(0.006, min(size) * 0.3), parent=parent, rot=rot)

    def vent(self, w: float, h: float, at: Vec3, facing: float = 0.0, slats: int = 4, parent=None) -> list:
        """A grille in a wall facing `facing` (radians about Z, 0 = +X): a frame with slats over a dark recess."""
        rot = Matrix.Rotation(facing, 4, "Z")
        parts = [self.box((0.04, w, h), at=at, mat="recess", bevel=0.0, parent=parent, rot=facing)]
        for k in range(slats):
            z = at[2] + h * (k + 0.5) / slats - 0.012
            off = rot @ Vector((0.025, 0, 0))
            parts.append(self.box((0.03, w * 0.92, 0.024), at=(at[0] + off.x, at[1] + off.y, z), mat="steel",
                                  bevel=0.004, parent=parent, rot=facing))
        return parts

    def bolts(self, n: int, radius: float, at: Vec3, size: float = 0.035, mat: str = "steel", parent=None) -> list:
        return [self.cyl(size, size * 0.6, at=(at[0] + radius * math.cos(2 * math.pi * k / n),
                                                at[1] + radius * math.sin(2 * math.pi * k / n), at[2]),
                         mat=mat, sides=6, bevel=0.0, parent=parent) for k in range(n)]

    def pad(self, tiles: int, height: float = 0.12, mat: str = "gunmetal") -> bpy.types.Object:
        """The plinth that fills the footprint inside its margin: what every building stands on."""
        side = tiles - 2 * self.MARGIN
        return self.box((side, side, height), at=(0, 0, 0), mat=mat, bevel=0.035, panels=(tiles, tiles))
