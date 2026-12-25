# Astera building pipeline (owner 2026-12-09)

Every base building is made by a script, judged by numbers and by eye in the game's own light, then shipped. Nothing
is hand-modelled in a scene that cannot be rebuilt.

## Pieces

| Where | What |
| --- | --- |
| `assets/pipeline/astera_pipe/look.py` | Art direction as data: the shared surfaces (11 photographed metal layers, owner-picked 2026-12-10), the material library (titanium `alu`/`plate`/`rivet`, `steel`, `gunmetal`, `panel`, `tread`, `grate`, `graphite`, `ceramic`, `recess`, dark `glass`, `hazard`, lights) and the eight building groups with their identity paint and light. Metal is real metal (metallic ≥ 0.9), lit by the game's studio. |
| `astera_pipe/parts.py` | `Kit`: the hard-surface parts a recipe builds with (`box`, `prism`, `cyl`, `dome`, `wedge`, `band`, `ribbed_dome`, `gate`, `pipe`, `strip`, `vent`, `bolts`, `pad`), moving `node`s and clips (`spin`, `sway`, `slide`, `recoil`, `pulse`). Parts made inside `with kit.detail():` (bolts, plate frames, grilles) cost no triangles: they are only baked. |
| `astera_pipe/finish.py` | Applies the modifiers, lays each surface by the metre (`tile` uv), joins one mesh per moving part, **bakes** the detail parts and the depth onto a second uv (`bake`, 512 px: relief in red/green, ambient occlusion in blue) and writes each face's tint, layer, metal, roughness, light and worn edge onto its corners (`_SURF`, `_MAT`). |
| `astera_pipe/qc.py` | The gate: footprint (still parts inside, a moving barrel may reach), triangles per footprint (1/2/3/4 tiles: 1.5k/3.5k/7k/10k), the game's nodes and clips, seen-surface brightness ≥ 0.13, light ≤ 8 %, identity colour ≥ 6 %. |
| `astera_pipe/surfaces.py`, `make_surfaces.py` | The shared texture array every building draws from (`apps/web/public/assets/v2base/surfaces/`). |
| `astera_pipe/shading.py` | Blender's review material: the same sum as the game's shader (`apps/web/src/v2base/surfaceMaterial.ts`), bake included. |
| `astera_pipe/reference.py` | Matches a model against its reference picture (`assets/source/reference/`, table `REFS`): the picture's camera from its pad corners, silhouette overlap (`picture` in the QC line), `review/<id>-match.png`. |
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

The first build of a building moves agy's old files into `<id>/_b2/`. An existing model can be adopted instead of
remade (`astera_pipe/adopt.py`, e.g. `recipes/alloy_refinery.py`): its shape, nodes and clips stay, each face gets the
library material its old colour reads as, and its old relief is baked.

## Image-to-3D intake (owner 2026-12-10): the current path for level-1 models

The owner makes each building in Meshy / Tripo with the prompt in `reference-prompts.md` and drops the GLB into
`~/Downloads/meshy_convert/`. I repair and polish it; the owner never touches Blender.

1. Add a line to `assets/pipeline/takes.py`: the file and its repairs (`Mirror`: one half onto the other;
   `Replace`: a part above a height copied over another, e.g. the bigger chimney over the smaller). Boxes are in the
   model's metres as loaded. A gun gets `head=Head(above, facing)`: its head is cut off at the neck onto the `yaw`
   node the game turns, its barrel turned to the game's front. The pad (the lowest 5 %) sets the size; a barrel may
   reach past it. `Head(..., barrel=d)` puts what lies further than `d` in front of the neck on a `recoil` node the
   game kicks back on each shot. `Moving(name, box, above, motion, under=...)` cuts a part that moves on its own
   (`Spin`, `Bob`, `Sway`, or several of one period) and keys it into the `idle` clip the game loops.
2. `~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 --python assets/pipeline/intake.py -- <id>`
   copies the GLB to `<id>/take/`, repairs, welds, sharpens shading (hard edges over 30°) and the colour map, glosses
   the metal, scales the pad to the footprint, checks size and triangles (budget ×1.75 for these painted models) and
   writes `<id>.glb` and `review/`.
3. `node tools/v2-buildings.mjs <id>`, then look at it in the Asset Lab beside its neighbours.

Intake also measures the model's own paint (`ink`, its most used saturated colour) onto the GLB's root; the game draws
a thin border round the building in it, a tone lighter, as the ships wear theirs (`buildingOutline.ts`, owner
2026-12-10). A model over its footprint's triangle budget is thinned to it (edge collapse).

A taken building is no longer built from its recipe (`build.py` refuses). It ships with its own painted maps, not the
shared surface, and has no clips until moving parts are added.

## Surface lab (owner 2026-12-10)

A panel to try every surface in the game-assets library, colour, metal, roughness, pattern size/contrast/bump, edge
wear, light, the day sky and exposure on a model, live in the game's shader:

1. `~/Desktop/Blender-5.2.2/blender --background --factory-startup --python assets/pipeline/make_lab_surfaces.py`
   (into git-ignored `.dev/surface-lab`; rerun after adding surfaces to the library).
2. With the dev server running: `/v2-gallery.html?view=asset-lab&lab=1&b=alloy_refinery`.
3. "Kaydet" writes `assets/pipeline/look-tune.json`; `look.SURFACES` / `look.MATERIALS` are then updated from it and
   the buildings rebuilt. The lab's pictures are never shipped (FreePBR raw files may not be redistributed).

## The moon round the base (owner 2026-12-25)

One land for the base and its battles: a raised deck, a sunken road round it, four level landing grounds that are the
battlefields, and a site in each corner (crystals, mine, solar field, dead ship). `tools/moonbase/build.sh` makes all of
it offline (about six minutes); the phone draws finished pictures. Change a script, run it, look
(`/?v2base=1&base=km5&work=1`, `practice=km5`, `sim=1`). While trying things, `land.py <work> 6` takes half a minute.

| Script | Makes |
| --- | --- |
| `style.py` | The painted look the others share: flat colour, broad brush patches, worn pale edges. It is the buildings' look; nothing here is a photo. |
| `rocks.py` (Blender) | The chiselled rocks, border stones and beacons, on one painted atlas. |
| `land.py` | The land's height, roads and rocks, its colour, and its light: sun, soft shadows, sky. |
| `colony.py` (Blender) | The deck's and the landing grounds' walls, the bridges, the corner sites, the trucks. |
| `floor.py` | The deck's plates: large, faint seams. |
| `pack.py` | The shipped files; `moonLand.ts` reads them, `MoonLand.tsx` and `LandLife.tsx` draw them. |

- The ground's navy is the battle's contrast (owner's reference: 32, 39, 49 on screen). Ships must stand out on it: keep it dark, blue and calm.
- The sun of the pictures is the scene's own (`BaseScene` `Sun`). Move one, move both.
- Fields are level, nothing rises into a line of sight to the deck or a field, no rock stands on a road: `v2base-moon-land.test.ts`.
- What moves and what answers a finger is in `landLife.ts` (numbers) and `LandLife.tsx` (drawing). It is play only: nothing is won. In a battle it is still.
- `landFiles.ts`: the land's files are asked for by their content (`?v=`), because `/assets/` is cached for a year. After a rebuild put the new stamps there; `v2base-land-files.test.ts` is red until then.
- `Conduits.tsx`: a line in the floor from each machine to the Command Center; charges run in it only while the machine works. The lines go between the buildings, never under one (`conduitWays`), so a base built wall to wall shows them too.

## Tests

`~/Desktop/Blender-5.2.2/blender --background --factory-startup --python-exit-code 1 --python assets/pipeline/tests/run.py [-- filter]`

## Rules that keep it game-ready

- One tile is one metre; the origin is the footprint's centre on the ground; keep `MARGIN` (0.11) free at the edge.
- Node names are the game's contract (`yaw`, `pitch` aimed; clip names `idle`, `work`, `fire`, `open`, `rise`, `trigger`).
- The game draws a pipeline building with its shared surface material in a studio of hard light strips (`studioLight.ts`): metal shows what it mirrors, so judge it in the Asset Lab, not in Blender.
