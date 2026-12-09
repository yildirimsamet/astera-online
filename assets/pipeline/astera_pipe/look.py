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
class Mat:
    base: tuple[float, float, float]
    metallic: float
    roughness: float
    emission: float = 0.0
    glow: tuple[float, float, float] = (0.0, 0.0, 0.0)


@dataclass(frozen=True)
class Group:
    """A family of buildings: its identity paint and its own light."""
    paint: tuple[float, float, float]
    accent: tuple[float, float, float]
    members: tuple[str, ...]


# The shared library: every building draws from these, so the base reads as one set.
# Metal is set below fully metallic on purpose: a fully metallic surface has no diffuse light and shows only what it
# mirrors, and under a phone game's sky and sun that reads near black (seen in the pilot's first render, 2026-12-09).
# Brushed aluminium keeps a bright diffuse body with a strong sheen instead, as stylised-real strategy games paint it.
MATERIALS: dict[str, Mat] = {
    "alu": Mat(srgb("#d3d6db"), 0.55, 0.32),          # brushed aluminium, the main body
    "steel": Mat(srgb("#b4b9c0"), 0.75, 0.26),        # silver steel: rails, barrels, rods
    "gunmetal": Mat(srgb("#59606a"), 0.5, 0.44),     # dark secondary structure
    "graphite": Mat(srgb("#4a4d52"), 0.15, 0.74),    # matte composite
    "ceramic": Mat(srgb("#d8d8d2"), 0.0, 0.55),      # heat tiles, white panels
    "recess": Mat(srgb("#3a3d43"), 0.3, 0.82),       # vents, gaps, holes
    "glass": Mat(srgb("#2c5470"), 0.0, 0.08, 0.6, srgb("#3fbfff")),
    "hazard": Mat(srgb("#e3b021"), 0.2, 0.5),        # painted warning stripes
    "cyan": Mat(srgb("#8de9ff"), 0.0, 0.3, 3.0, srgb("#45d6ff")),
    "amber": Mat(srgb("#ffc061"), 0.0, 0.3, 3.0, srgb("#ffa21f")),
    "red": Mat(srgb("#ff6a5a"), 0.0, 0.3, 3.0, srgb("#ff3b2b")),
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
    "army": Group(srgb("#6b7a3a"), srgb("#ffa21f"), ("shipyard", "fleet_hangar", "launch_pad", "repair_yard")),
    "traps": Group(srgb("#e0b020"), srgb("#ff3b2b"), ("plasma_mine", "pulse_spring", "emp_trap")),
}

# Group-coloured materials: `paint` is the identity, `paint_dark` its shadowed trim, `accent` its own light.
GROUP_KEYS = ("paint", "paint_dark", "accent")


def group_of(building: str) -> str:
    for name, g in GROUPS.items():
        if building in g.members:
            return name
    raise KeyError(f"{building} has no group in look.GROUPS")


def material(key: str, group: str) -> Mat:
    """A library material, the group ones in this group's colours."""
    g = GROUPS[group]
    if key == "paint":
        return Mat(g.paint, 0.35, 0.45)
    if key == "paint_dark":
        return Mat(tuple(c * 0.45 for c in g.paint), 0.45, 0.5)  # type: ignore[arg-type]
    if key == "accent":
        return Mat(tuple(min(1.0, c * 0.8 + 0.2) for c in g.accent), 0.0, 0.3, 3.0, g.accent)  # type: ignore[arg-type]
    return MATERIALS[key]


def material_name(key: str, group: str) -> str:
    return f"{key}.{group}" if key in GROUP_KEYS else key


def key_of(name: str) -> str:
    """The library key a material name stands for (`paint.core` → `paint`)."""
    return name.split(".")[0]


def with_base(m: Mat, base: tuple[float, float, float]) -> Mat:
    return replace(m, base=base)
