#!/usr/bin/env python3
"""THE v2 FLEET'S PICTURES, STEP 3 (see tools/v2-base-fleet.mjs): the frames in one sheet, a row for each ship in
`SHIP_TYPES` order, 24 headings across, `apps/web/public/assets/v2base/fleet-sheet.webp`.

    python3 -I tools/v2-base-fleet-sheet.py <dir>
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

FRAMES = Path(sys.argv[1]).expanduser() / 'frames'
OUT = Path(__file__).resolve().parent.parent / 'apps/web/public/assets/v2base/fleet-sheet.webp'
SHIPS = ['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'REPAIR', 'ASSASSIN', 'VORTEX', 'EMP']
TURNS, CELL = 24, 128
sheet = Image.new('RGBA', (TURNS * CELL, len(SHIPS) * CELL))
for row, ship in enumerate(SHIPS):
    for k in range(TURNS):
        im = Image.open(FRAMES / f'{ship}_{k:02d}.png').convert('RGBA').resize((CELL, CELL), Image.LANCZOS)
        rgb = im.convert('RGB').filter(ImageFilter.UnsharpMask(radius=1.2, percent=70, threshold=2))
        sheet.paste(Image.merge('RGBA', (*rgb.split(), im.getchannel('A'))), (k * CELL, row * CELL))
sheet.save(OUT, quality=80, method=6, alpha_quality=85)
print(sheet.size, OUT.stat().st_size)
