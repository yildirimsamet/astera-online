"""
Alaşım Rafinerisi (3 × 3): agy's B2 model adopted as it is (owner 2026-12-10: "Tüm modelleri baştan yaptırmasak? Var
olan modellerimize doku ekletebilir miyiz?"). Its shape, nodes (crucible, drill_head, ore_1–3, roller_1–4) and its
`work` clip stay; it is dressed in the shared surfaces: its orange paint the alloy group's, its metal bright titanium
and gunmetal, its old relief baked (astera_pipe/adopt.py).
"""
from astera_pipe import adopt
from astera_pipe.parts import Kit


def build(kit: Kit) -> None:
    adopt.adopt(kit, adopt.source(kit.building))
