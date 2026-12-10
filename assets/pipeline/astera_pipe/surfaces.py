"""
The shared surfaces (owner 2026-12-10): every building is drawn from one small set of photographed metal surfaces,
each kept as its light-and-dark pattern (no colour; a material's tint gives that) and its relief (a normal map).

Writes, for each layer of look.SURFACES:
  - <out>/<name>_detail.webp and <name>_normal.webp: Blender's review materials read these;
  - <web>/detail.webp and normal.webp: all layers stacked top to bottom (layer 0 on top), the game's texture array;
  - <web>/surfaces.json: the layer order, the size and the shading numbers (look.SHADE) the game's shader shares.

Detail is luminance / its mean, stored ×0.5 (the shader doubles it), so a tint shows as given on average.
"""
from __future__ import annotations

import json
import os
import shutil
from dataclasses import replace

import bpy
import numpy as np

from . import look

LIBRARY = os.path.expanduser("~/Desktop/Coding/MyProjects/game-assets/library/models/surfaces")
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def _find(folder: str, *keys: str) -> str | None:
    for f in sorted(os.listdir(folder)):
        low = f.lower()
        if low.endswith((".jpg", ".png")) and any(k in low for k in keys):
            return os.path.join(folder, f)
    return None


def _read(path: str, size: int) -> np.ndarray:
    """An image's stored values (sRGB-encoded for colour maps), size × size × 4, top row first."""
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color"
    img.scale(size, size)
    a = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(size, size, 4)[::-1]


def _linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _photo(s: look.Surface, size: int) -> tuple[np.ndarray, np.ndarray]:
    folder = os.path.join(LIBRARY, s.source or "")
    colour = _find(folder, "color", "albedo")
    normal = _find(folder, "normalgl", "normal-ogl")
    if colour is None or normal is None:
        raise FileNotFoundError(f"{s.name}: no colour or GL normal map in {folder}")
    lum = _linear(_read(colour, size)[..., :3]) @ LUMA
    ao = _find(folder, "-ao.", "_ao.", "ambientocclusion")
    if ao:
        lum = lum * _read(ao, size)[..., 0]
    opacity = _find(folder, "opacity")
    if opacity:
        o = _read(opacity, size)[..., 0]
        lum = lum * o + 0.06 * float(lum.mean()) * (1 - o)  # the holes of a grating: the dark gap behind it
    d = lum / max(1e-6, float(lum.mean()))
    d = np.clip(1 + (d - 1) * s.contrast, 0, 2)
    n = _read(normal, size)[..., :3] * 2 - 1
    n[..., :2] *= s.bump
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
    return d / 2, (n + 1) / 2


def _drawn(s: look.Surface, size: int) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(7)
    flat = np.zeros((size, size, 3), np.float32)
    flat[..., 0:2] = 0.5
    flat[..., 2] = 1.0
    if s.name == "hazard":
        # Diagonal stripes, half yellow (the tint as given) and half near black, softened over a texel; worn a little.
        y, x = np.mgrid[0:size, 0:size].astype(np.float32)
        period = size / 4
        phase = np.mod(x + y, period) / period
        band = np.clip((np.abs(phase - 0.5) - 0.25) * period / 1.5 + 0.5, 0, 1)
        d = 0.04 + (1.0 - 0.04) * band
        d = d * (1 + rng.normal(0, 0.03, (size, size)))
        return np.clip(d, 0, 2) / 2, flat
    d = 1 + rng.normal(0, 0.01, (size, size))
    return d / 2, flat


def _save(a: np.ndarray, path: str, quality: int) -> None:
    """a: h × w × 3 (or h × w grey), top row first, values 0–1 stored as given."""
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, axis=-1)
    h, w = a.shape[:2]
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(a, 0, 1)
    img.pixels.foreach_set(px[::-1].ravel())
    img.file_format = "WEBP"
    img.filepath_raw = path
    img.save(quality=quality)
    bpy.data.images.remove(img)


def build(out: str, web: str, size: int = 512) -> dict:
    os.makedirs(out, exist_ok=True)
    os.makedirs(web, exist_ok=True)
    details, normals = [], []
    for s in look.SURFACES:
        d, n = _photo(s, size) if s.source else _drawn(s, size)
        _save(d, os.path.join(out, f"{s.name}_detail.webp"), 92)
        _save(n, os.path.join(out, f"{s.name}_normal.webp"), 92)
        details.append(d)
        normals.append(n)
    _save(np.concatenate(details, axis=0), os.path.join(web, "detail.webp"), 92)
    _save(np.concatenate(normals, axis=0), os.path.join(web, "normal.webp"), 92)
    meta = {"layers": [s.name for s in look.SURFACES], "size": size, "shade": look.SHADE}
    with open(os.path.join(web, "surfaces.json"), "w") as f:
        json.dump(meta, f, indent=1)
    return meta


RECIPES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "recipes")
SKY = os.path.expanduser("~/Desktop/Coding/MyProjects/game-assets/_sources/ambientcg-dayenvironmenthdri106/"
                         "DayEnvironmentHDRI106_1K_HDR.exr")


def lab(out: str, size: int = 512) -> dict:
    """The surface lab's choices (owner 2026-12-10: a panel to try surfaces, colours and shine on a model, served by
    the dev server, apps/web/src/lib/surfaceLabPlugin.ts): every shipped layer as the game draws it, every library
    surface as photographed (contrast and bump 1), and the table of materials the panel starts from. Never shipped:
    the raw library files may not be redistributed."""
    os.makedirs(out, exist_ok=True)
    candidates = []

    def add(cid: str, name: str, d: np.ndarray, n: np.ndarray) -> None:
        stem = cid.replace(":", "-")
        _save(d, os.path.join(out, f"{stem}_detail.webp"), 92)
        _save(n, os.path.join(out, f"{stem}_normal.webp"), 92)
        candidates.append({"id": cid, "name": name, "detail": f"{stem}_detail.webp", "normal": f"{stem}_normal.webp"})

    # Raw (contrast and bump 1): the panel applies each layer's own, so they stay the owner's to change.
    for s in look.SURFACES:
        raw = replace(s, contrast=1.0, bump=1.0)
        add(f"layer:{s.name}", s.name, *(_photo(raw, size) if s.source else _drawn(raw, size)))
    for folder in sorted(os.listdir(LIBRARY)):
        path = os.path.join(LIBRARY, folder)
        if not (_find(path, "color", "albedo") and _find(path, "normalgl", "normal-ogl")):
            continue
        add(f"lib:{folder}", folder, *_photo(look.Surface(folder, folder, 2.0), size))
    keys = list(look.MATERIALS) + [k for k in look.GROUP_KEYS if k not in look.MATERIALS]
    materials = {}
    for group in look.GROUPS:
        materials[group] = {}
        for key in keys:
            m = look.material(key, group)
            materials[group][key] = {"tint": list(m.base), "metallic": m.metallic, "roughness": m.roughness,
                                     "emission": m.emission, "surface": m.surface, "wear": m.wear}
    models = sorted(f[:-3] for f in os.listdir(RECIPES) if f.endswith(".py") and not f.startswith("_"))
    skies = []
    if os.path.isfile(SKY):
        shutil.copyfile(SKY, os.path.join(out, "sky-day.exr"))
        skies.append({"id": "day", "name": "Gündüz gökyüzü (ambientCG)", "file": "sky-day.exr"})
    meta = {
        "size": size,
        "order": [s.name for s in look.SURFACES],
        "layers": {s.name: {"metres": s.metres, "contrast": s.contrast, "bump": s.bump, "source": s.source}
                   for s in look.SURFACES},
        "candidates": candidates,
        "materials": materials,
        "groupKeys": list(look.GROUP_KEYS),
        "models": models,
        "groups": {b: look.group_of(b) for b in models},
        "skies": skies,
    }
    with open(os.path.join(out, "lab.json"), "w") as f:
        json.dump(meta, f, indent=1, ensure_ascii=False)
    return meta
