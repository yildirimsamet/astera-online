# Credits

Third-party work used in Astera Online, with what was changed. The in-game list is in the
Battle Zone menu (`apps/web/src/arena/credits.tsx`).

## Ship models (Battle Zone class ships)

All three are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
`tools/arena-ships.mjs` builds them for the game: decimated into three levels of detail,
textures recompressed to KTX2, geometry compressed. Spaceship Concept's detail was also
baked into new maps.

| Class | Model | Author | Source |
|---|---|---|---|
| Akıncı | Space Fighter | Comrade1280 | https://sketchfab.com/3d-models/space-fighter-e766136d4871441289d37d44a4bbcd3b |
| Muhafız | Spaceship Concept | marum3s | https://sketchfab.com/3d-models/spaceship-concept-406349eef4814e60997b691dd71fb87a |
| Kılavuz | SpaceShip | JazOone | https://sketchfab.com/3d-models/spaceship-6164a883f57f4f13938c3c5999bc0e1f |

## Effect textures (galaxy)

From the owner's asset library, as recorded there (`packs.json`, licence confirmed by the owner on
2026-11-12). Each file was resized and recompressed to WebP; nothing else was changed.

| File (`apps/web/public/assets/vfx/library/`) | Used for | Source file | Pack | Author | Licence |
|---|---|---|---|---|---|
| `sck-smoke-8x8.webp` | Death Star strike: the mushroom cloud; mining dig: the dust off the cut; wrecked colony ship: the smoke columns | `explosionsmokeanimated.png` | Space Combat Kit (v2.8.1) | VSX Games | VSX Games (Unity Asset Store) |
| `white-shock-4x4.webp` | Death Star strike: the condensation disc | `whiteshockwave01-4x4.png` | Unique AoE Magic Abilities Vol.1 (v1.6.1) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `flare-star.webp` | Death Star strike: the flash | `flare01.png` | Unique Projectiles Vol.1 (v1.8.1) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `electric-line-4x4.webp` | EMP storm: arcs crawling over the world | `electricline01-4x4.png` | Unique AoE Magic Abilities Vol.1 (v1.6.1) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `lightning-5x5.webp` | EMP storm: bolts leaping off the limb | `lightning03-5x5.png` | Unique AoE Magic Abilities Vol.1 (v1.6.1) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `sck-exhaust-halo.webp` | Mining dig: the cut's glow on the face and the lit hold; wrecked colony ship: the glow of its fires; Command Core level-up: the flash behind the world | `exhaust-halo.png` | Space Combat Kit (v2.8.1) | VSX Games | VSX Games (Unity Asset Store) |
| `synty-fog-cloud.webp` | Galaxy: the two bands of mist over a world outside your live sight | `explosioncloud.png` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `flame-3-6x6.webp` | Wrecked colony ship: the flames over its bays | `flame-style-3.png` | Realistic Fire VFX (v3.5) | Luke Peek | Luke Peek (Unity Asset Store) |
| `circles-outlines-2x2.webp` | Discovery scan: the reticle that locks on a newly known world | `t-circlesoutlines-2x2.png` | Unique Sci-Fi Pack Vol.1 (v1.3) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `tracer-laserbeam.webp` | Probe defence battery: the rounds it fires at a probe in orbit (colour dropped, shape kept in alpha) | `laserbeam02.png` | Unique Projectiles Vol.1 (v1.8.1) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `impact-spark-3x3.webp` | v2 base: a builder drone's welding sparks on the roof it works | `t-impact02-3x3.png` | Unique Projectiles Vol.1 (v1.8.1) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `em-barrier-rgb.webp` | v2 base: the electromagnetic barrier between two posts (arcs, cells, current in one picture's channels; its shader rebuilt from `vfx_SciFiShield09`) | `t-noise08.png`, `t-hexagongrid02.png`, `t-noise14.png` | Unique Shields & Barriers Vol.1 (v1.0) / Unique Sci-Fi Pack Vol.1 (v1.3) | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |
| `scanlines.webp` | Colony ship's new hull: the scan sheet sweeping tail to nose | `spr-fx-militarycombat-comms-scanlines-medium-01.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |
| `track-frame.webp` | Another commander's jump far off: the tracking frame locked on it (the bracket mirrored into a pair, the dot as the contact) | `spr-hud-militarycombat-reticle-bracket-medium-01.png`, `spr-hud-militarycombat-reticle-dot-small-01.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |
| `capsule-rage-spark.png` | v2 battle: Rage capsule rising energy sparks | `textures--fx--sparkle.png` | POLYGON Sci-Fi Cyber City | Synty Studios | Synty Studios (Unity Asset Store) |
| `capsule-breaker-crack.png` | v2 battle: Breaker capsule ground fracture cracks | `textures--groundcrack01.png` | Unique Stylized Explosions Vol.1 | Gabriel Aguiar Productions | Gabriel Aguiar (Unity Asset Store) |

## Rendered models (interface)

From the owner's asset library (`packs.json`, licence confirmed by the owner on 2026-11-12). Each model
was rendered in the game's light as two images, body and lid, cropped alike and saved as WebP.

| Files (`apps/web/public/assets/images/welcome/`) | Used for | Source | Pack | Author | Licence |
|---|---|---|---|---|---|
| `crate-small-body.webp`, `crate-small-lid.webp` | New Commander 7 Days: boxes 1–6 | `SM_Prop_Crate_01` with texture `PolygonSciFiSpace_Texture_01_B` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `crate-big-body.webp`, `crate-big-lid.webp` | New Commander 7 Days: the seventh box | `SM_Prop_Crate_Wide_01` with texture `PolygonSciFiSpace_Texture_01_A` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |

## Honor badges (`apps/web/public/assets/ui/honor/`)

| Files | Used for | Source | Pack | Author | Licence |
|---|---|---|---|---|---|
| `honor-m3.webp` | Honor Tier −3 badge (−150) | `spr-militarycombat-badge-shield-02-background.png`, `spr-militarycombat-badge-shield-02-silver.png`, `spr-militarycombat-badge-wreath-02-silver.png`, `spr-militarycombat-badge-element-skullandcrossbones-01-silver.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |
| `honor-m4.webp` | Honor Tier −4 badge (−200) | `spr-militarycombat-badge-shield-02-background.png`, `spr-militarycombat-badge-shield-02-gold.png`, `spr-militarycombat-badge-wings-02-gold.png`, `spr-militarycombat-badge-element-snakeskull-01-silver.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |

## v2 base kit (`apps/web/public/assets/v2base/`)

From the owner's asset library (`packs.json`, licence confirmed by the owner on 2026-11-12). `tools/v2-base-assets.mjs`
merges each model into one mesh, scales it to its footprint (one tile = one unit), stands it on the ground and
packs all of them into `base-kit.glb` (meshopt). `atlas-worlds.webp` and `atlas-space.webp` are the packs' colour
atlases (`PolygonSciFiWorlds_01_A`, `PolygonSciFiSpace_Texture_01_A`) at 1024 px.
`icons/<TYPE>.webp` are the same kit models rendered at the base's angle by `tools/v2-base-icons.mjs` (128 px), for the shop.
`fleet-sheet.webp` holds the eight v2 ships at 24 headings: Astera's own hulls (`apps/web/public/assets/models/ships`), rendered by us in Blender (`tools/v2-base-fleet.mjs`, `-render.py`, `-sheet.py`).
`siege-fx.webp` packs the battle's effects (`tools/v2-siege-fx.py` names each source file): Unique Projectiles Vol. 1–3, Unique AoE Magic Vol. 1, Unique Magic Abilities Vol. 2, Unique Stylized Explosions Vol. 1 and VFX Graph Hits & Impacts Vol. 2 (Gabriel Aguiar Prod.), the Space Combat Kit's explosion, muzzle flash, beams and pulses (VSXGames) the repair field's collar and plates of Unique Sci-Fi Pack Vol. 1 (Gabriel Aguiar Prod.) and a flash of POLYGON Sci-Fi Space (Synty Studios), from the owner's asset library, licence confirmed by the owner on 2026-11-12.
`art/LAND.webp`, `art/GROUND_FIELD.webp` and `art/GROUND_WILD.webp` are the land of the base: pictures generated for Astera with Google Antigravity (`agy`, 2026-12-03), cut and finished by us (`tools/v2-base-sprites.py`). `FX_CRYSTAL` and `FX_DRILL` in `base-kit.glb` are POLYGON Sci-Fi Worlds models (Synty Studios) under the pack's licence above.
`sky.webp` is the front face of POLYGON Sci-Fi Space's `PolygonSciFiSpace_Skybox_02` (Synty Studios, Unity Asset Store licence), 1536 px, the base's backdrop.
`pirates/mother-ship.glb` is the pirate fleet's mother ship: `SM_Ship_Cruiser_01` of POLYGON Sci-Fi Space (Synty Studios, Unity Asset Store licence), repainted crimson on black with our own skull mark (2026-12-28); `pirates/mother-ship.webp` is its picture on the fleet's card, rendered by us in Blender.
The construction pieces `FX_FRAME` (`SM_Bld_Crate_Building_Frame_01`, POLYGON Sci-Fi Worlds) and `FX_DRONE` (`SM_Veh_Drone_Repair_01`, POLYGON Sci-Fi Space) are in the kit, Synty Studios.

| Kit node | Source | Pack | Author | Licence |
|---|---|---|---|---|
| `COMMAND_CENTER` | `SM_BLD_POD_HUB_02` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `ALLOY_REFINERY` | `SM_BLD_SCAV_REFINERY_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `CRYSTAL_EXTRACTOR` | `SM_BLD_CORP_CONTAINMENT_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `DEUTERIUM_DRILL` | `SM_BLD_SCAV_REFINERY_PUMP_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `ALLOY_STORAGE` | `SM_BLD_SCAV_REFINERY_SILO_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `CRYSTAL_STORAGE` | `SM_BLD_POD_SILO_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `DEUTERIUM_STORAGE` | `SM_BLD_WATERTANK_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `SHIPYARD` | `SM_BLD_SCAV_GARAGE_02` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `FLEET_HANGAR` | `SM_BLD_POD_PAD_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `CLAN_HANGAR` | `SM_BLD_CORP_LANDINGPAD_02` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `RESEARCH_LAB` | `SM_BLD_POD_RESEARCH_05` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `BUILDER_DOCK` | `SM_BLD_POD_HAB_SMALL_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `GARRISON_BAY` | `SM_BLD_CORP_BARRACKS_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `ENERGY_WALL` | `SM_BLD_CORP_WALL_01_HALF_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `BASTION_1` | `SM_PROP_TURRET_BASE_SINGLE_01` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `BASTION_4` | `SM_PROP_TURRET_BASE_SINGLE_03` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `BASTION_7` | `SM_PROP_TURRET_BASE_DOUBLE_01` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `BASTION_10` | `SM_PROP_TURRET_BASE_DOUBLE_05` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `HARPOON` | `SM_BLD_CORP_WALL_TOWER_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `MORTAR` | `SM_BLD_PLANETARY_CANNON_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `THORN` | `SM_BLD_CORP_RADAR_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `ARC_PYLON` | `SM_BLD_TOWER_MONITORS_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `PLASMA_MINE` | `SM_PROP_MISSILE_01` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `PULSE_SPRING` | `SM_VEH_BEACON_01` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `EMP_TRAP` | `SM_BLD_CORP_GENERATOR_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `OB_DEBRIS` | `SM_ENV_RUBBLE_PILE_01` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `OB_WRECK` | `SM_BLD_SCAV_WRECKAGE_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `OB_ICE_SHARD` | `SM_ENV_DEBRIS_SHELL_01` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |
| `OB_SPORE` | `SM_BLD_SCAV_SCRAP_01` | POLYGON Sci-Fi Worlds (v1.12.0) | Synty Studios | Synty Studios (Unity Asset Store) |
| `OB_ASTEROID` | `SM_ENV_ASTROID_02` | POLYGON Sci-Fi Space (v1.13.1) | Synty Studios | Synty Studios (Unity Asset Store) |

## v2 building surfaces (`apps/web/public/assets/v2base/surfaces/`)

The metal every pipeline building is drawn with (owner-picked 2026-12-10). `assets/pipeline/make_surfaces.py` turns
each into a 512 px greyscale light-and-dark layer and a normal layer (resized, contrast set, colour removed) and stacks
them into `detail.webp` and `normal.webp`; the colours are ours. `flat` and `hazard` are drawn by the script.

| Layer | Surface | Author | Licence |
|---|---|---|---|
| `brushed` | Metal009 | ambientCG (https://ambientcg.com) | CC0 |
| `cast` | Metal046A | ambientCG | CC0 |
| `paint` | Metal049A | ambientCG | CC0 |
| `plates` | MetalPlates001 | ambientCG | CC0 |
| `rivets` | MetalPlates003 | ambientCG | CC0 |
| `panels` | MetalPlates005 | ambientCG | CC0 |
| `grate` | Fence007A | ambientCG | CC0 |
| `tread` | Steel Plate 1 | FreePBR (https://freepbr.com) | free in games; the raw files may not be redistributed |
| `worn` | Worn Metal 4 | FreePBR (https://freepbr.com) | free in games; the raw files may not be redistributed |

## v2 buildings from image-to-3D (`apps/web/public/assets/v2base/buildings/`)

| File | Used for | Made with | Author | Licence |
| --- | --- | --- | --- | --- |
| The level-1 buildings listed in `assets/pipeline/takes.py` | v2 base, level 1 | Meshy (meshy.ai), from the owner's pictures; repaired and polished by `assets/pipeline/intake.py` | the owner | CC BY 4.0: credit "Meshy" |

## v2 interface icons (`apps/web/public/assets/v2base/ui/*.webp`)

| File | Used for | Source | Author | Licence |
|---|---|---|---|---|
| all 26 | resources, gems, HUD presses, action tiles, battle stars and crests (160 px WebP, cut by `tools/v2-ui-icons.py`) | painted to order, 2026-12-03 | agy (Antigravity, Gemini image model) on the owner's account | the project's own |
| `kit/podium.webp` | the steps under a ranking's first three (cut, front panels lengthened, 1140 px) | painted to order, 2026-12-25 | agy (Antigravity, Gemini image model) on the owner's account | the project's own |

## Sharing a battle (`apps/web/public/assets/v2base/share/`)

| File | What | Source |
| --- | --- | --- |
| `clip-frame-v1.webp`, `camera-drone-v1.webp` | the ship's window round a shared battle's film, and the drone that films it | generated for Astera with Google Antigravity (`agy`, 2026-12-25) on the owner's account; cut by us |

## Battle marks (`apps/web/public/assets/v2base/battle/`)

From the owner's asset library (`packs.json`, licence confirmed by the owner on 2026-11-11/12). Each file was cut
to its white alpha, resized to 256 px and saved as WebP; nothing else was changed.

| File | Used for | Source file | Pack | Author | Licence |
|---|---|---|---|---|---|
| `field-chevron.webp` | v2 battle: the three chevrons on each field you may attack from, pointing at the base | `interfacemilitarycombathud--sprites--hud--spr-hud-militarycombat-arrow-01-clean.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |
| `../ui/pick-reticle.webp` | v2 battle: the corner reticle on a ship card whose ships can be chosen now | `interfacemilitarycombathud--sprites--icons-status--icon-militarycombat-status-targeted-01-clean.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |
| `target-mark.webp` | v2 battle: the red reticle that locks on a building you order ships at | `icon-militarycombat-status-targeted-01-clean.png` | Interface - Military Combat HUD (v1.0.0) | Synty Studios | Synty (Unity Asset Store) |
| `target-lock.webp` | v2 battle: the four corner brackets that pinch onto what you order ships at (owner 2026-12-18) | `universalvehiclecombat--demoassets--ui--general--targetbox2.png` | Space Combat Kit (v2.8.1) | VSX Games | VSX Games (Unity Asset Store) |
| `../../ui/wait-hex.webp` | the arrival dust: the small hex traced round at its foot while the scene and its shaders get ready (its 15 frames side by side, 96 px each) | `resourcesdata--animation--loading-spinner-{0..14}.png` | GUI Pro - Survival Clean (v2.0.8) | Layer Lab | Layer Lab (Unity Asset Store) |

## Battle sounds (`apps/web/public/assets/audio/battle/*.mp3`)

| Cues | Source | Author | Changed |
| --- | --- | --- | --- |
| `gunLight`, `gunHeavy`, `beam`, `zap`, `hitMetal`, `crunch`, `blast`, `boomShip`, `boomBig`, `rocketBurn`, `loot` | Space Combat Kit (v2.8.1) audio, from the owner's asset library (licence confirmed by the owner, 2026-11-12) | VSX Games | trimmed, high-passed, mono, levelled to -16 LUFS, MP3 (`tools/v2-battle-audio.mjs`) |
| The takes of `gunLight`, `gunHeavy`, `beam`, `hitMetal`, `hitHeavy`, `blast`, `boomLight`, `boomShip`, `boomHeavy`, `boomBig`, `landLight`, `landHeavy`, and `starWon`, `fieldWon`, `warBed` (owner 2026-12-22) | Space Combat Kit (v2.8.1); Sci-Fi Sounds (1.0) and Impact Sounds (1.0) by Kenney (CC0); Sci-Fi SFX (50) `explosion-02.ogg`; Laser shots `laser9`, `laser10`, `laser12`, all from the owner's asset library. Which file is in which take: `TAKES` and `BED` in the tool | VSX Games, Kenney, and the packs' authors | layered, pitched, high-passed, driven, mono, levelled to -16 LUFS, MP3; `warBed` is an 8 s loop mixed from them (`tools/v2-battle-audio.mjs`) |

## Call sound (`apps/web/public/assets/audio/premium/call-v1.mp3`)

| Cue | Source | Changed |
| --- | --- | --- |
| `call` (the fleet over its target, owner 2026-12-18) | Sci-Fi SFX (50) `beep-01.ogg`, from the owner's asset library | first 0.12 s twice with a 75 ms gap, high-passed at 300 Hz, mono, peak -14.8 dBFS, MP3 96 kbps |

## The moon round the base (v2)

All of it is our own: the land, the rocks, the deck's floor and walls, the mine, the solar field, the crystals, the
trucks and the dead ship are modelled and painted by `tools/moonbase`. The two concept pictures it was drawn after
(`assets/source/moonbase/concept/`) were generated for this project; no part of them ships.
