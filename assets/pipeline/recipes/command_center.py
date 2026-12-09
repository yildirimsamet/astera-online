"""
Komuta Merkezi (4 × 4): the base's heart and its tallest read. An armoured octagonal keep in two tiers on a square
plinth held by four corner bastions: aluminium armour plates over a gunmetal core, a recessed band of lit command
windows between them, a navy crown (the core group's colour), a domed top and a spire of masts.

Reads from far: the stepped octagon and the spire (silhouette), the navy crown and bastion caps, the cyan window band.
Idle: the sensor ring turns, the two masts nod.
"""
import math

from astera_pipe.parts import Kit


def _ring(n: int, r: float, phase: float = 0.0):
    for k in range(n):
        a = phase + 2 * math.pi * k / n
        yield k, a, r * math.cos(a), r * math.sin(a)


def _plinth(k: Kit) -> None:
    k.pad(4, height=0.14)
    side = 4 - 2 * k.MARGIN
    for _, a, x, y in _ring(4, side / 2 - 0.03):
        k.box((0.06, side, 0.04), at=(x, y, 0.14), mat="steel", bevel=0.012, rot=a)
    k.box((3.1, 3.1, 0.1), at=(0, 0, 0.14), mat="alu", bevel=0.04, panels=(2, 2), taper=0.97)
    for s in (-1, 1):
        k.strip((0.08, 0.5, 0.02), at=(0.42 * s, -1.6, 0.14), mat="hazard", rot=math.pi / 2 + 0.6 * s)


def _bastions(k: Kit) -> None:
    for i, a, x, y in _ring(4, 1.34 * math.sqrt(2), math.pi / 4):
        k.box((0.74, 0.74, 0.5), at=(x, y, 0.24), mat="gunmetal", bevel=0.04, taper=0.86, rot=a)
        k.box((0.66, 0.66, 0.12), at=(x, y, 0.74), mat="alu", bevel=0.035, taper=0.9, rot=a)
        k.box((0.46, 0.46, 0.07), at=(x, y, 0.86), mat="paint", bevel=0.02, rot=a)
        out = (math.cos(a), math.sin(a))
        k.strip((0.05, 0.3, 0.05), at=(x + 0.36 * out[0], y + 0.36 * out[1], 0.6), mat="amber", rot=a)
        k.vent(0.32, 0.2, at=(x + 0.34 * out[0], y + 0.34 * out[1], 0.3), facing=a, slats=3)
        if i % 2 == 0:
            k.cyl(0.02, 0.42, at=(x - 0.15 * out[0], y - 0.15 * out[1], 0.93), mat="steel", sides=6, bevel=0.0)
            k.cyl(0.03, 0.03, at=(x - 0.15 * out[0], y - 0.15 * out[1], 1.35), mat="amber", sides=6, bevel=0.0)


def _keep(k: Kit) -> None:
    # Gunmetal core, then eight aluminium armour plates with gaps, the windows showing between core and collar.
    k.prism(8, 1.16, 1.0, at=(0, 0, 0.24), mat="gunmetal", bevel=0.02)
    k.prism(8, 1.34, 0.1, at=(0, 0, 0.24), mat="gunmetal", bevel=0.03, r_top=1.3)
    apothem = 1.16 * math.cos(math.pi / 8)
    for i, a, x, y in _ring(8, apothem + 0.06, math.pi / 8):
        # Alternate plates in the core group's navy, so the keep itself carries the colour from far.
        k.box((0.12, 0.74, 0.52), at=(x, y, 0.34), mat="paint" if i % 2 == 0 else "alu", bevel=0.03, panels=(1, 2),
              rot=a, taper=0.94)
        k.box((0.03, 0.56, 0.05), at=(x * 1.06, y * 1.06, 0.74), mat="alu" if i % 2 == 0 else "steel", bevel=0.008, rot=a)
    for _, a, x, y in _ring(8, 1.18):
        k.box((0.2, 0.16, 0.84), at=(x, y, 0.3), mat="gunmetal", bevel=0.025, taper=0.72, rot=a)
        k.box((0.14, 0.1, 0.16), at=(x * 1.04, y * 1.04, 0.52), mat="hazard", bevel=0.01, rot=a)
    # Command windows between plates and collar.
    k.prism(8, 1.22, 0.28, at=(0, 0, 0.88), mat="glass", bevel=0.0)
    for _, a, x, y in _ring(8, 1.23 * math.cos(math.pi / 8), math.pi / 8):
        k.strip((0.03, 0.62, 0.03), at=(x, y, 0.88), mat="cyan", rot=a)
    k.prism(8, 1.4, 0.16, at=(0, 0, 1.16), mat="gunmetal", bevel=0.04, r_top=1.3)
    k.prism(8, 1.32, 0.03, at=(0, 0, 1.32), mat="steel", bevel=0.01)


def _crown(k: Kit) -> None:
    k.prism(8, 0.98, 0.6, at=(0, 0, 1.35), mat="alu", panels=True, r_top=0.9)
    for _, a, x, y in _ring(8, 0.95):
        k.box((0.09, 0.09, 0.6), at=(x, y, 1.35), mat="gunmetal", bevel=0.015, taper=0.85, rot=a)
    k.prism(8, 1.0, 0.18, at=(0, 0, 1.95), mat="paint", bevel=0.03, r_top=0.96)
    k.prism(8, 0.9, 0.06, at=(0, 0, 2.13), mat="steel", bevel=0.015)
    # A faceted armoured cap instead of a smooth dome: plates read as engineering, a bubble reads as a toy.
    k.prism(8, 0.86, 0.26, at=(0, 0, 2.19), mat="alu", panels=True, r_top=0.56)
    k.prism(8, 0.58, 0.07, at=(0, 0, 2.45), mat="gunmetal", bevel=0.015)


def _door(k: Kit) -> None:
    k.box((0.66, 0.34, 0.7), at=(0, -1.18, 0.24), mat="gunmetal", bevel=0.03)
    k.box((0.74, 0.38, 0.08), at=(0, -1.2, 0.94), mat="alu", bevel=0.025)
    k.box((0.44, 0.05, 0.52), at=(0, -1.36, 0.26), mat="recess", bevel=0.0)
    k.box((0.38, 0.03, 0.46), at=(0, -1.37, 0.28), mat="steel", bevel=0.0, panels=(2, 1))
    k.strip((0.32, 0.04, 0.04), at=(0, -1.38, 0.82), mat="amber")
    for s in range(2):
        k.box((0.76, 0.14, 0.05), at=(0, -1.5 - 0.14 * s, 0.24 - 0.05 * (s + 1)), mat="steel", bevel=0.01)


def _pipes(k: Kit) -> None:
    for _, a, x, y in _ring(4, 1.34 * math.sqrt(2), math.pi / 4 + 0.2):
        k.pipe([(x * 0.84, y * 0.84, 0.45), (x * 0.7, y * 0.7, 0.45), (x * 0.62, y * 0.62, 0.62)], 0.045, mat="steel")
        k.cyl(0.07, 0.05, at=(x * 0.77, y * 0.77, 0.405), mat="gunmetal", sides=8, bevel=0.0)


def _spire(k: Kit) -> None:
    k.prism(8, 0.36, 0.82, at=(0, 0, 2.5), mat="gunmetal", bevel=0.025, r_top=0.3)
    for _, a, x, y in _ring(4, 0.36, math.pi / 4):
        k.box((0.06, 0.04, 0.5), at=(x, y, 2.5), mat="alu", bevel=0.01, taper=0.5, rot=a)
    k.prism(8, 0.4, 0.08, at=(0, 0, 2.95), mat="alu", bevel=0.015)
    ring = k.node("sensor_ring", at=(0, 0, 3.05))
    k.cyl(0.52, 0.07, at=(0, 0, 0), mat="steel", sides=16, bevel=0.012, parent=ring, r_top=0.47)
    for _, a, x, y in _ring(3, 0.47):
        k.box((0.16, 0.07, 0.13), at=(x, y, 0.06), mat="paint", bevel=0.012, parent=ring, rot=a)
        k.strip((0.04, 0.05, 0.03), at=(x * 1.07, y * 1.07, 0.12), mat="cyan", parent=ring, rot=a)
    k.cyl(0.2, 0.5, at=(0, 0, 3.35), mat="alu", sides=12, r_top=0.12)
    k.cyl(0.12, 0.6, at=(0, 0, 3.85), mat="steel", sides=8, r_top=0.015, bevel=0.0)
    k.cyl(0.045, 0.05, at=(0, 0, 4.4), mat="cyan", sides=8, bevel=0.0)
    for side, name in ((1, "mast_l"), (-1, "mast_r")):
        mast = k.node(name, at=(0.33 * side, 0.2 * side, 2.95))
        k.cyl(0.025, 0.95, at=(0, 0, 0), mat="steel", sides=6, bevel=0.0, parent=mast)
        k.box((0.14, 0.04, 0.04), at=(0, 0, 0.7), mat="gunmetal", bevel=0.0, parent=mast)
        k.cyl(0.03, 0.04, at=(0, 0, 0.95), mat="amber", sides=6, bevel=0.0, parent=mast)
        k.sway(mast, "idle", seconds=6, angle=math.radians(5), axis="X")
    k.spin(ring, "idle", seconds=10)


def build(k: Kit) -> None:
    _plinth(k)
    _bastions(k)
    _keep(k)
    _crown(k)
    _door(k)
    _pipes(k)
    _spire(k)
