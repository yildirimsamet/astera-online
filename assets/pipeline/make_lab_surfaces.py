"""
Build the surface lab's choices into .dev/surface-lab (git-ignored; the dev server serves them, the game never ships
them). Owner 2026-12-10: a panel in the Asset Lab to try every library surface, colour and shine on a model:
    ~/Desktop/Blender-5.2.2/blender --background --factory-startup --python assets/pipeline/make_lab_surfaces.py
then open http://localhost:5173/v2-gallery.html?view=asset-lab&b=alloy_refinery&lab=1
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE))

from astera_pipe import surfaces  # noqa: E402

meta = surfaces.lab(os.path.join(ROOT, ".dev", "surface-lab"))
print("LAB", len(meta["candidates"]), "surfaces,", len(meta["models"]), "models")
