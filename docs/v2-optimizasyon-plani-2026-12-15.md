# v2 optimisation plan (2026-12-15)

Owner, 2026-12-15: "optimizasyon sorunları var. Cihaz baya zorlanıyor." The plan below was shown to the owner the same
night. It waits for the owner's pick of items; the owner first asked for the two big tasks of the third night list
(siege mind, living base). Handbook: EN-14 (measure before optimising), EN-19 (frame budget, profile first).

## Measured (desktop Chromium, Vulkan, 350 × 812 at DPR 2; the S22 was not on USB)

Draw calls were counted by wrapping `drawElements`/`drawArrays`(+Instanced) per animation frame (`apps/web/zz-calls.mjs`).

| Scene | fps | draw calls per frame |
| --- | --- | --- |
| Base, nothing moving | 60 | 43 |
| KM5 practice, plan | 60 | 112 |
| KM5 practice, field fight | 60 | 134–167 |
| KM5 practice, late fight | 60 | 156–203 |
| KM5 fight, CPU throttled 4× (phone-like) | 30 | 199–223 |

CPU profile of the throttled fight (4 s): 39 % idle/program, 19 % three.js renderer, 13.8 % React's dev JSX runtime,
~3 % `field.ts` (the rules), ~2 % `SiegeLayer`, ~1 % `SiegeFx`. Of the JSX time the battle cards lead (TroopCard,
LevelStars, BattleHud), then BattleMarks, TypeModels, SiegeLayer, BuildingModels.

So the bottleneck on a slow CPU is the main thread, not the GPU. The owner plays the local game on the Vite dev server
(:5175): the dev build of React alone is about 14 % of the fight's CPU, absent in a production build. Its weight on the
phone is not measured.

The base renders at `dpr={[1, dprCap]}` with `balanced` = 1.5 (`lib/quality.ts`), `antialias: true`, a 2048² PCF shadow
map updated only on change (`gl.shadowMap.autoUpdate = false`), and `frameloop` always while awake.

## Plan (each: what, why, does it change the look)

1. **Play the production build locally.** Serve the local game as a production build instead of the dev server.
   Why: the dev build is slower; part of the felt lag may be it. Look: none.
2. **Measure on the phone.** S22 over USB, Chrome remote profiling (memory `astera-phone-profiling`): frame time split
   CPU vs GPU. Why: desktop hides phone cost (EN-14, EN-19). Look: none.
3. **Base at 30 fps when idle.** Back to 60 on touch, camera motion or any running effect. Why: the base draws 60 frames
   a second while nothing moves; heat and battery. Matters more once the base comes alive (third night list, task 2).
   Look: idle animations at 30 fps, hardly seen; panning and zoom stay 60.
4. **Adaptive resolution.** In a fight, below 50 fps drop the pixel ratio 1.5 → 1.25 → 1.0 and climb back when smooth
   (drei `PerformanceMonitor` or our own). Why: fill rate is the phone GPU's main cost; 1.5 → 1.0 is ~56 % fewer pixels.
   Look: only on a struggling device, only then, slightly softer.
5. **Battle cards render only when they change.** Memoise TroopCard / LevelStars / the tray so a frame's redraw does not
   rebuild them. Why: the main thread is the bottleneck and these lead the JSX time. Look: none.
6. **Fewer draw calls in a fight.** Merge effect layers so a fight stays under ~100 calls. Why: each call costs CPU on a
   phone; sources put mid-range phones in trouble past a few hundred. Look: none.
7. **Shadows at most twice a second in a fight.** Falling buildings now redraw the whole shadow map each time. Look: a
   fallen building's shadow may lag up to half a second.

Recommended order: 1 and 2 first, then 3–6 with the measurements; 7 if the shadow lag is accepted.

## Sources

- https://r3f.docs.pmnd.rs/advanced/scaling-performance
- https://threejs.org/manual/en/responsive
- https://salivity.github.io/three.js/article/limit-three-js-pixel-ratio-for-retina-performance
- https://discourse.threejs.org/t/changing-pixelratio-based-on-fps-good-or-bad-idea/34563
- https://dev.to/alanwest/why-your-react-three-fiber-gallery-drops-to-5-fps-and-how-to-fix-it-4661
- https://discussions.unity.com/t/thoughts-on-overdraw/611282
- https://discourse.threejs.org/t/problems-with-performance-on-mobile-devices/23734

## 2026-12-18: the owner's DevTools profile (43 s, dev server)

The owner profiled the game in Chrome on the Vite dev server: INP 306 ms. The profile maps to these items. They wait
for the owner's pick. Each item gets a test first, one item per commit, and a before/after measurement on the same
scene. None of them changes the look. Handbook: EN-19 (frame budget, profile first).

| Profile row | Cause in code | Fix | Risk |
| --- | --- | --- | --- |
| `createTask`, `Run console task`, `jsxDEV`, `scheduler.development` (~5 s) | React dev build | Measure on a production build first (plan item 1) | none |
| `bufferSubData` (406 ms) | `Hulls.tsx` uploads the whole 420-slot `instanceMatrix`/`instanceColor` of every body, rim and cloak, plus 420 × types marks, every frame; `GroundShadows.tsx` the same (400) | Upload only `count` (`clearUpdateRanges` + `addUpdateRange`, as `galaxy/hullBatches.ts` already does) | low |
| `getProgramInfoLog` (1 s), `texSubImage2D`, likely the 306 ms INP | `BuildingFigure`/`ShipFigure` open a new `<Canvas>` (a new WebGL context) on every info/upgrade sheet: shaders, PMREM and textures from scratch | Show the painted art first; mount the 3D figure after the sheet opens and swap once compiled (`compileAsync`, the `galaxy/SceneWarmup.tsx` pattern). Later, if needed: one shared canvas with drei `View` | low–medium |
| `smoothNormals hullModel.ts:88` + `:100` (1.1 s) | String key and `new Vector3` per vertex; recomputed on every `Hulls`/`TypeModels` rebuild (a lifted building, `room` crossing a power of two, each figure) | Numeric keys, no per-vertex allocation, cached per model; test: output identical to today's | low |
| `applyMatrix4`/`scale`/`translate` (840 ms) | `bakeHull` per model on every rebuild | Cache the baked hull per model and pose | low–medium (shared geometry vs dispose) |
| `getProgramInfoLog` in battle | First draw compiles synchronously (`checkShaderErrors`) | Warm battle shaders behind the loading moment (`compileAsync`); `checkShaderErrors` only in dev | medium (prod would lose shader error logs). Done: see item 6 below; `checkShaderErrors` left on |
| `texSubImage2D` (339 ms) | `SiegeLayer.tsx:328-344`: `smoke.clone()`/`fire.clone()` per burning building; three's `Texture.copy` sets `needsUpdate`, re-uploading the whole sheet each time | Frame textures cloned once at mount, sprites swap `map` | low |
| `loop` (4 s self) | r3f frame loop; V8 inlines the `useFrame` callbacks into it | Unknown: profile a production build with source maps before touching | — |

### Done 2026-12-18 (uncommitted, astera-v2 worktree)

Measured on the KM 5 practice lab (`?v2base=1&practice=km5`), desktop Chromium Vulkan, 350 × 812 at DPR 2, a production
React build with the lab switched on (scratch config, not in the repo). Same scene before and after.

| Item | Change | Before | After |
| --- | --- | --- | --- |
| 0 | Dev vs production build, fight at 4× CPU | dev: 80 frames in 4 s, p95 117 ms, 1.4 s long tasks | prod: 105–133 frames, p95 50–67 ms, 0.07–0.57 s |
| 1 | `instanceUpload.ts` `uploadFirst`: Hulls (body, rim, cloak, marks) and GroundShadows send only the slots drawn | 2035 KB buffer upload a frame | 406 KB (−80 %); frames at 4×: 105–133 → 130–141 |
| 3 | `smoothNormals` with a numeric hash table (bit-identical, oracle test). Buildings still compute it per build: `BuildingRig` makes new part geometry each time | 1.6 s in a 4×-throttled opening (dev) | 0.35–0.43 s |
| 4 | `bakeHull` bakes once per model/facing/pose, each caller gets its own copy | 3.4 s in a 4×-throttled opening (dev) | only the first bake; the base's parked fleet and a second battle reuse it |
| all | Battle opening, production build, 4× CPU, long tasks in the first 8 s (3 runs each) | 6.9 / 7.5 / 9.8 s | 3.6 / 3.7 / 4.7 s |

Looks: battle and base screenshots differ from before no more than two "before" runs differ from each other.

Not done, measured first: item 5 (`SiegeLayer` texture clones) moves ~3 KB a frame in this fight, too little to be
worth a change. Item 2 (info-sheet figures) measured on the lab's sheet (`&stage=FLEET_HANGAR&level=5`, 4× CPU): the
whole figure costs ~100 ms of GL work (11 programs, 7 textures, a 7 ms context), spread over frames after the model
loads, with no long task once the sheet is up: not worth a change. Open: three's per-vertex accessors on the packed meshes.

### Item 6 done 2026-12-18: the dust waits for a ready scene (owner: "shader'ları yükleyip öyle ekranı açalım")

The base, the live battle and the practice battle (`BaseScene onWarm` + `ArrivalCurtain warm`, `sceneReady.tsx`):

1. **Every waiting part counts.** The scene loads in a waterfall (ground → buildings → their surfaces → ships, rocket,
   effects). Between two steps nothing is loading, and the dust parted there over an empty base at 4× CPU (the
   buildings' surfaces were fetched after it parted). Scene `Suspense` fallbacks are now `ScenePending`, counted by
   `SceneLoading`; the scene is loaded once nothing loads and no part waits, for 300 ms.
2. **Shaders compiled together, unseen.** Then `SceneShaders` runs the galaxy's `SceneWarmup` (`compileAsync` on
   material copies + `compile`) with the scene's drawing held (`SceneRenderGate`).
3. **One unseen draw.** The first frame after compiling still read 33 program logs and uploaded 109 textures (~470 ms
   at 1×). One `gl.render` behind the dust does that work before it parts.
4. Never past `SCENE_HOLD_MS` (5 s): the dust parts and the scene draws whatever is still missing.
5. While it holds, a quiet hex is traced round at its foot (`.gk-curtain__wait`, `assets/ui/wait-hex.webp`, GUI Pro
   Survival Clean loader, CREDITS.md).

Practice battle, production build, curtain open time and long tasks in the 2.5 s after it parts (3 runs each):

| CPU | Before | After |
| --- | --- | --- |
| 1× | opens 2.6–3.0 s, 0 ms after | opens 2.4–2.6 s, 0 ms after |
| 4× | opens 1.8–1.9 s over a half-built base, then 1.7–1.9 s of long tasks (max ~0.7 s) | opens 5.4–6.5 s on the whole scene; 0 ms after in 2 runs, 1.2 s in the run that hit the 5 s hold |

At 4× the whole scene needs ~5.5–6.5 s, so a slow phone may reach the hold and still stutter once after it parts.
Raising `SCENE_HOLD_MS` would trade that for more dust; not done without a phone measurement.
