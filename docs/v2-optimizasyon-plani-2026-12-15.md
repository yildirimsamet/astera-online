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
