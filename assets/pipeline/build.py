"""
Build one or more buildings from their recipes, gate them, render the review sheet and write the game model:

    ~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 \
        --python assets/pipeline/build.py -- command_center [more ids] [--no-render] [--force]

Writes assets/source/models/buildings/<id>/: <id>.glb (the game model; then `node tools/v2-buildings.mjs <id>`),
<id>.blend (the finished scene), <id>.qc.json (the gate's report), review/<id>-*.png and <id>-sheet.png.
A model that fails the gate is not exported unless --force. Exit code 1 when any building fails.
"""
from __future__ import annotations

import importlib
import json
import math
import os
import shutil
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from astera_pipe import finish, qc, reference, stage  # noqa: E402
from astera_pipe.export import export_glb  # noqa: E402
from astera_pipe.parts import Kit  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
SOURCE = os.path.join(ROOT, "assets", "source", "models", "buildings")


def _sheet(shots: dict[str, str], path: str) -> None:
    """The review sheet: beauty, clay and wire across the top; the phone-size views and silhouette below."""
    def load(p: str) -> np.ndarray:
        img = bpy.data.images.load(p, check_existing=False)
        a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(img.size[1], img.size[0], 4)
        bpy.data.images.remove(img)
        return a
    top = [load(shots[k]) for k in ("beauty", "clay", "wire")]
    low = [load(shots[k]) for k in ("game_near", "game_far", "silhouette")]
    w = sum(t.shape[1] for t in top)
    h = top[0].shape[0] + max(l.shape[0] for l in low)
    sheet = np.full((h, w, 4), (0.05, 0.055, 0.06, 1.0), dtype=np.float32)
    x = 0
    for t in top:
        sheet[h - t.shape[0]:h, x:x + t.shape[1]] = t
        x += t.shape[1]
    x = 0
    for l in low:
        sheet[0:l.shape[0], x:x + l.shape[1]] = l
        x += l.shape[1] + 16
    out = bpy.data.images.new("sheet", w, h, alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()


def _keep_old(folder: str) -> None:
    """agy's B2 files move to <id>/_b2 the first time, so nothing of the old model is lost."""
    old = os.path.join(folder, "_b2")
    if os.path.isdir(folder) and not os.path.isdir(old) and not os.path.exists(os.path.join(folder, "recipe.lock")):
        files = [f for f in os.listdir(folder) if f != "_b2"]
        if files:
            os.makedirs(old)
            for f in files:
                shutil.move(os.path.join(folder, f), os.path.join(old, f))
    os.makedirs(folder, exist_ok=True)
    open(os.path.join(folder, "recipe.lock"), "w").close()


def build(building: str, render: bool, force: bool) -> list[str]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    recipe = importlib.import_module(f"recipes.{building}")
    kit = Kit(building)
    recipe.build(kit)
    report = qc.audit(kit)
    spec = {**qc.SPECS[building], "tris": qc.budget(qc.SPECS[building], kit.source_tris)}
    fails = qc.gate(report, spec)
    done = finish.finish(kit)
    report["draws_final"] = len(done.meshes)
    report["fails"] = fails
    folder = os.path.join(SOURCE, building)
    _keep_old(folder)
    if render:
        shots = stage.render_all(kit, os.path.join(folder, "review"), spec["tiles"])
        _sheet(shots, os.path.join(folder, f"{building}-sheet.png"))
        seen = reference.match(kit, spec["tiles"], os.path.join(folder, "review"))
        if seen is not None:
            report["picture"] = round(seen.iou, 3)
            report["picture_camera"] = {"yaw": round(math.degrees(seen.fit.yaw), 1),
                                        "elev": round(math.degrees(seen.fit.elev), 1)}
    if not fails or force:
        export_glb(kit, os.path.join(folder, f"{building}.glb"))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(folder, f"{building}.blend"), compress=True)
    with open(os.path.join(folder, f"{building}.qc.json"), "w") as f:
        json.dump(report, f, indent=1)
    keys = [k for k in ("tris", "draws_final", "half", "still", "top", "luminance", "glow", "identity", "picture")
            if k in report]
    print(f"QC {building}: " + "  ".join(f"{k}={report[k]}" for k in keys) + ("  PASS" if not fails else "  FAIL " + "; ".join(fails)))
    return fails


def main() -> None:
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ids = [a for a in args if not a.startswith("--")]
    failed = [b for b in ids if build(b, "--no-render" not in args, "--force" in args)]
    sys.exit(1 if failed else 0)


main()
