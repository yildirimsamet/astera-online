"""
Take level-1 building models from the image-to-3D tool into the game (takes.py, astera_pipe/intake.py):

    ~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 \
        --python assets/pipeline/intake.py -- alloy_storage [more ids] [--no-render] [--force]

Reads assets/source/models/buildings/<id>/take/<file> (copied there from ~/Downloads/meshy_convert the first time),
writes <id>.glb (then `node tools/v2-buildings.mjs <id>`) and review/<id>-*.png. A model that fails its check is
not exported unless --force. Exit code 1 when any fails.
"""
from __future__ import annotations

import os
import shutil
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from astera_pipe import intake, stage  # noqa: E402
from astera_pipe.export import keep_old  # noqa: E402
from astera_pipe.parts import Kit  # noqa: E402
from astera_pipe.qc import SPECS  # noqa: E402
from takes import TAKES  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
SOURCE = os.path.join(ROOT, "assets", "source", "models", "buildings")
INBOX = os.path.expanduser("~/Downloads/meshy_convert")


def run(building: str, render: bool, force: bool) -> list[str]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = TAKES[building]
    folder = os.path.join(SOURCE, building)
    keep_old(folder)
    raw = os.path.join(folder, "take", spec.file)
    if not os.path.exists(raw):
        os.makedirs(os.path.dirname(raw), exist_ok=True)
        shutil.copyfile(os.path.join(INBOX, spec.file), raw)
    obj = intake.take(raw, spec.fixes, building)
    fails = intake.check(obj, building)
    obj.data.calc_loop_triangles()
    print(f"TAKE {building}: tris={len(obj.data.loop_triangles)} budget={intake.budget(building)} "
          f"{'PASS' if not fails else 'FAIL ' + '; '.join(fails)}")
    if not fails or force:
        intake.export(obj, building, os.path.join(folder, f"{building}.glb"))
    if render:
        kit = Kit(building)
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        kit.collection.objects.link(obj)
        obj.parent = kit.root
        stage.render_all(kit, os.path.join(folder, "review"), SPECS[building]["tiles"])
    return fails


def main() -> None:
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ids = [a for a in args if not a.startswith("--")]
    failed = [b for b in ids if run(b, "--no-render" not in args, "--force" in args)]
    sys.exit(1 if failed else 0)


main()
