#!/usr/bin/env bash
# THE LAND ROUND THE BASE, made whole (owner 2026-12-25): a few minutes, 3 GB, the GPU if there is one.
#   tools/moonbase/build.sh          (BLENDER=<path> when it is not in ~/Desktop)
# rocks.py    the cut stones, the landing grounds' borders and beacons, on one painted atlas (Blender; style.py is the look)
# land.py     the land, its roads and sites, its rocks, its light   (once small and bare, then with the colony's shadows)
# colony.py   the road's walls and bridges, the four sites, the trucks and all that moves, on one painted atlas (Blender)
# floor.py    the deck's plates
# relief.py   the battle ground's soft relief
# pack.py     what the game ships: apps/web/public/assets/v2base/land/, apps/web/src/v2base/moonRoads.generated.ts
set -euo pipefail
cd "$(dirname "$0")/../.."
# One heavy job at a time on this PC (tools/heavy.mjs): this one queues with the tests and the typecheck.
[ "${ASTERA_HEAVY_HELD:-}" = 1 ] || exec node tools/heavy.mjs bash tools/moonbase/build.sh
BLENDER=${BLENDER:-$HOME/Desktop/Blender-5.2.2/blender}
WORK=.dev/moonbase OUT=apps/web/public/assets/v2base/land PX=12
mkdir -p "$WORK" "$OUT"
blender() { "$BLENDER" -b --factory-startup --python-exit-code 1 --python "$@"; }
pack() { node_modules/.bin/gltf-transform optimize "$WORK/$1.glb" "$OUT/$1.glb" --compress meshopt --texture-compress false --join false --flatten false --instance false --simplify false --palette false --prune-attributes false; }

blender tools/moonbase/rocks.py -- "$WORK"
rm -f "$WORK/props.npz"
python3 -I tools/moonbase/land.py "$WORK" 6
blender tools/moonbase/colony.py -- "$WORK" 2048
python3 -I tools/moonbase/floor.py "$WORK"
python3 -I tools/moonbase/land.py "$WORK" "$PX"
pack rocks
pack colony
python3 -I tools/moonbase/pack.py "$WORK"
python3 -I tools/moonbase/relief.py
