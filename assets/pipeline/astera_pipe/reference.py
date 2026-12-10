"""
Model to the picture (owner 2026-12-10): each building has a concept picture (assets/source/reference/ref-<group>.png,
one image per group, buildings left to right). This finds the building in its picture, recovers the picture's camera
from the building's square pad (its left, front and right corners), renders the model with that camera and scores how
much of the two silhouettes overlap (intersection over union). A recipe is shaped until the score is high, then judged
by eye on the side-by-side sheet: the picture's proportions, not a guess.

The pictures are drawn with an orthographic-looking camera lower than the game's (about 33° up, not 55°): the match
uses the picture's camera, the game renders the game's.
"""
from __future__ import annotations

import math
import os
from collections import deque
from dataclasses import dataclass

import bpy
import numpy as np

from .parts import Kit

HERE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PICTURES = os.path.join(HERE, "assets", "source", "reference")

# building → (picture, its place counted from the left, the panel it is read in: x0, y0, x1, y1 or the whole picture).
# Buildings without a picture take their group's style. The Command Center has its own modeling sheet (owner
# 2026-12-10): main view in the framed left panel, top/front/side views and close-ups beside it.
Box = tuple[int, int, int, int] | None
REFS: dict[str, tuple[str, int, Box]] = {
    "command_center": ("ref-core-sheet.jpg", 0, (40, 40, 1330, 1490)), "builder_dock": ("ref-core.png", 1, None), "clan_hangar": ("ref-core.png", 2, None),
    "alloy_refinery": ("ref-alloy.png", 0, None), "alloy_storage": ("ref-alloy.png", 1, None), "mining_dock": ("ref-alloy.png", 2, None),
    "crystal_extractor": ("ref-crystal.png", 0, None), "crystal_storage": ("ref-crystal.png", 1, None),
    "deuterium_drill": ("ref-deuterium.png", 0, None), "deuterium_storage": ("ref-deuterium.png", 1, None),
    "bastion": ("ref-defence.png", 0, None), "mortar": ("ref-defence.png", 1, None), "harpoon": ("ref-defence.png", 2, None),
    "research_lab": ("ref-tech.png", 0, None), "radar_station": ("ref-tech.png", 1, None), "weapons_workshop": ("ref-tech.png", 2, None),
    "shipyard": ("ref-army.png", 0, None), "fleet_hangar": ("ref-army.png", 1, None), "launch_pad": ("ref-army.png", 2, None),
    "plasma_mine": ("ref-traps.png", 0, None), "pulse_spring": ("ref-traps.png", 1, None), "emp_trap": ("ref-traps.png", 2, None),
}
BACKGROUND = 194.0  # the grey the model is shown on beside its picture


@dataclass(frozen=True)
class Fit:
    """An orthographic camera: turned `yaw`, raised `elev` (radians), `scale` px a metre, the origin at (u0, v0) px."""
    yaw: float
    elev: float
    scale: float
    u0: float
    v0: float
    residual: float


def _axes(yaw, elev):
    right = np.stack([np.cos(yaw), np.sin(yaw), np.zeros_like(yaw)], -1)
    up = np.stack([-np.sin(yaw) * np.sin(elev), np.cos(yaw) * np.sin(elev), np.cos(elev)], -1)
    return right, up


def read_rgb(path: str) -> np.ndarray:
    """A picture as H × W × 3 (0–255, top row first)."""
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3] * 255.0


def ground(rgb: np.ndarray) -> float:
    """The picture's flat grey: the middle of its border's greys."""
    grey = rgb.mean(2)
    return float(np.median(np.concatenate([grey[0], grey[-1], grey[:, 0], grey[:, -1]])))


def object_mask(rgb: np.ndarray) -> np.ndarray:
    """Everything that is not the flat grey ground: darker or lighter by more than a shadow, or coloured."""
    grey = rgb.mean(2)
    colour = rgb.max(2) - rgb.min(2)
    raw = (np.abs(grey - ground(rgb)) > 22) | (colour > 18)
    # A 3 × 3 majority clears speckle at the soft shadow's edge.
    pad = np.pad(raw, 1)
    votes = sum(pad[1 + dy:pad.shape[0] - 1 + dy, 1 + dx:pad.shape[1] - 1 + dx].astype(np.int8)
                for dy in (-1, 0, 1) for dx in (-1, 0, 1))
    return votes >= 5


def _flood(mask: np.ndarray, seeds: list[tuple[int, int]]) -> np.ndarray:
    h, w = mask.shape
    seen = np.zeros_like(mask)
    q = deque(s for s in seeds if mask[s])
    for s in q:
        seen[s] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    return seen


def blobs(mask: np.ndarray, min_area: int = 4000) -> list[np.ndarray]:
    """Each building in the picture as its own filled mask, left to right (found at half size, then scaled back)."""
    small = mask[::2, ::2]
    h, w = small.shape
    border = [(y, x) for y in range(h) for x in (0, w - 1)] + [(y, x) for x in range(w) for y in (0, h - 1)]
    outside = _flood(~small, border)
    solid = ~outside
    left = solid.copy()
    found = []
    while left.any():
        y, x = np.argwhere(left)[0]
        part = _flood(left, [(int(y), int(x))])
        left &= ~part
        if part.sum() * 4 >= min_area:
            found.append(part)
    found.sort(key=lambda m: np.argwhere(m)[:, 1].min())
    return [np.repeat(np.repeat(m, 2, 0), 2, 1)[:mask.shape[0], :mask.shape[1]] for m in found]


def pad_corners(mask: np.ndarray) -> np.ndarray:
    """The pad's left, front and right corners where they meet the ground (x, y px), from the lower half of the shape."""
    pts = np.argwhere(mask)
    top, bottom = pts[:, 0].min(), pts[:, 0].max()
    low = pts[pts[:, 0] >= top + (bottom - top) * 0.45]

    def side(sign: int) -> tuple[float, float]:
        edge = (low[:, 1] * sign).max()
        near = low[low[:, 1] * sign >= edge - 1]
        return float(near[:, 1].mean()), float(near[:, 0].max())

    front = low[low[:, 0] >= bottom - 1]
    return np.array([side(-1), (float(front[:, 1].mean()), float(bottom)), side(1)])


def fit_camera(corners: np.ndarray, half: float) -> Fit:
    """The orthographic camera that puts the pad's (−h,−h), (h,−h), (h,h) ground corners on `corners` (least squares)."""
    yaw, elev = np.meshgrid(np.radians(np.arange(20, 70.01, 0.25)), np.radians(np.arange(12, 80.01, 0.25)))
    right, up = _axes(yaw.ravel(), elev.ravel())
    ground = np.array([(-half, -half, 0.0), (half, -half, 0.0), (half, half, 0.0)])
    xs = ground @ right.T   # 3 × N
    ys = -(ground @ up.T)
    px, py = corners[:, 0:1], corners[:, 1:2]
    dx, dy = xs - xs.mean(0), ys - ys.mean(0)
    s = ((px - px.mean()) * dx + (py - py.mean()) * dy).sum(0) / np.maximum((dx * dx + dy * dy).sum(0), 1e-9)
    u0 = px.mean() - s * xs.mean(0)
    v0 = py.mean() - s * ys.mean(0)
    err = ((px - u0 - s * xs) ** 2 + (py - v0 - s * ys) ** 2).sum(0)
    err[s <= 0] = np.inf
    i = int(err.argmin())
    return Fit(float(yaw.ravel()[i]), float(elev.ravel()[i]), float(s[i]), float(u0[i]), float(v0[i]), float(err[i]))


def camera(fit: Fit, size: tuple[int, int]) -> bpy.types.Object:
    w, h = size
    data = bpy.data.cameras.get("picture") or bpy.data.cameras.new("picture")
    data.type = "ORTHO"
    big = max(w, h)
    data.ortho_scale = big / fit.scale
    data.shift_x = -(fit.u0 - w / 2) / big
    data.shift_y = (fit.v0 - h / 2) / big
    data.clip_end = 500
    cam = bpy.data.objects.get("picture") or bpy.data.objects.new("picture", data)
    if cam.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(cam)
    back = (math.sin(fit.yaw) * math.cos(fit.elev), -math.cos(fit.yaw) * math.cos(fit.elev), math.sin(fit.elev))
    cam.location = tuple(60 * c for c in back)
    cam.rotation_euler = (math.pi / 2 - fit.elev, 0.0, fit.yaw)
    bpy.context.view_layer.update()
    return cam


def _render(cam: bpy.types.Object, size: tuple[int, int], path: str) -> np.ndarray:
    """The view as RGBA 0–1 (top row first), the ground left out."""
    scene = bpy.context.scene
    hidden = [o for o in scene.objects if o.type == "MESH" and o.name == "ground" and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "ACES 1.3"
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.eevee.taa_render_samples = 16
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in hidden:
        o.hide_render = False
    img = bpy.data.images.load(path, check_existing=False)
    px = np.empty(size[0] * size[1] * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(size[1], size[0], 4)[::-1]


def silhouette(kit: Kit, fit: Fit, size: tuple[int, int], path: str) -> np.ndarray:
    return _render(camera(fit, size), size, path)[..., 3] > 0.5


def iou(a: np.ndarray, b: np.ndarray) -> float:
    union = (a | b).sum()
    return float((a & b).sum() / union) if union else 1.0


@dataclass(frozen=True)
class Match:
    iou: float
    fit: Fit
    sheet: str


def _save(rgb: np.ndarray, path: str) -> None:
    h, w = rgb.shape[:2]
    img = bpy.data.images.new("match", w, h, alpha=True)
    rgba = np.concatenate([rgb[::-1] / 255.0, np.ones((h, w, 1))], 2).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def match(kit: Kit, tiles: int, out_dir: str) -> Match | None:
    """Render `kit` with its picture's camera; write <id>-match.png: picture | model | overlap (red: picture only,
    blue: model only). None when the building has no picture."""
    if kit.building not in REFS:
        return None
    name, place, box = REFS[kit.building]
    rgb = read_rgb(os.path.join(PICTURES, name))
    if box is not None:
        rgb = rgb[box[1]:box[3], box[0]:box[2]]
    shape = blobs(object_mask(rgb))[place]
    ys, xs = np.nonzero(shape)
    margin = int(0.08 * max(np.ptp(xs), np.ptp(ys)))
    y0, y1 = max(0, ys.min() - margin), min(rgb.shape[0], ys.max() + margin)
    x0, x1 = max(0, xs.min() - margin), min(rgb.shape[1], xs.max() + margin)
    want = shape[y0:y1, x0:x1]
    # Only this building: a neighbour reaching into the crop is painted over with the background.
    picture = np.where(want[..., None], rgb[y0:y1, x0:x1], BACKGROUND)
    found = fit_camera(pad_corners(want), half=tiles / 2 - Kit.MARGIN)
    size = (x1 - x0, y1 - y0)
    os.makedirs(out_dir, exist_ok=True)
    shot = _render(camera(found, size), size, os.path.join(out_dir, f"{kit.building}-picture-cam.png"))
    got = shot[..., 3] > 0.5
    model = shot[..., :3] * 255 * shot[..., 3:4] + BACKGROUND * (1 - shot[..., 3:4])
    over = np.full(picture.shape, 235.0)
    over[want & got] = (120, 120, 120)
    over[want & ~got] = (220, 60, 50)
    over[~want & got] = (50, 110, 220)
    sheet = os.path.join(out_dir, f"{kit.building}-match.png")
    _save(np.concatenate([picture, model, over], 1), sheet)
    return Match(iou(want, got), found, sheet)
