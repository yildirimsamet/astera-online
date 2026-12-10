"""
The art direction as data (owner 2026-12-09): premium sci-fi industrial military. Bright brushed aluminium and silver
bodies, dark gunmetal secondary structure, restrained cyan energy and amber warning lights, strong material separation.
One coherent base, but every group of buildings wears its own identity colour, so a building is known by eye from far
("Bütün modeller buna benzerse hiçbir şey ayırt edilemez").

Colours are linear RGB (what Blender and glTF factors take); `srgb()` reads the hex a designer writes.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, replace


def srgb(hex_colour: str) -> tuple[float, float, float]:
    """A designer's sRGB hex as linear RGB."""
    h = hex_colour.lstrip("#")
    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))  # type: ignore[return-value]


def to_srgb(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    def enc(c: float) -> float:
        c = min(1.0, max(0.0, c))
        return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return tuple(enc(c) for c in rgb)  # type: ignore[return-value]


def luminance(rgb: tuple[float, float, float]) -> float:
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]


def _lab(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    r, g, b = rgb
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    def f(t: float) -> float:
        return t ** (1 / 3) if t > 216 / 24389 else (24389 / 27 * t + 16) / 116
    fx, fy, fz = f(x), f(y), f(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def delta_e(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    """CIE76 colour difference: about 2 is just visible, 25 and more reads as another colour."""
    return math.dist(_lab(a), _lab(b))


@dataclass(frozen=True)
class Surface:
    """A photographed (or drawn) surface every building shares: its light-and-dark pattern and its bumps, no colour.

    `source` is its folder in the game-assets library (models/surfaces/<source>); None = drawn by surfaces.py.
    `metres`: one repeat of it covers this much of a building. `contrast` 1 = as photographed. `bump` scales its relief.
    """
    name: str
    source: str | None
    metres: float
    contrast: float = 1.0
    bump: float = 1.0


# The layers, in the order the game's texture array holds them (an index rides on every corner: never reorder, append).
# Owner-picked 2026-12-10 after renders at game scale; CC0 ambientCG unless noted (FreePBR: free in games, no
# redistribution of the raw files, credit asked).
SURFACES: tuple[Surface, ...] = (
    Surface("flat", None, 2.0),                                  # lights, glass: clean
    Surface("brushed", "ambientcg-metal009", 2.0, 1.6),          # brushed aluminium
    Surface("cast", "ambientcg-metal046a", 2.0, 1.2),            # gunmetal, mottled
    Surface("paint", "ambientcg-metal049a", 2.0, 1.4),           # painted metal: takes any colour
    Surface("plates", "ambientcg-metalplates001", 2.4, 1.3, 2.0),     # riveted armour plates
    Surface("rivets", "ambientcg-metalplates003", 2.4, 1.3, 2.0),     # plates, rivet rows
    Surface("panels", "ambientcg-metalplates005", 2.0, 1.3, 2.0),     # dark panel grid
    Surface("tread", "freepbr-steelplate1", 1.2, 1.0),           # anti-slip floor (FreePBR)
    Surface("grate", "ambientcg-fence007a", 0.8, 1.0),           # grating over a dark gap
    Surface("worn", "freepbr-worn-metal4", 2.0, 1.2),            # speckled steel (FreePBR)
    Surface("hazard", None, 0.7),                                # warning stripes
)

# How every surface answers the light, the same in Blender's review and the game's shader (surfaces.json carries it):
# a bevel's chamfer lightens toward `edgeLight` by `edgeMix` × the material's wear (the bright edge lines that make
# hard-surface forms read at phone size); dark detail is rougher by `roughDetail`, edges smoother by `roughEdge`.
SHADE = {"edgeLight": 0.55, "edgeMix": 0.6, "roughDetail": 0.25, "roughEdge": 0.15}


@dataclass(frozen=True)
class Mat:
    """A material: a surface layer tinted `base` (linear), its metal and roughness, its own light, its edge wear."""
    base: tuple[float, float, float]
    metallic: float
    roughness: float
    emission: float = 0.0
    surface: str = "flat"
    wear: float = 0.0


@dataclass(frozen=True)
class Group:
    """A family of buildings: its identity paint and its own light."""
    paint: tuple[float, float, float]
    accent: tuple[float, float, float]
    members: tuple[str, ...]


# The shared library: every building draws from these, so the base reads as one set.
# Titanium and gunmetal (owner 2026-12-10 "parlak titanium, agresif"): real metal, nearly fully metallic. Metal shows
# what it mirrors, so it is lit by the game's studio (apps/web/src/v2base/studioLight.ts: dark room, hard light strips),
# which gives it bright streaks and dark sides. (Half-metallic 0.55, the first try, read as grey plastic.) Lights take
# their glow as their colour: what they give is tint × emission.
MATERIALS: dict[str, Mat] = {
    "alu": Mat(srgb("#c3c8cf"), 0.95, 0.26, 0.0, "brushed", 1.0),      # brushed aluminium, the main body
    "plate": Mat(srgb("#b2b8c0"), 0.92, 0.32, 0.0, "plates", 1.0),     # riveted aluminium armour
    "rivet": Mat(srgb("#bcc1c8"), 0.9, 0.32, 0.0, "rivets", 1.0),     # plates with rivet rows
    "steel": Mat(srgb("#b8bdc4"), 0.95, 0.2, 0.0, "worn", 0.6),        # silver steel: rails, barrels, rods
    "gunmetal": Mat(srgb("#5c636d"), 0.85, 0.32, 0.0, "cast", 1.0),     # dark secondary structure
    "panel": Mat(srgb("#4d535c"), 0.8, 0.4, 0.0, "panels", 0.8),     # dark panelled walls
    "tread": Mat(srgb("#8d939b"), 0.85, 0.4, 0.0, "tread", 0.5),       # decks and steps
    "grate": Mat(srgb("#6b717a"), 0.8, 0.45, 0.0, "grate", 0.3),        # vents, walkways
    "graphite": Mat(srgb("#4a4d52"), 0.15, 0.74, 0.0, "cast", 0.3),    # matte composite
    "ceramic": Mat(srgb("#d8d8d2"), 0.0, 0.55, 0.0, "paint", 0.6),     # heat tiles, white panels
    "recess": Mat(srgb("#3a3d43"), 0.3, 0.82, 0.0, "cast", 0.0),       # vents, gaps, holes
    "glass": Mat(srgb("#1c3e56"), 0.0, 0.04, 0.3, "flat", 0.0),      # reflects; a faint inner light, not a lamp
    "hazard": Mat(srgb("#e3b021"), 0.2, 0.5, 0.0, "hazard", 0.6),      # painted warning stripes
    "cyan": Mat(srgb("#45d6ff"), 0.0, 0.3, 3.0, "flat"),
    "amber": Mat(srgb("#ffa21f"), 0.0, 0.3, 3.0, "flat"),
    "red": Mat(srgb("#ff3b2b"), 0.0, 0.3, 3.0, "flat"),
}

GROUPS: dict[str, Group] = {
    "core": Group(srgb("#2d4f86"), srgb("#45d6ff"), ("command_center", "builder_dock", "clan_hangar", "energy_wall")),
    "alloy": Group(srgb("#c4621f"), srgb("#ffa21f"), ("alloy_refinery", "alloy_storage", "mining_dock")),
    "crystal": Group(srgb("#5fb4e0"), srgb("#7fd0ff"), ("crystal_extractor", "crystal_storage")),
    "deuterium": Group(srgb("#6aa832"), srgb("#78ff52"), ("deuterium_drill", "deuterium_storage")),
    "defence": Group(srgb("#b0262c"), srgb("#ff3b2b"),
                     ("bastion", "harpoon", "mortar", "thorn", "intercept_ramp", "arc_pylon")),
    "tech": Group(srgb("#7446c4"), srgb("#b77bff"),
                  ("research_lab", "capsule_lab", "weapons_workshop", "radar_station", "probe_battery")),
    "army": Group(srgb("#2f9e9a"), srgb("#ffa21f"), ("shipyard", "fleet_hangar", "launch_pad", "repair_yard")),
    "traps": Group(srgb("#e0b020"), srgb("#ff3b2b"), ("plasma_mine", "pulse_spring", "emp_trap")),
}

# Group-coloured materials: `paint` is the identity, `paint_plate` armour plates in it, `paint_dark` its shadowed
# trim, `accent` its own light.
GROUP_KEYS = ("paint", "paint_plate", "paint_dark", "accent")


def group_of(building: str) -> str:
    for name, g in GROUPS.items():
        if building in g.members:
            return name
    raise KeyError(f"{building} has no group in look.GROUPS")


def material(key: str, group: str) -> Mat:
    """A library material, the group ones in this group's colours."""
    g = GROUPS[group]
    if key == "paint":
        return Mat(g.paint, 0.55, 0.3, 0.0, "paint", 1.0)
    if key == "paint_plate":
        return Mat(g.paint, 0.55, 0.3, 0.0, "plates", 1.0)
    if key == "paint_dark":
        return Mat(tuple(c * 0.45 for c in g.paint), 0.4, 0.48, 0.0, "paint", 0.8)  # type: ignore[arg-type]
    if key == "accent":
        return Mat(g.accent, 0.0, 0.3, 3.0, "flat")
    return MATERIALS[key]


def material_name(key: str, group: str) -> str:
    return f"{key}.{group}" if key in GROUP_KEYS else key


def key_of(name: str) -> str:
    """The library key a material name stands for (`paint.core` → `paint`)."""
    return name.split(".")[0]


def with_base(m: Mat, base: tuple[float, float, float]) -> Mat:
    return replace(m, base=base)
