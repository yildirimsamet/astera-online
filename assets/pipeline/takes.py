"""
Buildings whose level-1 model comes from an image-to-3D tool (owner 2026-12-10: the owner makes them in Meshy / Tripo
with the prompt in reference-prompts.md, I repair and polish them: astera_pipe/intake.py). `file` is the tool's glb,
kept under assets/source/models/buildings/<id>/take/; the repairs' boxes are in that model's metres as loaded.
Run: assets/pipeline/intake.py. A building listed here is no longer built from its recipe (build.py refuses).
"""
from dataclasses import replace

from astera_pipe.intake import Bob, Head, Melt, Mirror, Moving, Replace, Spin, Sway, Take, Tone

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
    # Meshy made it square (1.9 × 1.84) for a 4 × 3 runway: it fits the 3 tiles across, its pads at the front.
    "fleet_hangar": Take("fleet_hangar_v2.glb"),
    "launch_pad": Take("launch_pad.glb"),
    # Its missile noses past the pad and never turns: all of it fits its tiles.
    "intercept_ramp": Take("interception_v2.glb", whole=True),
    "capsule_lab": Take("capsule_v2.glb"),
    "clan_hangar": Take("clan_hangar.glb"),
    # Two of its sides came out a blank wall: the crane side is mirrored onto them (its ore box was on the blank half).
    "mining_dock": Take("mining.glb", (Mirror("y", -1),)),
    "repair_yard": Take("repair_yard_v2.glb"),
    # Its dish scans the sky.
    "research_lab": Take("research.glb", moving=(
        Moving("dish", box=(-0.95, -0.9, -0.35, -0.2), above=0.0, motion=Sway(7.0, 35)),
    )),
    "shipyard": Take("ship_yard_v2.glb"),
    "builder_dock": Take("builder_dock_v2.glb"),
    # Its dish, above the pedestal's neck, sweeps the sky.
    "radar_station": Take("radar_v2.glb", moving=(
        Moving("dish", box=(-0.9, -1.0, 0.9, 0.8), above=-0.18, motion=Spin(8.0)),
    )),
    # The robot arm on its roof swings over the bay.
    "weapons_workshop": Take("weapons_workshop_v2.glb", moving=(
        Moving("arm", box=(-0.3, -0.4, 0.3, 0.75), above=0.16, motion=Sway(6.0, 30)),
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

# One base, one look (owner 2026-12-11: none dull, none dim, none too bright, none too saturated). Every shipped model
# rendered in one light (iso, sun + sky); a take whose seen light is more than 4 % off the set's median, or whose
# saturation is more than 8 % off, is scaled toward it. Measure again after a new take: assets/pipeline/tone.py.
TONES: dict[str, Tone] = {
    "alloy_refinery": Tone(light=1.0, colour=1.11),
    "alloy_storage": Tone(light=0.93, colour=1.0),
    "arc_pylon": Tone(light=0.92, colour=1.0),
    "builder_dock": Tone(light=0.89, colour=1.0),
    "capsule_lab": Tone(light=1.0, colour=0.66),
    "crystal_extractor": Tone(light=1.07, colour=0.74),
    "crystal_storage": Tone(light=1.05, colour=0.81),
    "deuterium_drill": Tone(light=1.1, colour=2.6),
    "deuterium_storage": Tone(light=0.91, colour=1.65),
    "fleet_hangar": Tone(light=0.87, colour=1.31),
    "intercept_ramp": Tone(light=1.0, colour=0.92),
    "launch_pad": Tone(light=1.07, colour=0.66),
    "mining_dock": Tone(light=1.0, colour=0.91),
    "mortar": Tone(light=0.96, colour=1.0),
    "probe_battery": Tone(light=1.05, colour=0.69),
    "radar_station": Tone(light=1.05, colour=1.0),
    "repair_yard": Tone(light=1.21, colour=2.05),
    "research_lab": Tone(light=0.81, colour=0.66),
    "shipyard": Tone(light=1.19, colour=1.48),
    "weapons_workshop": Tone(light=0.95, colour=0.67),
}
TAKES = {k: replace(v, tone=TONES.get(k, Tone())) for k, v in TAKES.items()}
