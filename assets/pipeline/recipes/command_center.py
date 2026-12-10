"""
Komuta Merkezi (4 × 4), modelled on assets/source/reference/ref-core.png (owner 2026-12-10): a squat octagonal
armoured headquarters that nearly fills its pad, navy sloped armour on every face between aluminium buttresses, a
broad glass dome held by aluminium ribs, a gatehouse with a framed gate in front, machinery in the pad's corners and a
central tower with an antenna spire on the crown. Proportions measured from the picture through its fitted camera.

Reads from far: the broad ribbed dome (blue glass) and the spire (silhouette), the navy armour (core group), the
orange pad corners. Idle: the sensor ring on the tower turns.
"""
import math

from astera_pipe.parts import Kit

PAD_TOP = 0.12
APOTHEM = 1.5                          # the armoured octagon's faces, from the centre
WALL_R = APOTHEM / math.cos(math.pi / 8)
WALL_H = 1.0
DOME_R = 1.42
DOME_H = 0.95
DOME_AT = PAD_TOP + WALL_H + 0.12
CROWN = 0.42
GATE = -math.pi / 2                    # the main gate faces −y (toward the game camera's left face)


def _ring(n: int, r: float, phase: float = 0.0):
    for k in range(n):
        a = phase + 2 * math.pi * k / n
        yield k, a, r * math.cos(a), r * math.sin(a)


def _pad(k: Kit) -> None:
    k.pad(4, height=PAD_TOP, mat="panel")
    edge = 2 - k.MARGIN
    for _, a, x, y in _ring(4, edge - 0.04):
        for t in (-0.62, 0.62):
            # Light slots along each edge, between the corner caps and the building.
            ox, oy = -math.sin(a) * t * edge, math.cos(a) * t * edge
            k.strip((0.03, 0.26, 0.02), at=(x + ox, y + oy, PAD_TOP), mat="cyan", rot=a)
    for _, a, x, y in _ring(4, (edge - 0.2) * math.sqrt(2), math.pi / 4):
        # The orange corner caps.
        k.box((0.34, 0.34, 0.09), at=(x, y, PAD_TOP), mat="hazard", bevel=0.03, taper=0.8)


def _wall(k: Kit) -> None:
    k.prism(8, WALL_R - 0.08, WALL_H, at=(0, 0, PAD_TOP), mat="panel", bevel=0.02)
    k.prism(8, WALL_R + 0.02, 0.1, at=(0, 0, PAD_TOP + WALL_H), mat="gunmetal", bevel=0.03, r_top=WALL_R - 0.06)
    k.band(DOME_R + 0.1, 0.12, 0.2, at=(0, 0, DOME_AT - 0.1), mat="alu", sides=32)
    for _, a, x, y in _ring(8, APOTHEM - 0.12):
        if abs(math.remainder(a - GATE, 2 * math.pi)) < 0.1:
            continue
        # Navy sloped armour on each face; a light slit and a lower aluminium skirt.
        k.wedge((0.42, 0.86, WALL_H - 0.12), at=(x, y, PAD_TOP + 0.16), mat="paint_plate", slope=0.5, rot=a)
        k.box((0.16, 0.9, 0.16), at=((APOTHEM + 0.02) * math.cos(a), (APOTHEM + 0.02) * math.sin(a), PAD_TOP),
              mat="plate", bevel=0.02, rot=a)
        k.strip((0.03, 0.4, 0.03), at=((APOTHEM + 0.1) * math.cos(a), (APOTHEM + 0.1) * math.sin(a), PAD_TOP + 0.2),
                mat="cyan", rot=a)
    for _, a, x, y in _ring(8, WALL_R - 0.04, math.pi / 8):
        # Aluminium buttresses at the octagon's corners.
        k.box((0.34, 0.24, WALL_H + 0.08), at=(x, y, PAD_TOP), mat="plate", bevel=0.025, taper=0.82, rot=a)
        k.box((0.05, 0.12, 0.2), at=(x * 1.1, y * 1.1, PAD_TOP + WALL_H - 0.36), mat="gunmetal", bevel=0.01, rot=a)


def _corners(k: Kit) -> None:
    # Machinery in the pad's corners: a tank, a generator block, a cooling stack, a crate stack.
    for i, a, x, y in _ring(4, 1.62, math.pi / 4):
        if i == 0:
            k.cyl(0.18, 0.5, at=(x, y, PAD_TOP), mat="steel", sides=12)
            k.cyl(0.19, 0.06, at=(x, y, PAD_TOP + 0.34), mat="paint", sides=12)
        elif i == 1:
            k.box((0.4, 0.3, 0.4), at=(x, y, PAD_TOP), mat="gunmetal", bevel=0.025, rot=a)
            k.vent(0.22, 0.16, at=(x + 0.16 * math.cos(a), y + 0.16 * math.sin(a), PAD_TOP + 0.12), facing=a, slats=3)
        elif i == 2:
            k.box((0.32, 0.32, 0.34), at=(x, y, PAD_TOP), mat="plate", bevel=0.02, rot=a)
            k.box((0.24, 0.24, 0.2), at=(x, y, PAD_TOP + 0.34), mat="paint", bevel=0.02, rot=a)
        else:
            k.box((0.38, 0.28, 0.28), at=(x, y, PAD_TOP), mat="gunmetal", bevel=0.02, rot=a)
            k.strip((0.03, 0.2, 0.03), at=(x + 0.19 * math.cos(a), y + 0.19 * math.sin(a), PAD_TOP + 0.16),
                    mat="amber", rot=a)


def _gates(k: Kit) -> None:
    c, s = math.cos(GATE), math.sin(GATE)
    # The gatehouse: a block proud of the front face, a navy sloped roof, the framed gate in its front.
    k.box((0.5, 1.2, WALL_H - 0.08), at=(c * (APOTHEM + 0.02), s * (APOTHEM + 0.02), PAD_TOP), mat="gunmetal",
          bevel=0.03, rot=GATE)
    k.wedge((0.56, 1.3, 0.2), at=(c * (APOTHEM + 0.04), s * (APOTHEM + 0.04), PAD_TOP + WALL_H - 0.08),
            mat="paint_plate", slope=0.5, rot=GATE)
    k.gate(0.52, 0.6, at=(c * (APOTHEM + 0.24), s * (APOTHEM + 0.24), PAD_TOP), facing=GATE, depth=0.12)
    k.strip((0.04, 0.7, 0.012), at=(c * (APOTHEM + 0.38), s * (APOTHEM + 0.38), PAD_TOP), mat="hazard", rot=GATE)
    # A side door on the +x face, the camera's other side.
    k.gate(0.3, 0.38, at=(APOTHEM + 0.08, 0.0, PAD_TOP), facing=0.0, depth=0.1)


def _dome(k: Kit) -> None:
    k.ribbed_dome(DOME_R, DOME_H, at=(0, 0, DOME_AT), ribs=12, hoops=2, crown=CROWN, mat="alu", rib_w=0.09,
                  rib_t=0.06)


def _shoulders(k: Kit) -> None:
    # Navy armour shoulders climbing onto the dome's foot, one over each face but the gate's.
    for _, a, x, y in _ring(8, DOME_R - 0.02):
        if abs(math.remainder(a - GATE, 2 * math.pi)) < 0.1:
            continue
        k.wedge((0.36, 0.5, 0.26), at=(x, y, DOME_AT - 0.06), mat="paint_plate", slope=0.6, rot=a)


def _tower(k: Kit) -> None:
    base = DOME_AT + DOME_H * math.sin(math.acos(CROWN / DOME_R)) + 0.04
    k.prism(8, 0.38, 0.14, at=(0, 0, base), mat="gunmetal", bevel=0.02)
    k.prism(8, 0.3, 0.5, at=(0, 0, base + 0.14), mat="paint_plate", bevel=0.02, r_top=0.24)
    for _, a, x, y in _ring(4, 0.28, math.pi / 4):
        k.box((0.07, 0.12, 0.44), at=(x, y, base + 0.14), mat="plate", bevel=0.012, taper=0.9, rot=a)
    k.prism(8, 0.22, 0.24, at=(0, 0, base + 0.64), mat="alu", bevel=0.015, r_top=0.16)
    ring = k.node("sensor_ring", at=(0, 0, base + 0.5))
    k.band(0.42, 0.06, 0.07, at=(0, 0, 0), mat="steel", sides=16, parent=ring)
    for _, a, x, y in _ring(3, 0.43):
        k.box((0.12, 0.07, 0.1), at=(x, y, -0.02), mat="gunmetal", bevel=0.012, parent=ring, rot=a)
        k.strip((0.02, 0.05, 0.025), at=(x * 1.08, y * 1.08, 0.04), mat="cyan", parent=ring, rot=a)
    k.spin(ring, "idle", seconds=12)
    k.cyl(0.08, 0.36, at=(0, 0, base + 0.88), mat="gunmetal", sides=8)
    k.cyl(0.05, 0.9, at=(0, 0, base + 1.24), mat="steel", sides=8, r_top=0.014, bevel=0.0)
    k.cyl(0.035, 0.05, at=(0, 0, base + 2.14), mat="cyan", sides=8, bevel=0.0)
    # A second, shorter mast and a sensor box on the crown.
    k.cyl(0.022, 0.7, at=(-0.34, 0.14, base), mat="steel", sides=6, bevel=0.0)
    k.cyl(0.03, 0.04, at=(-0.34, 0.14, base + 0.7), mat="amber", sides=6, bevel=0.0)
    k.box((0.2, 0.14, 0.12), at=(0.26, 0.28, base - 0.04), mat="gunmetal", bevel=0.015, rot=0.6)


def build(k: Kit) -> None:
    _pad(k)
    _wall(k)
    _corners(k)
    _gates(k)
    _dome(k)
    _shoulders(k)
    _tower(k)
