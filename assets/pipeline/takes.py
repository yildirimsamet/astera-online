"""
Buildings whose level-1 model comes from an image-to-3D tool (owner 2026-12-10: the owner makes them in Meshy / Tripo
with the prompt in reference-prompts.md, I repair and polish them: astera_pipe/intake.py). `file` is the tool's glb,
kept under assets/source/models/buildings/<id>/take/; the repairs' boxes are in that model's metres as loaded.
Run: assets/pipeline/intake.py. A building listed here is no longer built from its recipe (build.py refuses).
"""
from astera_pipe.intake import Head, Mirror, Replace, Take

TAKES: dict[str, Take] = {
    "command_center": Take("cm.glb"),
    # One chimney came out smaller: the tall one is copied onto it.
    "alloy_refinery": Take("alloy_rafi.glb", (
        Replace(source=(-0.245, -0.05, 0.355, 0.55), above=0.47, offset=(0.399, -0.003), target=(0.16, 0.34, 0.36, 0.54)),
    )),
    # Made again with a focal point (glowing ingots, stepped heights; owner 2026-12-10).
    "alloy_storage": Take("alloy_storage_v2.glb"),
    # Its crystals grew in one corner, the rest a plain block: that corner is mirrored round the drill tower.
    "crystal_extractor": Take("crystal_raf.glb", (Mirror("x", 1), Mirror("y", -1))),
    "crystal_storage": Take("crystal_storage.glb"),
    "deuterium_drill": Take("deuterium_raf.glb"),
    "deuterium_storage": Take("deuterium_storage.glb"),
    # Its back came out a blank wall: the door side is mirrored onto it.
    "fleet_hangar": Take("hangar.glb", (Mirror("y", -1),)),
    "launch_pad": Take("launch_pad.glb"),
    "intercept_ramp": Take("intercept_battery.glb"),
    # Guns: the head turns on the game's yaw node, cut at its neck.
    "bastion": Take("bastion.glb", head=Head(above=0.03, facing="-x")),
    "thorn": Take("thorn.glb", head=Head(above=0.11, facing="-x")),
    "harpoon": Take("harpoon.glb", head=Head(above=-0.15, facing="-y")),
    "mortar": Take("mortar.glb", head=Head(above=0.0, facing="-y")),
}
