"""
Komuta Merkezi (4 × 4), modelled on its modeling sheet assets/source/reference/ref-core-sheet.jpg (owner 2026-12-10:
bright titanium with cobalt-blue armour between): an octagonal titanium body under a wide glass dome on heavy ribs,
big blue armour plates on three faces and the framed gate on the fourth, blue inset panels on the corner faces, a
two-storey command tower with a turning sensor ring, machinery (tanks, grilled units, pipes) in the pad's corners.

Measured from the sheet's front view (pad = 3.8 m): body 1.0 m tall with faces 1.55 m out, dome 2.6 m across and 1 m
high, tower cab 0.9 m across. Bolts, plate frames, grilles and the door's pattern are detail parts: baked as relief.
"""
from __future__ import annotations

import math

from astera_pipe.parts import Kit

PAD_TOP = 0.12
APOTHEM = 1.55                         # the octagon's faces, from the centre
WALL_R = APOTHEM / math.cos(math.pi / 8)
FACE_W = 2 * APOTHEM * math.tan(math.pi / 8)
WALL_H = 1.0
PLINTH = 0.14
DOME_R = 1.3
DOME_H = 1.06
DOME_AT = PAD_TOP + WALL_H
CROWN = 0.42
GATE = -math.pi / 2                    # the gate faces −y: the game camera's lower-left face
AXES = (0.0, math.pi / 2, math.pi)     # the three blue-armoured faces
CORNERS = (math.pi / 4, 3 * math.pi / 4, -3 * math.pi / 4, -math.pi / 4)


def _at(a: float, r: float, t: float = 0.0) -> tuple[float, float]:
    """A point `r` out along angle `a`, moved `t` sideways along the face (counter-clockwise)."""
    return r * math.cos(a) - t * math.sin(a), r * math.sin(a) + t * math.cos(a)


def _bolt(k: Kit, a: float, r: float, t: float, z: float) -> None:
    x, y = _at(a, r + 0.01, t)
    k.box((0.02, 0.05, 0.05), at=(x, y, z - 0.025), mat="steel", bevel=0.008, rot=a)


def _frame(k: Kit, a: float, r: float, w: float, z0: float, h: float, mat: str = "plate") -> None:
    """A raised frame round a panel on a wall facing `a`, its face `r` out (detail: baked)."""
    for t in (-w / 2, w / 2):
        x, y = _at(a, r + 0.012, t)
        k.box((0.024, 0.05, h), at=(x, y, z0), mat=mat, bevel=0.008, rot=a)
    for z in (z0, z0 + h - 0.05):
        x, y = _at(a, r + 0.012)
        k.box((0.024, w + 0.05, 0.05), at=(x, y, z), mat=mat, bevel=0.008, rot=a)


def _pad(k: Kit) -> None:
    k.pad(4, height=PAD_TOP, mat="plate")
    edge = 2 - k.MARGIN
    for a in (0.0, math.pi / 2, math.pi, -math.pi / 2):
        for t in (-1.15, 0.0, 1.15):
            # The kerb round the pad, in segments.
            x, y = _at(a, edge - 0.11, t)
            k.box((0.2, 1.05, 0.07), at=(x, y, PAD_TOP), mat="alu", bevel=0.02, rot=a)
    for a in CORNERS:
        # The corner blocks with their amber lights.
        x, y = _at(a, (edge - 0.2) * math.sqrt(2))
        k.box((0.34, 0.34, 0.09), at=(x, y, PAD_TOP), mat="plate", bevel=0.03, rot=a + math.pi / 4)
        x, y = _at(a, (edge - 0.06) * math.sqrt(2))
        k.strip((0.03, 0.16, 0.05), at=(x, y, PAD_TOP + 0.02), mat="amber", rot=a)
    with k.detail():
        for i in range(4):
            for j in range(4):
                # Floor plates, one a tile.
                k.box((0.86, 0.86, 0.02), at=(-1.5 + i, -1.5 + j, PAD_TOP), mat="plate", bevel=0.01)


def _body(k: Kit) -> None:
    k.prism(8, WALL_R + 0.05, PLINTH, at=(0, 0, PAD_TOP), mat="gunmetal", bevel=0.02)
    k.prism(8, WALL_R, WALL_H - PLINTH - 0.1, at=(0, 0, PAD_TOP + PLINTH), mat="alu", bevel=0.02)
    k.prism(8, WALL_R + 0.03, 0.1, at=(0, 0, PAD_TOP + WALL_H - 0.1), mat="plate", bevel=0.02, r_top=WALL_R - 0.06)
    for a in [i * math.pi / 4 + math.pi / 8 for i in range(8)]:
        # Pilasters at the octagon's corners.
        x, y = _at(a, WALL_R - 0.02)
        k.box((0.12, 0.16, WALL_H - 0.12), at=(x, y, PAD_TOP + 0.02), mat="plate", bevel=0.025, rot=a)
    for a in CORNERS:
        # The corner faces: a blue inset panel up high, a dark recessed panel below.
        x, y = _at(a, APOTHEM + 0.02)
        k.box((0.05, FACE_W * 0.62, 0.24), at=(x, y, PAD_TOP + 0.6), mat="paint_plate", bevel=0.015, rot=a)
        k.box((0.04, FACE_W * 0.68, 0.26), at=(x, y, PAD_TOP + PLINTH + 0.08), mat="panel", bevel=0.01, rot=a)
        with k.detail():
            _frame(k, a, APOTHEM + 0.045, FACE_W * 0.62 + 0.06, PAD_TOP + 0.57, 0.3)
            for t in (-0.32, 0.32):
                _bolt(k, a, APOTHEM + 0.065, t, PAD_TOP + 0.84)
                _bolt(k, a, APOTHEM + 0.065, t, PAD_TOP + 0.62)
            _frame(k, a, APOTHEM + 0.04, FACE_W * 0.68 + 0.06, PAD_TOP + PLINTH + 0.05, 0.32, mat="gunmetal")
    for a in AXES:
        # Heavy blue armour on three faces, climbing onto the dome's collar.
        x, y = _at(a, APOTHEM + 0.18)
        k.wedge((0.42, FACE_W * 0.78, WALL_H - 0.02), at=(x, y, PAD_TOP), mat="paint_plate", slope=0.75, rot=a)
        x, y = _at(a, APOTHEM + 0.26)
        k.box((0.06, FACE_W * 0.82, 0.12), at=(x, y, PAD_TOP), mat="gunmetal", bevel=0.015, rot=a)


def _gate(k: Kit) -> None:
    x, y = _at(GATE, APOTHEM + 0.12)
    k.box((0.3, FACE_W * 0.86, WALL_H - 0.06), at=(x, y, PAD_TOP), mat="plate", bevel=0.03, rot=GATE)
    x, y = _at(GATE, APOTHEM + 0.3)
    k.gate(0.62, 0.7, at=(x, y, PAD_TOP), facing=GATE, depth=0.14, frame="alu", door="gunmetal")
    with k.detail():
        # The door's pattern: a raised outline across both leaves and the seam between them.
        for t, z, w, h in ((0.0, 0.12, 0.4, 0.04), (0.0, 0.56, 0.4, 0.04), (-0.22, 0.16, 0.04, 0.4),
                           (0.22, 0.16, 0.04, 0.4), (0.0, 0.1, 0.03, 0.52)):
            x, y = _at(GATE, APOTHEM + 0.3, t)
            k.box((0.02, w, h), at=(x, y, PAD_TOP + z), mat="gunmetal", bevel=0.006, rot=GATE)


def _dome(k: Kit) -> None:
    k.band(DOME_R + 0.1, 0.16, 0.18, at=(0, 0, DOME_AT - 0.08), mat="plate", sides=32)
    k.ribbed_dome(DOME_R, DOME_H, at=(0, 0, DOME_AT), ribs=16, hoops=2, crown=CROWN, mat="alu", rib_w=0.08,
                  rib_t=0.06, faceted=True)


def _shoulders(k: Kit) -> None:
    # Blue armour caps on the dome's collar over the four axis faces, leaning onto the glass.
    for a in (*AXES, GATE):
        x, y = _at(a, DOME_R - 0.04)
        k.wedge((0.34, 0.62, 0.24), at=(x, y, DOME_AT + 0.06), mat="paint_plate", slope=0.7, rot=a)


def _tower(k: Kit) -> None:
    base = DOME_AT + DOME_H * math.sin(math.acos(CROWN / DOME_R))
    k.prism(8, 0.48, 0.08, at=(0, 0, base - 0.02), mat="plate", bevel=0.02)
    k.prism(8, 0.33, 0.26, at=(0, 0, base + 0.06), mat="alu", bevel=0.02)
    with k.detail():
        for a in (0.0, math.pi / 2, math.pi, -math.pi / 2):
            _frame(k, a, 0.305, 0.14, base + 0.1, 0.18)
    cab = base + 0.32
    k.prism(8, 0.46, 0.12, at=(0, 0, cab), mat="paint_plate", bevel=0.02)
    k.prism(8, 0.43, 0.14, at=(0, 0, cab + 0.12), mat="glass", bevel=0.01)
    k.prism(8, 0.46, 0.12, at=(0, 0, cab + 0.26), mat="plate", bevel=0.02, r_top=0.3)
    top = cab + 0.38
    k.cyl(0.06, 0.12, at=(0, 0, top), mat="gunmetal", sides=8)
    k.cyl(0.035, 0.85, at=(0, 0, top + 0.12), mat="steel", sides=8, r_top=0.014, bevel=0.0)
    k.cyl(0.03, 0.04, at=(0, 0, top + 0.97), mat="cyan", sides=8, bevel=0.0)
    ring = k.node("sensor_ring", at=(0, 0, top + 0.3))
    k.band(0.17, 0.035, 0.035, at=(0, 0, 0), mat="steel", sides=12, parent=ring)
    k.box((0.36, 0.035, 0.035), at=(0, 0, 0), mat="steel", bevel=0.008, parent=ring)
    k.spin(ring, "idle", seconds=10)
    k.cyl(0.02, 0.5, at=(0.16, 0.12, top - 0.02), mat="steel", sides=6, bevel=0.0)
    k.cyl(0.025, 0.035, at=(0.16, 0.12, top + 0.48), mat="amber", sides=6, bevel=0.0)


def _machines(k: Kit) -> None:
    for i, a in enumerate(CORNERS):
        tx, ty = _at(a, 2.0, 0.28)
        bx, by = _at(a, 2.0, -0.3)
        if i != 1:
            # A tank with a domed cap, piped into the wall.
            k.cyl(0.16, 0.36, at=(tx, ty, PAD_TOP), mat="steel", sides=12)
            k.dome(0.16, 0.08, at=(tx, ty, PAD_TOP + 0.36), mat="steel", sides=12, rings=2)
            k.cyl(0.17, 0.04, at=(tx, ty, PAD_TOP + 0.24), mat="gunmetal", sides=12)
            wx, wy = _at(a, APOTHEM + 0.04, 0.2)
            k.pipe([(tx, ty, PAD_TOP + 0.3), (tx, ty, PAD_TOP + 0.46), (wx, wy, PAD_TOP + 0.46)], r=0.035)
        else:
            k.box((0.26, 0.26, 0.2), at=(tx, ty, PAD_TOP), mat="gunmetal", bevel=0.02, rot=a)
        # A grilled unit, piped into the wall.
        k.box((0.3, 0.32, 0.26), at=(bx, by, PAD_TOP), mat="plate", bevel=0.025, rot=a)
        wx, wy = _at(a, APOTHEM + 0.04, -0.3)
        k.pipe([(bx, by, PAD_TOP + 0.2), (wx, wy, PAD_TOP + 0.2)], r=0.03)
        with k.detail():
            gx, gy = _at(a, 2.0 + 0.15, -0.3)
            for z in (0.06, 0.11, 0.16):
                k.box((0.02, 0.22, 0.028), at=(gx, gy, PAD_TOP + z), mat="gunmetal", bevel=0.004, rot=a)


def build(k: Kit) -> None:
    _pad(k)
    _body(k)
    _gate(k)
    _dome(k)
    _shoulders(k)
    _tower(k)
    _machines(k)
