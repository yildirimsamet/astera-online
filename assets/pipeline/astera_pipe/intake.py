"""
TAKEN MODELS (owner 2026-12-10): a building's level-1 model comes from an image-to-3D tool (Meshy / Tripo) as one
textured mesh (colour, ORM and normal maps). The tool gets the look right and the details wrong: one side flatter than
the other, two chimneys of different sizes, edges melted round. Here such a model is

  load     one mesh in world space, its split corners welded;
  repair   `Mirror` one half onto the other, `Replace` a wrong part with a copy of a right one (its texture travels
           with it: the uv is kept);
  melt     molten metal's hot texels on the faces in its box made the emissive map, the material marked `melt`;
  polish   edges sharper than SHARP read hard, flat faces flat (weighted normals); the colour map sharpened, the
           metal a little glossier;
  thin     a take over its footprint's triangle budget collapsed under it (under THIN of it when cuts follow);
  head     a gun's head cut off at its neck onto the game's `yaw` node, its barrel turned to the game's front, its
           barrels onto `recoil` under it (the game kicks them back when it fires);
  moving   parts that move on their own cut onto their nodes, their motion keyed into the `idle` clip;
  fit      its pad centred on its tiles (a rectangle's both sides: qc.SPANS), as wide as they are less EDGE, standing on the ground (a barrel may reach
           past the pad);
  ink      its own colour, its most used paint, for the thin border the game draws round it;
  check    against its footprint's triangle budget (× SLACK) and its pad's width;
  export   one mesh, its maps named for tools/v2-buildings.mjs (which shrinks `*normal` / `*orm` harder than colour).

What each building needs is written in assets/pipeline/takes.py; assets/pipeline/intake.py runs it.
"""
from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass

import bmesh
import bpy
import numpy as np
from bpy_extras import anim_utils
from mathutils import Matrix, Vector

from . import qc

SHARP = math.radians(30)
# A pad stops 0.1 m short of its tiles on every side (the command centre's 4 tiles: 3.8 m, as its recipe).
EDGE = 0.2
# A tool rounds triangles to its own presets (Meshy: 10k), and decimating a finished model smears its texture
# (alloy_storage 11.9k → 7k, 2026-12-10): a take may draw this much more than a recipe's budget.
SLACK = 1.75
# A take to be cut (a head, moving parts) is thinned to this share of its budget: the cuts add triangles.
THIN = 0.9
GLOSS = 0.75      # metal's roughness × this
CRISP = 0.9       # unsharp mask strength on the colour map
WELD = 0.0005


@dataclass(frozen=True)
class Mirror:
    """Keep the half on the `keep` side (+1 / -1) of the model's centre along `axis` and mirror it onto the other."""
    axis: str
    keep: int


@dataclass(frozen=True)
class Replace:
    """What stands above `above` inside `target` (x0, x1, y0, y1) is replaced by a copy of what stands above it inside
    `source`, moved by `offset` (dx, dy). Boxes in the loaded model's metres."""
    source: tuple[float, float, float, float]
    above: float
    offset: tuple[float, float]
    target: tuple[float, float, float, float]


@dataclass(frozen=True)
class Head:
    """A gun's head: what stands above `above` (m, as loaded; at its neck) turns on the game's `yaw` node.
    `facing` is where its barrel points as loaded ('-x', '+y', ...); what lies further than `barrel` in front of the
    neck (m, as loaded) is its barrels, kicked back on the `recoil` node when it fires."""
    above: float
    facing: str
    barrel: float | None = None


@dataclass(frozen=True)
class Spin:
    """One turn round its up axis every `seconds` (a dish, a drill bit)."""
    seconds: float


@dataclass(frozen=True)
class Bob:
    """Up by `rise` (game m) and down again every `seconds` (a pump, a press)."""
    seconds: float
    rise: float


@dataclass(frozen=True)
class Sway:
    """Round its up axis `degrees` either way and back every `seconds` (a crane, an arm)."""
    seconds: float
    degrees: float


Motion = Spin | Bob | Sway


@dataclass(frozen=True)
class Melt:
    """Molten metal: the hot texels (bright, saturated, orange to yellow) on the faces whose centres lie in `box`
    (x0, y0, z0, x1, y1, z1; m as loaded) glow, and the game makes the glow flow."""
    box: tuple[float, float, float, float, float, float]


@dataclass(frozen=True)
class Tone:
    """One base, one look (owner 2026-12-11): the colour map's light × `light` and its colour (its distance from grey)
    × `colour`, to bring a take dull, dim or loud next to the rest back in line (measured in the same light)."""
    light: float = 1.0
    colour: float = 1.0


@dataclass(frozen=True)
class Moving:
    """A part that moves on its own: the faces whose centres lie in `box` (x0, y0, x1, y1; m as loaded) between
    `above` and `under`, cut onto a node `name` pivoting at the box's centre at `above`, playing `motion` (one, or
    several of one period at once) in the game's `clip`."""
    name: str
    box: tuple[float, float, float, float]
    above: float
    motion: Motion | tuple[Motion, ...]
    under: float = math.inf
    clip: str = "idle"


@dataclass(frozen=True)
class Take:
    """A building's model as the tool made it (a file under its source folder's `take/`), its repairs and its head.
    `facing`: where its front points as loaded, when the tool made it turned (a rectangle's long side must lie along x);
    a gun turns by its head's instead. `whole`: fit all of it, not only its pad (see `fit`)."""
    file: str
    fixes: tuple[Mirror | Replace, ...] = ()
    head: Head | None = None
    moving: tuple[Moving, ...] = ()
    melt: Melt | None = None
    facing: str | None = None
    tone: Tone = Tone()
    whole: bool = False


# The game's front, where a gun at rest points (buildingRig.ts: yaw 0 faces glTF +z, which is Blender -y).
FRONT = math.atan2(-1.0, 0.0)
# A pad is what stands this low (share of the model's height): its footprint, which a barrel may overhang.
PAD = 0.05


def load(path: str) -> bpy.types.Object:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH"]
    if len(meshes) != 1:
        raise ValueError(f"{path}: a take is one mesh, found {len(meshes)}")
    obj = meshes[0]
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.data.transform(world)
    obj.matrix_world = Matrix.Identity(4)
    for o in new:
        if o is not obj:
            bpy.data.objects.remove(o)
    _weld(obj)
    return obj


def _weld(obj: bpy.types.Object) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=WELD)
    bm.to_mesh(obj.data)
    bm.free()


def maps(mat: bpy.types.Material) -> dict[str, bpy.types.Image]:
    """The colour, ORM and normal images, told apart by what they drive."""
    found: dict[str, bpy.types.Image] = {}
    for link in mat.node_tree.links:
        node = link.from_node
        if node.type != "TEX_IMAGE" or node.image is None:
            continue
        to = link.to_node
        if to.type == "BSDF_PRINCIPLED" and link.to_socket.name == "Base Color":
            found["albedo"] = node.image
        elif to.type == "BSDF_PRINCIPLED" and link.to_socket.name == "Emission Color":
            found["emissive"] = node.image
        elif to.type == "NORMAL_MAP":
            found["normal"] = node.image
        elif to.type in {"SEPARATE_COLOR", "SEPRGB", "SEPARATE_RGB"} or link.to_socket.name in {"Metallic", "Roughness"}:
            found["orm"] = node.image
    return found


def texels(image: bpy.types.Image) -> np.ndarray:
    a = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)


def _store(image: bpy.types.Image, a: np.ndarray) -> None:
    image.pixels.foreach_set(a.astype(np.float32).ravel())
    image.pack()


def _box(bm: bmesh.types.BMesh, axis: int) -> tuple[float, float]:
    values = [v.co[axis] for v in bm.verts]
    return min(values), max(values)


def mirror(obj: bpy.types.Object, fix: Mirror) -> None:
    axis = "xyz".index(fix.axis)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    lo, hi = _box(bm, axis)
    centre = (lo + hi) / 2
    plane = Vector((0, 0, 0))
    plane[axis] = centre
    no = Vector((0, 0, 0))
    no[axis] = -fix.keep          # clear_outer drops the side the normal points to
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=plane, plane_no=no,
                           clear_outer=True)
    copy = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])["geom"]
    flip = Matrix.Translation(plane) @ Matrix.Diagonal([-1 if i == axis else 1 for i in range(3)] + [1]) \
        @ Matrix.Translation(-plane)
    bmesh.ops.transform(bm, matrix=flip, verts=[e for e in copy if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.reverse_faces(bm, faces=[e for e in copy if isinstance(e, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if abs(v.co[axis] - centre) < WELD * 2], dist=WELD)
    bm.to_mesh(obj.data)
    bm.free()


def _inside(face: bmesh.types.BMFace, box: tuple[float, float, float, float], above: float) -> bool:
    c = face.calc_center_median()
    return box[0] <= c.x <= box[1] and box[2] <= c.y <= box[3] and c.z > above


def _cut(bm: bmesh.types.BMesh, box: tuple[float, float, float, float], above: float) -> None:
    """A clean cut at `above` through what stands in the box, so a part comes off whole."""
    pad = 0.02
    region = [f for f in bm.faces if any(box[0] - pad <= v.co.x <= box[1] + pad and box[2] - pad <= v.co.y <= box[3] + pad
                                         for v in f.verts)]
    if region:
        geom = list({v for f in region for v in f.verts}) + list({e for f in region for e in f.edges}) + region
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, above), plane_no=(0, 0, 1))


def replace(obj: bpy.types.Object, fix: Replace) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    _cut(bm, fix.source, fix.above)
    _cut(bm, fix.target, fix.above)
    gone = [f for f in bm.faces if _inside(f, fix.target, fix.above)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    take = [f for f in bm.faces if _inside(f, fix.source, fix.above)]
    geom = list({v for f in take for v in f.verts}) + list({e for f in take for e in f.edges}) + take
    copy = bmesh.ops.duplicate(bm, geom=geom)["geom"]
    bmesh.ops.translate(bm, vec=(fix.offset[0], fix.offset[1], 0),
                        verts=[e for e in copy if isinstance(e, bmesh.types.BMVert)])
    bm.to_mesh(obj.data)
    bm.free()


def _blur(a: np.ndarray, r: int) -> np.ndarray:
    """A box blur of radius r along both axes, twice (close to a gaussian), edges clamped."""
    for _ in range(2):
        for axis in (0, 1):
            padded = np.concatenate([np.repeat(np.take(a, [0], axis), r + 1, axis), a,
                                     np.repeat(np.take(a, [-1], axis), r, axis)], axis)
            s = np.cumsum(padded, axis)
            hi = np.take(s, np.arange(2 * r + 1, s.shape[axis]), axis)
            lo = np.take(s, np.arange(0, s.shape[axis] - 2 * r - 1), axis)
            a = (hi - lo) / (2 * r + 1)
    return a


# A hot texel: this bright, this saturated, its hue between these (degrees; orange to yellow).
HOT = {"value": 0.8, "saturation": 0.5, "hue": (15.0, 60.0)}


def _covered(obj: bpy.types.Object, box: tuple[float, ...], w: int, h: int) -> np.ndarray:
    """Which texels the faces whose centres lie in `box` cover (their uv triangles, filled)."""
    x0, y0, z0, x1, y1, z1 = box
    mask = np.zeros((h, w), bool)
    me = obj.data
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    jj, ii = np.mgrid[0:h, 0:w]
    for tri in me.loop_triangles:
        c = me.polygons[tri.polygon_index].center
        if not (x0 <= c.x <= x1 and y0 <= c.y <= y1 and z0 <= c.z <= z1):
            continue
        p = np.array([uv[i].uv for i in tri.loops]) * (w, h) - 0.5
        lo = np.floor(p.min(0)).astype(int).clip(0, (w - 1, h - 1))
        hi = np.ceil(p.max(0)).astype(int).clip(0, (w - 1, h - 1))
        xs, ys = ii[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1], jj[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]
        (ax, ay), (bx, by), (cx, cy) = p
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-12:
            continue
        a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d
        b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d
        inside = (a >= -0.02) & (b >= -0.02) & (a + b <= 1.02)
        mask[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1] |= inside
    return mask


def melt(obj: bpy.types.Object, spec: Melt) -> None:
    mat = obj.data.materials[0]
    albedo = maps(mat)["albedo"]
    a = texels(albedo)
    w, h = albedo.size
    rgb = a[..., :3]
    hi, lo = rgb.max(-1), rgb.min(-1)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.degrees(np.arctan2(math.sqrt(3) * (g - b), 2 * r - g - b)) % 360
    hot = (hi > HOT["value"]) & ((hi - lo) / np.maximum(hi, 1e-6) > HOT["saturation"]) \
        & (hue > HOT["hue"][0]) & (hue < HOT["hue"][1]) & _covered(obj, spec.box, w, h)
    glow = np.zeros_like(a)
    glow[..., :3] = np.where(hot[..., None], rgb, 0.0)
    glow[..., 3] = 1.0
    image = bpy.data.images.new("emissive", w, h, alpha=True)
    image.pixels.foreach_set(glow.astype(np.float32).ravel())
    image.pack()
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    mat["melt"] = True


def polish(obj: bpy.types.Object) -> None:
    """Shades the model and its head, and sharpens their one shared material's maps once."""
    for part in _parts(obj):
        _shade(part)
    me = obj.data
    found = maps(me.materials[0]) if me.materials else {}
    if "albedo" in found:
        a = texels(found["albedo"])
        rgb = a[..., :3]
        a[..., :3] = np.clip(rgb + CRISP * (rgb - _blur(rgb, 1)), 0, 1)
        _store(found["albedo"], a)
    if "orm" in found:
        a = texels(found["orm"])
        a[..., 1] = np.where(a[..., 2] > 0.5, np.maximum(a[..., 1] * GLOSS, 0.08), a[..., 1])
        _store(found["orm"], a)


LUMA = np.array([0.2126, 0.7152, 0.0722])


def tone(obj: bpy.types.Object, t: Tone) -> None:
    """Scales the colour map's light and colour (Tone)."""
    found = maps(obj.data.materials[0]) if obj.data.materials else {}
    if t == Tone() or "albedo" not in found:
        return
    a = texels(found["albedo"])
    rgb = a[..., :3]
    grey = (rgb @ LUMA)[..., None]
    a[..., :3] = np.clip((grey + (rgb - grey) * t.colour) * t.light, 0, 1)
    _store(found["albedo"], a)


def _shade(obj: bpy.types.Object) -> None:
    me = obj.data
    if me.has_custom_normals:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for p in me.polygons:
        p.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in bm.edges:
        e.smooth = not (e.is_boundary or (len(e.link_faces) == 2 and e.calc_face_angle(0) > SHARP))
    bm.to_mesh(me)
    bm.free()
    weighted = obj.modifiers.new("weighted", "WEIGHTED_NORMAL")
    weighted.keep_sharp = True
    weighted.weight = 100
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=weighted.name)


def _parts(obj: bpy.types.Object) -> list[bpy.types.Object]:
    return [obj, *obj.children_recursive]


def _points(obj: bpy.types.Object) -> np.ndarray:
    return np.array([p.matrix_world @ v.co for p in _parts(obj) for v in p.data.vertices])


def _pad(pts: np.ndarray) -> np.ndarray:
    low = pts[:, 2].min()
    return pts[pts[:, 2] <= low + PAD * (pts[:, 2].max() - low)]


def span(building: str) -> tuple[int, int]:
    """The building's tiles along x and y (qc.SPANS for a rectangle, else its square `tiles`)."""
    tiles = qc.SPECS[building]["tiles"]
    return qc.SPANS.get(building, (tiles, tiles))


def fit(obj: bpy.types.Object, tiles: int | tuple[int, int], whole: bool = False) -> None:
    """`whole`: all of it fits its tiles, not only its pad (a part reaching past the pad that never turns)."""
    w, h = tiles if isinstance(tiles, tuple) else (tiles, tiles)
    pts = _points(obj)
    pad = pts if whole else _pad(pts)
    lo, hi = pad.min(0), pad.max(0)
    k = min((w - EDGE) / (hi[0] - lo[0]), (h - EDGE) / (hi[1] - lo[1]))
    centre = (lo + hi) / 2
    m = Matrix.Translation((0, 0, -pts[:, 2].min() * k)) @ Matrix.Scale(k, 4) \
        @ Matrix.Translation((-centre[0], -centre[1], 0))
    obj.data.transform(m)
    obj.data.update()
    for child in obj.children_recursive:
        child.data.transform(Matrix.Scale(k, 4))
        child.data.update()
        child.location = m @ child.location if child.parent is obj else child.location * k
    bpy.context.view_layer.update()


def turn(obj: bpy.types.Object, facing: str) -> None:
    """Turns the model round its up axis so what pointed `facing` points to the game's front."""
    axis = Vector((0, 0, 0))
    axis["xyz".index(facing[1])] = -1.0 if facing[0] == "-" else 1.0
    obj.data.transform(Matrix.Rotation(FRONT - math.atan2(axis.y, axis.x), 4, "Z"))
    obj.data.update()


def _split(obj: bpy.types.Object, name: str, plane: tuple[Vector, Vector], keep: Callable[[Vector], bool],
           pivot: Callable[[np.ndarray], Vector]) -> bpy.types.Object:
    """Cuts the mesh along `plane` (a point, a normal) and moves the faces whose centres `keep` onto a child `name`,
    its origin at `pivot` (of the cut's corners)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    co, no = plane
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    cut = np.array([v.co for v in bm.verts if abs((v.co - co).dot(no)) < 1e-5])
    at = pivot(cut)
    part = bm.copy()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if keep(f.calc_center_median())], context="FACES")
    bmesh.ops.delete(part, geom=[f for f in part.faces if not keep(f.calc_center_median())], context="FACES")
    for b in (bm, part):
        bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context="VERTS")
    bmesh.ops.translate(part, vec=-at, verts=part.verts)
    bm.to_mesh(obj.data)
    bm.free()
    me = bpy.data.meshes.new(name)
    part.to_mesh(me)
    part.free()
    for m in obj.data.materials:
        me.materials.append(m)
    child = bpy.data.objects.new(name, me)
    for c in obj.users_collection:
        c.objects.link(child)
    child.parent = obj
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.location = at
    bpy.context.view_layer.update()
    return child


def head(obj: bpy.types.Object, above: float, barrel: float | None = None) -> bpy.types.Object:
    """Cuts what stands above `above` off onto a child named `yaw`, its origin on the neck's axis at the cut; with a
    `barrel`, what lies further than that in front of the neck (-y) onto `recoil` under it."""
    def neck(cut: np.ndarray) -> Vector:
        return Vector((*((cut.min(0) + cut.max(0)) / 2)[:2], above))
    gun = _split(obj, "yaw", (Vector((0, 0, above)), Vector((0, 0, 1))), lambda c: c.z > above, neck)
    if barrel is not None:
        _split(gun, "recoil", (Vector((0, -barrel, 0)), Vector((0, 1, 0))), lambda c: c.y < -barrel,
               lambda _: Vector((0, 0, 0)))
    return gun


def moving(obj: bpy.types.Object, part: Moving) -> bpy.types.Object:
    x0, y0, x1, y1 = part.box
    centre = Vector(((x0 + x1) / 2, (y0 + y1) / 2, part.above))
    if part.under < math.inf:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, part.under),
                               plane_no=(0, 0, 1))
        bm.to_mesh(obj.data)
        bm.free()
    return _split(obj, part.name, (Vector((0, 0, part.above)), Vector((0, 0, 1))),
                  lambda c: part.above < c.z < part.under and x0 <= c.x <= x1 and y0 <= c.y <= y1, lambda _: centre)


def _keys(motion: Motion, z: float, a: float) -> list[tuple[float, str, float]]:
    if isinstance(motion, Spin):
        return [(0.0, "rotation_euler", a), (motion.seconds, "rotation_euler", a + 2 * math.pi)]
    if isinstance(motion, Bob):
        return [(0.0, "location", z), (motion.seconds / 2, "location", z + motion.rise), (motion.seconds, "location", z)]
    turn = math.radians(motion.degrees)
    return [(0.0, "rotation_euler", a), (motion.seconds / 4, "rotation_euler", a + turn),
            (motion.seconds * 3 / 4, "rotation_euler", a - turn), (motion.seconds, "rotation_euler", a)]


def animate(node: bpy.types.Object, motion: Motion | tuple[Motion, ...], clip: str) -> None:
    """Keys `motion` from where the node rests into an action on the NLA track `clip` (the glb's clip of that name)."""
    fps = bpy.context.scene.render.fps
    z, a = node.location.z, node.rotation_euler.z
    motions = motion if isinstance(motion, tuple) else (motion,)
    keys = [k for m in motions for k in _keys(m, z, a)]
    spins = {"rotation_euler"} if any(isinstance(m, Spin) for m in motions) else set()
    node.animation_data_create()
    action = bpy.data.actions.new(f"{node.name}.{clip}")
    node.animation_data.action = action
    end = 1
    for seconds, path, value in keys:
        frame = 1 + round(seconds * fps)
        end = max(end, frame)
        getattr(node, path)[2] = value
        node.keyframe_insert(data_path=path, index=2, frame=frame)
    bag = anim_utils.action_get_channelbag_for_slot(action, node.animation_data.action_slot)
    for fc in bag.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR" if fc.data_path in spins else "BEZIER"
    node.animation_data.action = None
    node.location.z, node.rotation_euler.z = z, a
    track = node.animation_data.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 1, action)
    strip.name = clip
    strip.frame_end = end


def budget(building: str) -> int:
    return round(qc.SPECS[building]["tris"] * SLACK)


def triangles(obj: bpy.types.Object) -> int:
    total = 0
    for part in _parts(obj):
        part.data.calc_loop_triangles()
        total += len(part.data.loop_triangles)
    return total


def check(obj: bpy.types.Object, building: str) -> list[str]:
    w, h = span(building)
    tris = triangles(obj)
    fails = []
    if tris > budget(building):
        fails.append(f"triangles {tris} > {budget(building)}")
    pad = _pad(_points(obj))
    for axis, n in ((0, w), (1, h)):
        wide = float(np.ptp(pad[:, axis]))
        if wide > n - EDGE + 0.01:
            fails.append(f"{wide:.2f} m wide along {'xy'[axis]} > {n - EDGE:.2f} m for {n} tiles")
    return fails


# A paint: a texel this saturated and this bright; a building with less than PAINTED of its map so painted is bare.
INK = {"saturation": 0.35, "value": 0.25, "painted": 0.01}


def ink(obj: bpy.types.Object) -> str | None:
    """Its most used paint as an sRGB hex: the mean of the texels in the commonest 30° of hue, or None if bare metal."""
    found = maps(obj.data.materials[0]) if obj.data.materials else {}
    if "albedo" not in found:
        return None
    rgb = texels(found["albedo"])[..., :3].reshape(-1, 3)
    hi, lo = rgb.max(1), rgb.min(1)
    sat = (hi - lo) / np.maximum(hi, 1e-6)
    paint = rgb[(sat > INK["saturation"]) & (hi > INK["value"])]
    if len(paint) < INK["painted"] * len(rgb):
        return None
    r, g, b = paint[:, 0], paint[:, 1], paint[:, 2]
    hue = np.degrees(np.arctan2(math.sqrt(3) * (g - b), 2 * r - g - b)) % 360
    bins = np.bincount((hue // 10).astype(int) % 36, minlength=36)
    near = np.convolve(np.concatenate([bins[-1:], bins, bins[:1]]), np.ones(3), "valid")
    centre = (int(np.argmax(near)) * 10 + 5) % 360
    chosen = paint[np.abs((hue - centre + 180) % 360 - 180) <= 15]
    mean = np.clip(chosen.mean(0), 0, 1)
    return "#" + "".join(f"{round(float(c) * 255):02x}" for c in mean)


def export(obj: bpy.types.Object, building: str, path: str) -> None:
    for kind, image in maps(obj.data.materials[0]).items():
        image.name = f"{building}_{kind}"
    colour = ink(obj)
    if colour:
        obj["ink"] = colour
    for o in bpy.data.objects:
        o.select_set(o in _parts(obj))
    clips = any(o.animation_data and o.animation_data.nla_tracks for o in _parts(obj))
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_image_format="AUTO", use_selection=True,
                              export_animations=clips, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                              export_extras=True)


def thin(obj: bpy.types.Object, most: int) -> None:
    """Collapses edges until the model has at most `most` triangles; a model within `most` is left alone."""
    n = triangles(obj)
    if n <= most:
        return
    mod = obj.modifiers.new("thin", "DECIMATE")
    mod.ratio = most * 0.98 / n
    mod.use_collapse_triangulate = True
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    obj.modifiers.remove(mod)
    old = obj.data
    obj.data = me
    bpy.data.meshes.remove(old)


def take(path: str, spec: Take, building: str) -> bpy.types.Object:
    """load → turn → repairs → thin → head → polish → fit."""
    obj = load(path)
    if spec.head or spec.facing:
        turn(obj, spec.head.facing if spec.head else spec.facing)
    for fix in spec.fixes:
        if isinstance(fix, Mirror):
            mirror(obj, fix)
        else:
            replace(obj, fix)
    thin(obj, int(budget(building) * (THIN if spec.head or spec.moving else 1)))
    if spec.melt:
        melt(obj, spec.melt)
    if spec.head:
        head(obj, spec.head.above, spec.head.barrel)
    parts = [(moving(obj, part), part) for part in spec.moving]
    polish(obj)
    tone(obj, spec.tone)
    fit(obj, span(building), spec.whole)
    for node, part in parts:
        animate(node, part.motion, part.clip)
    return obj
