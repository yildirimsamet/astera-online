"""
Rebuild the shared surfaces from the game-assets library (see astera_pipe/surfaces.py):

    ~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 \
        --python assets/pipeline/make_surfaces.py
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE))

from astera_pipe import surfaces  # noqa: E402

meta = surfaces.build(os.path.join(ROOT, "assets", "source", "surfaces"),
                      os.path.join(ROOT, "apps", "web", "public", "assets", "v2base", "surfaces"))
print("SURFACES", meta["size"], meta["layers"])
