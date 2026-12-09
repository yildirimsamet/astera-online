# Astera building pipeline (owner 2026-12-09)

Every base building is made by a script, judged by numbers and by eye in the game's own light, then shipped. Nothing
is hand-modelled in a scene that cannot be rebuilt.

## Pieces

| Where | What |
| --- | --- |
| `assets/pipeline/astera_pipe/look.py` | Art direction as data: the shared material library (aluminium, steel, gunmetal, graphite, ceramic, recess, glass, hazard, cyan, amber, red) and the eight building groups with their identity paint and light. |
| `astera_pipe/parts.py` | `Kit`: the hard-surface parts a recipe builds with (`box` with panels and taper, `prism`, `cyl`, `dome`, `pipe`, `strip`, `vent`, `bolts`, `pad`), moving `node`s and clips (`spin`, `sway`, `slide`, `recoil`, `pulse`). Bevels and weighted normals stay modifiers until the finish. |
| `astera_pipe/finish.py` | Applies the modifiers, joins one mesh per moving part, bakes ambient occlusion into the vertices, packs every material into one 64 px palette (colour, ORM, light): one material, one draw per moving part. |
| `astera_pipe/qc.py` | The gate: footprint (still parts inside, a moving barrel may reach), triangles per footprint (1/2/3/4 tiles: 1.5k/3.5k/7k/10k), the game's nodes and clips, seen-surface brightness ≥ 0.13, light ≤ 8 %, identity colour ≥ 6 %. |
| `astera_pipe/stage.py` | Review renders: beauty (key/fill/rim + Blender's CC0 studio HDRI), clay, wire, the game camera at phone scale (far 28 px a tile, near 64), silhouette. ACES 1.3, the game's tone curve. |
| `assets/pipeline/recipes/<id>.py` | One building: a `build(kit)` function. The Command Center is the reference recipe. |
| `assets/pipeline/build.py` | Builds, gates, renders the sheet, writes the game model. |
| `apps/web/src/v2/gallery/AssetLab.tsx` | `v2-gallery.html?view=asset-lab&b=command_center` (or `b=all`, `b=a,b,c`, `cols=`): the models in the game's light, ground and camera. **The final judge.** |

## Make or change a building

1. Write or edit `assets/pipeline/recipes/<id>.py`. Start from the group (`look.GROUPS`): the identity colour must show
   on the parts seen from above, the silhouette must differ from the other buildings of its size, the light stays thin.
2. Build: `~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 --python assets/pipeline/build.py -- <id>`
   (`--no-render` to iterate faster, `--force` to export a model that fails the gate for a look).
3. Read the `QC` line and `assets/source/models/buildings/<id>/<id>-sheet.png`. Fix and rebuild until it passes and
   reads well at phone size and as a silhouette.
4. Ship to the game: `node tools/v2-buildings.mjs <id>`, then look in the Asset Lab beside its neighbours (`b=all`).

The first build of a building moves agy's old files into `<id>/_b2/`.

## Tests

`~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 --python assets/pipeline/tests/run.py [-- filter]`

## Rules that keep it game-ready

- One tile is one metre; the origin is the footprint's centre on the ground; keep `MARGIN` (0.11) free at the edge.
- Node names are the game's contract (`yaw`, `pitch` aimed; clip names `idle`, `work`, `fire`, `open`, `rise`, `trigger`).
- The game draws a `palette.*` material as authored (`materialTone`): judge it in the Asset Lab, not in Blender.
