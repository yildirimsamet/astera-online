"""
Buildings whose level-1 model comes from an image-to-3D tool (owner 2026-12-10: the owner makes them in Meshy / Tripo
with the prompt in reference-prompts.md, I repair and polish them: astera_pipe/intake.py). `file` is the tool's glb,
kept under assets/source/models/buildings/<id>/take/; the repairs' boxes are in that model's metres as loaded.
Run: assets/pipeline/intake.py. A building listed here is no longer built from its recipe (build.py refuses).
"""
from astera_pipe.intake import Mirror, Replace, Take

TAKES: dict[str, Take] = {
    "command_center": Take("cm.glb"),
    # One chimney came out smaller: the tall one is copied onto it.
    "alloy_refinery": Take("alloy_rafi.glb", (
        Replace(source=(-0.245, -0.05, 0.355, 0.55), above=0.47, offset=(0.399, -0.003), target=(0.16, 0.34, 0.36, 0.54)),
    )),
    # The right side came out flat: the left (its ingot racks) is mirrored onto it.
    "alloy_storage": Take("alloy_storage.glb", (Mirror("x", -1),)),
}
