#!/usr/bin/env python3
"""THE LATE SHIPS' PAINT (2026-12-24): on the battle's field at phone size Çengel's red hull read as an Avcı, Kolos's
brown and gold as a Tamirci and Ayna's teal as a Kalkan. Each hull's base colour picture is repainted inside its own
model, near and far (`_lod`), geometry untouched; the version in `ship-model-versions.json` follows the new bytes.

    git checkout 61ca475f -- apps/web/public/assets/models/ships/{cataclysm,praetorian,leviathan}{,_lod}.glb
    python3 -I tools/v2-hull-paint.py
"""
import hashlib
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHIPS = ROOT / 'apps/web/public/assets/models/ships'
VERSIONS = ROOT / 'apps/web/src/ui/ship-model-versions.json'


def split(rgb: np.ndarray):
    """Hue (turns), saturation and value of a picture, 0 to 1."""
    hsv = np.asarray(Image.fromarray(rgb).convert('HSV'), dtype=np.float32) / 255
    return hsv[..., 0].copy(), hsv[..., 1].copy(), hsv[..., 2].copy()


def join(h, s, v) -> Image.Image:
    return Image.fromarray((np.clip(np.stack([h % 1, s, v], -1), 0, 1) * 255).astype(np.uint8), 'HSV').convert('RGB')


def hook(rgb):
    """Black armour, its red turned to acid green."""
    h, s, v = split(rgb)
    red = (np.minimum(h, 1 - h) < 0.09) & (s > 0.25)
    return join(np.where(red, 0.235, h), np.where(red, s * 0.92, s * 0.6), np.where(red, np.minimum(1, v * 1.05), v))


def mirror(rgb):
    """Polished steel: the teal plates pale and bright, only its lamps stay cyan."""
    h, s, v = split(rgb)
    lamp = (h > 0.45) & (h < 0.6) & (v > 0.72) & (s > 0.35)
    return join(np.where(lamp, h, 0.58), np.where(lamp, s, s * 0.16), np.where(lamp, v, np.clip(v * 1.75 + 0.06, 0, 0.92)))


def colossus(rgb):
    """Graphite under the gold: the brown loses its colour, the gold keeps it."""
    h, s, v = split(rgb)
    gold = np.clip((v - 0.38) / 0.2, 0, 1)
    return join(np.where(gold > 0.5, h, 0.6), s * gold + 0.12 * (1 - gold), v * (0.72 + 0.28 * gold) + 0.02)


def repaint(path: Path, paint) -> str:
    raw = path.read_bytes()
    size = struct.unpack('<I', raw[12:16])[0]
    doc, body = json.loads(raw[20:20 + size]), raw[20 + size + 8:]
    texture = doc['textures'][doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]
    view = doc['bufferViews'][doc['images'][texture['extensions']['EXT_texture_webp']['source']]['bufferView']]
    at, was = view.get('byteOffset', 0), view['byteLength']
    out = io.BytesIO()
    paint(np.asarray(Image.open(io.BytesIO(body[at:at + was])).convert('RGB'))).save(out, 'WEBP', quality=82, method=6)
    new = out.getvalue()
    room = was + (-(at + was) % 8)
    grown = len(new) + (-(at + len(new)) % 8)
    shift = grown - room
    # What lies behind the picture moves by the difference; a compressed view keeps its real place in its extension.
    for v in doc['bufferViews']:
        for place in (v, v.get('extensions', {}).get('EXT_meshopt_compression')):
            if place is not None and place.get('buffer') == 0 and place.get('byteOffset', 0) > at:
                assert place['byteOffset'] >= at + room, path
                place['byteOffset'] += shift
    view['byteLength'] = len(new)
    body = body[:at] + new + bytes(grown - len(new)) + body[at + room:]
    doc['buffers'][0]['byteLength'] += shift
    body = body[:doc['buffers'][0]['byteLength']]
    body += bytes(-len(body) % 4)
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(head) + 8 + len(body)) + struct.pack('<I4s', len(head), b'JSON') + head
                     + struct.pack('<I4s', len(body), b'BIN\0') + body)
    return hashlib.sha256(path.read_bytes()).hexdigest()[:10]


def main() -> None:
    versions = json.loads(VERSIONS.read_text())
    for name, paint in (('cataclysm', hook), ('praetorian', mirror), ('leviathan', colossus)):
        for far in ('', '_lod'):
            file = f'{name}{far}.glb'
            versions[file] = repaint(SHIPS / file, paint)
            print(file, versions[file], (SHIPS / file).stat().st_size)
    VERSIONS.write_text(json.dumps(versions, indent=2) + '\n')


main()
