"""Writes the base's debris models (astera_pipe/obstacles.py), then ship them: node tools/v2-buildings.mjs <ids>.

    ~/Desktop/Blender-5.2.2/blender --background --factory-startup --python assets/pipeline/obstacles.py [-- id ...]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from astera_pipe.obstacles import DEBRIS, build  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for name in args or list(DEBRIS):
    print("DEBRIS", name, build(name, DEBRIS[name]))
