"""
Buildings whose level-1 model comes from an image-to-3D tool (owner 2026-12-10: the owner makes them in Meshy / Tripo
with the prompt in reference-prompts.md, I repair and polish them: astera_pipe/intake.py). `file` is the tool's glb,
kept under assets/source/models/buildings/<id>/take/; the repairs' boxes are in that model's metres as loaded.
Run: assets/pipeline/intake.py. A building listed here is no longer built from its recipe (build.py refuses).
"""
from astera_pipe.intake import Bob, Head, Melt, Mirror, Moving, Replace, Spin, Sway, Take

TAKES: dict[str, Take] = {
    "command_center": Take("cm.glb"),
    # One chimney came out smaller: the tall one is copied onto it. Its furnace and crucible run with molten alloy.
    "alloy_refinery": Take("alloy_rafi.glb", (
        Replace(source=(-0.245, -0.05, 0.355, 0.55), above=0.47, offset=(0.399, -0.003), target=(0.16, 0.34, 0.36, 0.54)),
    ), melt=Melt((-0.1, -0.4, -0.2, 0.65, 0.7, 0.6))),
    # Made again with a focal point (glowing ingots, stepped heights; owner 2026-12-10).
    "alloy_storage": Take("alloy_storage_v2.glb"),
    # Its crystals grew in one corner, the rest a plain block: that corner is mirrored round the drill tower.
    # Its drill bit turns and digs into the crystals (owner 2026-12-10).
    "crystal_extractor": Take("crystal_raf.glb", (Mirror("x", 1), Mirror("y", -1)), moving=(
        Moving("drill", box=(-0.11, -0.11, 0.11, 0.11), above=-0.47, under=-0.1, motion=(Spin(1.6), Bob(1.6, -0.07))),
    )),
    "crystal_storage": Take("crystal_storage.glb"),
    "deuterium_drill": Take("deuterium_raf.glb"),
    "deuterium_storage": Take("deuterium_storage.glb"),
    # Its back came out a blank wall: the door side is mirrored onto it.
    "fleet_hangar": Take("hangar.glb", (Mirror("y", -1),)),
    "launch_pad": Take("launch_pad.glb"),
    "intercept_ramp": Take("intercept_battery.glb"),
    # Its back came out a blank glass box: the capsule bay is mirrored onto it.
    "capsule_lab": Take("capsul.glb", (Mirror("y", -1),)),
    "clan_hangar": Take("clan_hangar.glb"),
    # Two of its sides came out a blank wall: the crane side is mirrored onto them (its ore box was on the blank half).
    "mining_dock": Take("mining.glb", (Mirror("y", -1),)),
    "repair_yard": Take("repair_yard.glb"),
    # Its dish scans the sky.
    "research_lab": Take("research.glb", moving=(
        Moving("dish", box=(-0.95, -0.9, -0.35, -0.2), above=0.0, motion=Sway(7.0, 35)),
    )),
    "shipyard": Take("ship_yard.glb"),
    # Its arm swings over the bench.
    "weapons_workshop": Take("weapons_workshop.glb", moving=(
        Moving("arm", box=(-0.3, 0.05, 0.3, 0.65), above=0.17, motion=Sway(6.0, 25)),
    )),
    # Stands as a plain tower (owner 2026-12-10: no hatches, no rising).
    "arc_pylon": Take("tesla.glb"),
    # Guns: the head turns on the game's yaw node, cut at its neck; its barrels kick back when it fires.
    "probe_battery": Take("probe_battery.glb", head=Head(above=-0.19, facing="-x", barrel=0.31)),
    "bastion": Take("bastion.glb", head=Head(above=0.03, facing="-x", barrel=0.42)),
    "thorn": Take("thorn.glb", head=Head(above=0.11, facing="-x", barrel=0.31)),
    "harpoon": Take("harpoon.glb", head=Head(above=-0.15, facing="-y", barrel=0.42)),
    "mortar": Take("mortar.glb", head=Head(above=0.0, facing="-y")),
}
