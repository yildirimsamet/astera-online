"""
The parts a building is made of (hard-surface, mid-poly): every part is a mesh with a bevel and weighted normals still
as modifiers, painted from the shared library (look.py), standing under the building's root or one of its moving
nodes. Units are tiles (1 tile = 1 m); the origin is the footprint's centre on the ground; Blender's Z is up.

Positions: `at` is where a part stands, (x, y, z) of the middle of its base (a cylinder laid along X starts there).
"""
from __future__ import annotations

import math
from contextlib import contextmanager
from typing import Iterable, Iterator, Sequence

import bmesh
import bpy
from bpy_extras import anim_utils
from mathutils import Matrix, Vector

from . import look, shading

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
        # Detail parts (bolts, plate edges, grilles) live apart: only the bake sees them (finish.py).
        self.details = bpy.data.collections.new(f"{building}.detail")
        bpy.context.scene.collection.children.link(self.details)
        self._detailing = False
        # An adopted model (adopt.py): the old material its relief is baked from, the triangles it came with.
        self.relief: bpy.types.Material | None = None
        self.source_tris: int | None = None

    # ---- bookkeeping -------------------------------------------------------------------------------------------
    def root_objects(self) -> list[bpy.types.Object]:
        """What the game draws: every part but the details."""
        return list(self.collection.objects)

    def detail_objects(self) -> list[bpy.types.Object]:
        return list(self.details.objects)

    @contextmanager
    def detail(self) -> Iterator[None]:
        """Parts made inside are relief only: baked onto the game's mesh as light and shade, never drawn themselves."""
        self._detailing = True
        try:
            yield
        finally:
            self._detailing = False

    def mat(self, key: str) -> bpy.types.Material:
        """The review material of a library key (shading.py): the game draws the same numbers with its own shader."""
        name = look.material_name(key, self.group)
        return bpy.data.materials.get(name) or shading.review(name, look.material(key, self.group))

    def _name(self, kind: str) -> str:
        self._count += 1
        return f"{self.building}.{kind}.{self._count:03d}"

    def _object(self, kind: str, bm: bmesh.types.BMesh, mat: str, at: Vec3, parent, bevel: float,
                rot: float = 0.0, uv: str = "planar") -> bpy.types.Object:
        """`uv`: how finish.py lays its surface on it: `planar` per face, `cyl:X|Y|Z` around that local axis."""
        mesh = bpy.data.meshes.new(self._name(kind))
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        mesh.materials.append(self.mat(mat))
        obj = bpy.data.objects.new(mesh.name, mesh)
        (self.details if self._detailing else self.collection).objects.link(obj)
        obj.parent = parent or self.root
        obj.location = Vector(at)
        obj.rotation_euler.z = rot
        obj["uv"] = uv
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
            # Marks the chamfers it makes (face weight ≤ 0): finish.py lightens them into the edge highlight.
            b.face_strength_mode = "FSTR_AFFECTED"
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
            panels: tuple[int, int] | None = None, parent=None, rot: float = 0.0, taper: float = 1.0,
            kind: str = "box") -> bpy.types.Object:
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
        return self._object(kind, bm, mat, at, parent, min(bevel, gap * 0.45) if gap else bevel, rot)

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
        return self._object("cyl", bm, mat, at, parent, bevel, uv=f"cyl:{axis}")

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
             parent=None, bevel: float = 0.0, flat: bool = False) -> bpy.types.Object:
        """A half-ellipsoid; `flat` shows its facets (flat panels) instead of a smooth shell."""
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=sides, v_segments=rings * 2, radius=1.0)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context="VERTS")
        rim = [e for e in bm.edges if e.is_boundary]
        bmesh.ops.holes_fill(bm, edges=rim)
        bmesh.ops.scale(bm, vec=Vector((r, r, h)), verts=bm.verts)
        obj = self._object("dome", bm, mat, at, parent, bevel, uv="cyl:Z")
        if flat:
            for p in obj.data.polygons:
                p.use_smooth = False
        return obj

    def wedge(self, size: Vec3, at: Vec3 = (0, 0, 0), mat: str = "paint", slope: float = 0.4, bevel: float = 0.03,
              parent=None, rot: float = 0.0) -> bpy.types.Object:
        """An armour block whose front (+x, turned by `rot`) leans back: its top front edge sits `slope` × depth back."""
        sx, sy, sz = size
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector((sx, sy, sz)), verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector((0, 0, sz / 2)), verts=bm.verts)
        for v in bm.verts:
            if v.co.z > sz / 2 and v.co.x > 0:
                v.co.x -= slope * sx
        return self._object("wedge", bm, mat, at, parent, bevel, rot)

    def band(self, r: float, h: float, t: float, at: Vec3 = (0, 0, 0), mat: str = "gunmetal", sides: int = 24,
             bevel: float = 0.01, parent=None) -> bpy.types.Object:
        """A hollow ring (a collar, a rim): outer radius `r`, `t` thick, `h` tall from `at`."""
        bm = bmesh.new()
        ring = []
        for i in range(sides):
            a = 2 * math.pi * i / sides
            c, s_ = math.cos(a), math.sin(a)
            ring.append([bm.verts.new((rad * c, rad * s_, z)) for rad, z in ((r, 0), (r, h), (r - t, h), (r - t, 0))])
        for i in range(sides):
            p, q = ring[i], ring[(i + 1) % sides]
            for k in range(4):
                bm.faces.new((p[k], q[k], q[(k + 1) % 4], p[(k + 1) % 4]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._object("band", bm, mat, at, parent, bevel, uv="cyl:Z")

    def _rib(self, r: float, h: float, phi_end: float, w: float, t: float, at: Vec3, mat: str, rot: float,
             parent, steps: int = 7) -> bpy.types.Object:
        """One meridian rib on the ellipse (r, h): on its surface, `t` proud of it, `w` wide, from the rim to phi_end."""
        bm = bmesh.new()
        rows = []
        for i in range(steps + 1):
            phi = phi_end * i / steps
            px, pz = r * math.cos(phi), h * math.sin(phi)
            nx, nz = math.cos(phi) / r, math.sin(phi) / h
            ln = math.hypot(nx, nz)
            nx, nz = nx / ln, nz / ln
            rows.append([bm.verts.new((px + nx * d, side * w / 2, pz + nz * d))
                         for d, side in ((0, -1), (t, -1), (t, 1), (0, 1))])
        for a, b in zip(rows, rows[1:]):
            for k in range(4):
                bm.faces.new((a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4]))
        bm.faces.new(rows[0][::-1])
        bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._object("rib", bm, mat, at, parent, min(0.012, t * 0.3), rot)

    def ribbed_dome(self, r: float, h: float, at: Vec3 = (0, 0, 0), ribs: int = 12, hoops: int = 1, crown: float = 0.25,
                    mat: str = "alu", glass: str = "glass", rib_w: float = 0.07, rib_t: float = 0.05,
                    parent=None, faceted: bool = False) -> list:
        """A glass dome held by `ribs` meridian ribs and `hoops` latitude rings, the ribs meeting at a `crown` ring."""
        x, y, z = at
        # Faceted: one flat glass panel per rib bay and band, so each catches the light on its own.
        parts = [self.dome(r, h, at=at, mat=glass, sides=ribs if faceted else max(16, ribs * 2),
                           rings=hoops + 2 if faceted else 6, parent=parent, flat=faceted)]
        phi_end = math.acos(min(1.0, crown / r))
        for i in range(ribs):
            parts.append(self._rib(r, h, phi_end, rib_w, rib_t, at, mat, 2 * math.pi * i / ribs, parent))
        for k in range(1, hoops + 1):
            phi = phi_end * k / (hoops + 1)
            parts.append(self.band(r * math.cos(phi) + rib_t, rib_w, rib_t * 1.6,
                                   at=(x, y, z + h * math.sin(phi) - rib_w / 2), mat=mat, sides=max(16, ribs * 2),
                                   parent=parent))
        top = z + h * math.sin(phi_end)
        parts.append(self.cyl(crown * 1.08, 0.07, at=(x, y, top - 0.02), mat=mat, sides=max(12, ribs), parent=parent))
        return parts

    def gate(self, w: float, h: float, at: Vec3 = (0, 0, 0), facing: float = 0.0, depth: float = 0.12,
             frame: str = "gunmetal", door: str = "panel", light: str = "cyan", parent=None) -> list:
        """A framed double door facing +x (turned by `facing`): two posts and a lintel proud of two recessed leaves,
        a light strip down each post."""
        fw = max(0.06, 0.18 * w)
        c, s_ = math.cos(facing), math.sin(facing)

        def place(lx: float, ly: float, lz: float) -> Vec3:
            return (at[0] + lx * c - ly * s_, at[1] + lx * s_ + ly * c, at[2] + lz)

        parts = []
        for side in (-1, 1):
            parts.append(self.box((depth, fw, h), at=place(0, side * (w + fw) / 2, 0), mat=frame, bevel=0.02,
                                  parent=parent, rot=facing, kind="gate_frame"))
        parts.append(self.box((depth, w + 2 * fw, fw), at=place(0, 0, h), mat=frame, bevel=0.02, parent=parent,
                              rot=facing, kind="gate_frame"))
        for side in (-1, 1):
            parts.append(self.box((0.04, w / 2 - 0.01, h), at=place(-0.02, side * w / 4, 0), mat=door, bevel=0.008,
                                  parent=parent, rot=facing, kind="gate_door"))
            parts.append(self.strip((0.02, 0.03, h * 0.6), at=place(depth / 2 + 0.008, side * (w + fw) / 2, h * 0.2),
                                    mat=light, parent=parent, rot=facing))
        return parts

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
