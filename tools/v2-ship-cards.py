#!/usr/bin/env python3
"""THE SHIPS' CARDS AND ICONS (review 2026-12-15 B1): each renewed hull's card picture, drawn by Blender from the hull
itself, cut to the ship, squared and written as `apps/web/public/assets/images/ships/<id>.webp` (512 px) and
`icons/<id>.webp` (160 px). Their content versions go into `apps/web/src/ui/ship-model-versions.json`, so the phone's
immutable /assets cache cannot keep an old picture.

    pnpm exec tsx tools/v2-base-fleet.mjs <dir>
    ~/Desktop/Blender-5.2.2/blender -b -P tools/v2-base-fleet-render.py -- <dir> <TYPE> portrait   (for each TYPE)
    python3 -I tools/v2-ship-cards.py <dir> [TYPE …]   (only those types; all when none)
"""
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'apps/web/public/assets/images/ships'
VERSIONS = ROOT / 'apps/web/src/ui/ship-model-versions.json'
# Ship type (`KIT_SHIPS`) to the card's file id, for the hulls renewed on 2026-12-15.
CARDS = {
    'SWARM': 'dart', 'HUNTER': 'corsair', 'BULWARK': 'stronghold', 'SHIELD': 'citadel', 'REPAIR': 'garbage-collector',
    'SNIPER': 'talon', 'BOMBER': 'viper', 'ASSASSIN': 'pike', 'LANCER': 'ballista', 'SHREDDER': 'nullifier', 'GUARDIAN': 'paladin',
    # 2026-12-16 (owner): Girdap and EMP on their own new hulls.
    'VORTEX': 'warden', 'EMP': 'sentinel',
    # 2026-12-24: the mid and end game ships, on hulls no v2 ship flew yet.
    'HOOK': 'cataclysm', 'MIRROR': 'praetorian', 'COLOSSUS': 'leviathan',
    # A skin worn on a type (owner 2026-12-16), `<TYPE>.<skin>` from tools/v2-base-fleet.mjs.
    'SNIPER.red-dragon': 'skins/red-dragon',
    'BOMBER.skull': 'skins/skull',
}
SIZES = {'': 512, 'icons/': 160}
MARGIN = 0.06


def square(im: Image.Image) -> Image.Image:
    """Cut to the ship (alpha), then centred in a square with a thin margin, as the old cards sit."""
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    ship = im.crop(box)
    side = round(max(ship.size) * (1 + 2 * MARGIN))
    out = Image.new('RGBA', (side, side))
    out.paste(ship, ((side - ship.width) // 2, (side - ship.height) // 2))
    return out


def main() -> None:
    frames = Path(sys.argv[1]).expanduser() / 'cards'
    versions = json.loads(VERSIONS.read_text())
    only = set(sys.argv[2:])
    for ship, card in CARDS.items():
        if only and ship not in only:
            continue
        art = square(Image.open(frames / f'{ship}.png').convert('RGBA'))
        for folder, px in SIZES.items():
            path = OUT / folder / f'{card}.webp'
            path.parent.mkdir(parents=True, exist_ok=True)
            art.resize((px, px), Image.LANCZOS).save(path, 'WEBP', quality=90, method=6)
            versions[f'images/ships/{folder}{card}.webp'] = hashlib.sha256(path.read_bytes()).hexdigest()[:10]
        print(ship.ljust(9), card)
    VERSIONS.write_text(json.dumps(dict(sorted(versions.items())), indent=2) + '\n')


main()
