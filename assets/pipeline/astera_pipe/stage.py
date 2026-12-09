"""
The review stage: the same light, cameras and colour management for every building, so a model is judged against the
others and against the game, never against a flattering render.

- beauty: studio key / fill / rim over Blender's bundled CC0 studio HDRI (Poly Haven), the game's 55° view, close.
- clay: one neutral material, so form and bevels are judged without paint.
- wire: the clay with its triangles drawn, so density is judged.
- game_far / game_near: the game's own camera at the phone's real scale (28 and 64 device px a tile: 350 css px across
  25 and 11 tiles at DPR 2), the size a player sees it.
- silhouette: game_far as a black shape on white (handbook AN-03: the silhouette is the fastest read).

Colour management is ACES 1.3, the tone curve three.js draws the game with (R3F's ACESFilmic default).
"""
from __future__ import annotations

import math
import os

import bpy
from mathutils import Euler, Vector

from .parts import Kit

PITCH = math.radians(55)
YAW = math.radians(45)
FOV_Y = math.radians(26)
FAR_PX, NEAR_PX = 256, 384
FAR_TILE_PX, NEAR_TILE_PX = 28, 64
# The game's sun (BaseScene.tsx: three.js (-16, 34, 24), Y up) in Blender's Z-up axes.
SUN_DIR = Vector((-16, -24, 34)).normalized()


def _studio_hdri() -> str:
    return os.path.join(bpy.utils.system_resource("DATAFILES"), "studiolights", "world", "studio.exr")


def _world(strength: float) -> None:
    scene = bpy.context.scene
    w = bpy.data.worlds.get("stage") or bpy.data.worlds.new("stage")
    nt = w.node_tree
    nt.nodes.clear()
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(_studio_hdri(), check_existing=True)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    scene.world = w


def _light(name: str, kind: str, energy: float, direction: Vector, size: float = 4.0, colour=(1, 1, 1)) -> bpy.types.Object:
    data = bpy.data.lights.get(name) or bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = colour
    if kind == "AREA":
        data.size = size
    obj = bpy.data.objects.get(name) or bpy.data.objects.new(name, data)
    if obj.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(obj)
    obj.location = direction * 12
    obj.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    return obj


def lights() -> None:
    """Key from the game's sun side, a soft fill from the opposite side, a rim from behind for the edges."""
    _world(1.0)
    _light("key", "SUN", 3.2, SUN_DIR, colour=(1.0, 0.97, 0.92))
    _light("fill", "AREA", 450, Vector((0.8, -0.5, 0.45)).normalized(), size=8, colour=(0.85, 0.9, 1.0))
    _light("rim", "AREA", 600, Vector((0.3, 0.9, 0.5)).normalized(), size=6, colour=(0.9, 0.95, 1.0))
    sun = bpy.data.lights["key"]
    sun.angle = math.radians(2)


def ground() -> bpy.types.Object:
    obj = bpy.data.objects.get("ground")
    if obj is not None:
        return obj
    bpy.ops.mesh.primitive_plane_add(size=60)
    obj = bpy.context.active_object
    obj.name = "ground"
    m = bpy.data.materials.new("ground")
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.11, 0.115, 0.12, 1)
    bsdf.inputs["Roughness"].default_value = 0.85
    obj.data.materials.append(m)
    return obj


def _back() -> Vector:
    # The game's camera direction from its target (cameraView.ts backOf(ISO)), in Blender's axes.
    return Vector((math.sin(YAW) * math.cos(PITCH), -math.cos(YAW) * math.cos(PITCH), math.sin(PITCH)))


def _aim(cam: bpy.types.Object, target: Vector, distance: float) -> None:
    cam.location = target + _back() * distance
    cam.rotation_euler = (-_back()).to_track_quat("-Z", "Y").to_euler()


def game_camera(tiles: int, px_per_tile: float = FAR_TILE_PX, px: int = FAR_PX) -> bpy.types.Object:
    """The game's camera (FOV 26°, pitched 55°, turned 45°) at the distance that draws a tile `px_per_tile` px."""
    data = bpy.data.cameras.get("game") or bpy.data.cameras.new("game")
    data.sensor_fit = "VERTICAL"
    data.angle_y = FOV_Y
    data.clip_end = 500
    cam = bpy.data.objects.get("game") or bpy.data.objects.new("game", data)
    if cam.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(cam)
    visible = px / px_per_tile
    distance = visible / 2 / math.tan(FOV_Y / 2)
    _aim(cam, Vector((0, 0, tiles * 0.25)), distance)
    bpy.context.view_layer.update()
    return cam


def _beauty_camera(tiles: int, top: float) -> bpy.types.Object:
    data = bpy.data.cameras.get("beauty") or bpy.data.cameras.new("beauty")
    data.lens = 70
    cam = bpy.data.objects.get("beauty") or bpy.data.objects.new("beauty", data)
    if cam.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(cam)
    reach = max(tiles * 1.15, top * 1.3)
    _aim(cam, Vector((0, 0, top * 0.38)), reach * 2.9)
    return cam


def _override(name: str, wire: bool) -> bpy.types.Material:
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.5, 0.5, 0.5, 1)
    bsdf.inputs["Roughness"].default_value = 0.6
    if wire:
        wf = nt.nodes.new("ShaderNodeWireframe")
        wf.use_pixel_size = True
        wf.inputs["Size"].default_value = 1.0
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        a = next(i for i in mix.inputs if i.name == "A" and i.type == "RGBA")
        b = next(i for i in mix.inputs if i.name == "B" and i.type == "RGBA")
        a.default_value = (0.55, 0.55, 0.55, 1)
        b.default_value = (0.02, 0.02, 0.02, 1)
        nt.links.new(wf.outputs["Fac"], mix.inputs["Factor"])
        nt.links.new(next(o for o in mix.outputs if o.type == "RGBA"), bsdf.inputs["Base Color"])
    return m


def _render(cam: bpy.types.Object, px: int, path: str, override: bpy.types.Material | None = None, transparent: bool = False) -> str:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "ACES 1.3"
    scene.view_settings.look = "None"
    scene.camera = cam
    scene.render.resolution_x = scene.render.resolution_y = px
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.eevee.taa_render_samples = 32
    bpy.context.view_layer.material_override = override
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.context.view_layer.material_override = None
    return path


def _silhouette(source: str, path: str) -> str:
    img = bpy.data.images.load(source, check_existing=False)
    px = list(img.pixels)
    for i in range(0, len(px), 4):
        v = 0.0 if px[i + 3] > 0.5 else 1.0
        px[i:i + 4] = (v, v, v, 1.0)
    out = bpy.data.images.new("silhouette", img.size[0], img.size[1], alpha=True)
    out.pixels.foreach_set(px)
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()
    return path


def render_all(kit: Kit, out_dir: str, tiles: int, beauty_px: int = 1024) -> dict[str, str]:
    os.makedirs(out_dir, exist_ok=True)
    lights()
    floor = ground()
    top = max((o.matrix_world @ Vector(c)).z for o in kit.root_objects() if o.type == "MESH" for c in o.bound_box)
    shots: dict[str, str] = {}
    beauty = _beauty_camera(tiles, top)
    p = lambda n: os.path.join(out_dir, f"{kit.building}-{n}.png")
    shots["beauty"] = _render(beauty, beauty_px, p("beauty"))
    shots["clay"] = _render(beauty, beauty_px, p("clay"), _override("stage.clay", False))
    shots["wire"] = _render(beauty, beauty_px, p("wire"), _override("stage.wire", True))
    shots["game_near"] = _render(game_camera(tiles, NEAR_TILE_PX, NEAR_PX), NEAR_PX, p("game_near"))
    shots["game_far"] = _render(game_camera(tiles), FAR_PX, p("game_far"))
    floor.hide_render = True
    cut = _render(game_camera(tiles), FAR_PX, p("cutout"), transparent=True)
    floor.hide_render = False
    shots["silhouette"] = _silhouette(cut, p("silhouette"))
    os.remove(cut)
    return shots
