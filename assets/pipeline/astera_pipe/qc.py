"""
The quality gate every building passes before it reaches the game: footprint, budget, the game's nodes and clips, and
the art direction in numbers (not too dark, light used sparingly, the group's identity colour visible). Surfaces are
weighed by how much of them the player's camera sees (pitched 55°, turned any way), so a dark floor nobody sees does
not count like a roof everybody does.
"""
from __future__ import annotations

import math

import bpy
from mathutils import Vector

from . import look
from .parts import Kit

PITCH = math.radians(55)
# Footprint (tiles), the clips and nodes the game plays and aims, from the game's model list and rig (2026-12-09).
_T = {
    "alloy_refinery": (3, ("work",), ()), "alloy_storage": (3, ("idle",), ()), "arc_pylon": (2, ("rise", "idle"), ()),
    "bastion": (3, ("fire", "idle"), ("yaw", "pitch")), "builder_dock": (2, ("idle",), ()),
    "capsule_lab": (3, ("idle",), ()), "clan_hangar": (3, ("idle",), ()), "command_center": (4, ("idle",), ()),
    "crystal_extractor": (3, ("work",), ()), "crystal_storage": (3, ("idle",), ()),
    "deuterium_drill": (3, ("work",), ()), "deuterium_storage": (3, ("idle",), ()), "emp_trap": (2, ("trigger",), ()),
    "energy_wall": (1, ("open",), ()), "fleet_hangar": (4, ("open", "idle"), ()),
    "harpoon": (3, ("idle", "fire"), ("yaw", "pitch")), "intercept_ramp": (3, ("fire",), ()),
    "launch_pad": (3, ("open",), ()), "mining_dock": (3, ("work",), ()),
    "mortar": (3, ("idle", "fire"), ("yaw", "pitch")), "plasma_mine": (1, ("trigger",), ()),
    "probe_battery": (2, ("fire", "idle"), ("yaw", "pitch")), "pulse_spring": (1, ("trigger",), ()),
    "radar_station": (3, ("idle",), ("yaw",)), "repair_yard": (3, ("work",), ()), "research_lab": (3, ("idle",), ()),
    "shipyard": (3, ("work",), ()), "thorn": (3, ("fire", "idle"), ("yaw", "pitch")),
    "weapons_workshop": (3, ("work",), ()),
}
# Budgets per footprint (mid-poly, one material): what a phone draws for a base of ~60 buildings.
_TRIS = {1: 1500, 2: 3500, 3: 7000, 4: 10000}
SPECS = {k: {"tiles": t, "clips": c, "nodes": n, "tris": _TRIS[t], "reach": 0.0} for k, (t, c, n) in _T.items()}
# Rectangular buildings (owner 2026-12-11), tiles along x then y as the game's `spanOf` (rules grid.ts SHAPES); the
# rest are their `tiles` square. Their budget stays their long side's.
SPANS: dict[str, tuple[int, int]] = {"fleet_hangar": (4, 3)}
for _gun in ("bastion", "harpoon", "mortar", "thorn", "probe_battery"):
    SPECS[_gun]["reach"] = 0.45  # a barrel may reach past the edge when it turns

DARK = 0.13       # the seen surface's mean albedo luminance (linear) may not fall below this
GLOWING = 0.08    # at most this share of the seen surface gives light
LIGHT = 1.0       # emission from here up is a light (a strip, a lamp); below it a window's faint inner glow
IDENTITY = 0.06   # at least this share of the seen surface wears the group's colour


def _views() -> list[Vector]:
    return [Vector((math.cos(PITCH) * math.cos(a), math.cos(PITCH) * math.sin(a), math.sin(PITCH)))
            for a in (math.radians(45 + 90 * k) for k in range(4))]


def audit(kit: Kit) -> dict:
    dg = bpy.context.evaluated_depsgraph_get()
    views = _views()
    tris = 0
    lo = Vector((math.inf,) * 3)
    hi = Vector((-math.inf,) * 3)
    seen: dict[str, float] = {}
    owners = set()
    still = 0.0
    for obj in kit.root_objects():
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(dg)
        mesh = ev.to_mesh()
        mesh.calc_loop_triangles()
        tris += len(mesh.loop_triangles)
        mw = ev.matrix_world
        normal_m = mw.to_3x3().inverted().transposed()
        p = obj.parent
        while p is not None and p.name not in kit.moving and p is not kit.root:
            p = p.parent
        owner = p or kit.root
        owners.add(owner.name)
        for v in mesh.vertices:
            w = mw @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
            if owner is kit.root:
                still = max(still, abs(w.x), abs(w.y))
        for poly in mesh.polygons:
            n = (normal_m @ poly.normal).normalized()
            area = poly.area * mw.to_3x3().determinant() ** (2 / 3)
            weight = sum(max(0.0, n.dot(v)) for v in views) / len(views)
            name = obj.material_slots[poly.material_index].material.name if obj.material_slots else "none"
            seen[name] = seen.get(name, 0.0) + area * weight
        ev.to_mesh_clear()
    total = sum(seen.values()) or 1.0
    lum = sum(look.luminance(look.material(look.key_of(n), kit.group).base) * a for n, a in seen.items() if n != "none") / total
    glow = sum(a for n, a in seen.items() if n != "none" and look.material(look.key_of(n), kit.group).emission >= LIGHT) / total
    identity = sum(a for n, a in seen.items() if look.key_of(n) in look.GROUP_KEYS) / total
    clips = sorted({t.name for o in kit.root_objects() if o.animation_data for t in o.animation_data.nla_tracks})
    return {
        "building": kit.building, "group": kit.group, "tris": tris, "draws": len(owners),
        "half": round(max(-lo.x, hi.x, -lo.y, hi.y), 3) if tris else 0.0,
        "still": round(still, 3), "top": round(hi.z, 3) if tris else 0.0, "below": round(max(0.0, -lo.z), 3) if tris else 0.0,
        "nodes": sorted(kit.moving), "clips": clips, "materials": sorted(seen),
        "luminance": round(lum, 3), "glow": round(glow, 3), "identity": round(identity, 3),
        "seen": {k: round(v / total, 3) for k, v in sorted(seen.items(), key=lambda kv: -kv[1])},
    }


def budget(spec: dict, source_tris: int | None) -> int:
    """The triangles a building may draw: its footprint's budget, or as many as an adopted model came with (adopt.py:
    adopting never adds triangles, and cutting a finished model down is a remake, not an adoption)."""
    return max(spec["tris"], source_tris or 0)


def gate(report: dict, spec: dict) -> list[str]:
    fails = []
    # What stands still keeps inside the footprint; a moving barrel may reach `reach` past it as it turns.
    limit = spec["tiles"] / 2 - 0.05
    if report["still"] > limit:
        fails.append(f"footprint: half {report['still']:.2f} > {limit:.2f}")
    if report["half"] > limit + spec.get("reach", 0.0):
        fails.append(f"footprint: a moving part reaches {report['half']:.2f} > {limit + spec.get('reach', 0.0):.2f}")
    if report["tris"] > spec["tris"]:
        fails.append(f"triangles {report['tris']} > {spec['tris']}")
    for c in spec["clips"]:
        if c not in report["clips"]:
            fails.append(f"clip {c} missing")
    for n in spec["nodes"]:
        if n not in report["nodes"]:
            fails.append(f"node {n} missing")
    if report["luminance"] < DARK:
        fails.append(f"too dark: seen albedo {report['luminance']:.3f} < {DARK}")
    if report["glow"] > GLOWING:
        fails.append(f"emissive: {report['glow']:.0%} of the seen surface > {GLOWING:.0%}")
    if report["identity"] < IDENTITY:
        fails.append(f"identity colour: {report['identity']:.0%} of the seen surface < {IDENTITY:.0%}")
    return fails
