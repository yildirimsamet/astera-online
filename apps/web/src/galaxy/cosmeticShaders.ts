import { RING_SPANS } from './cosmeticRings.js';

/**
 * Programs for the second premium wave. Each new ring and drive compiles alone, so a driver
 * that rejects one leaves every other product drawing, and an unused look never compiles.
 * Animation reads `uTime`; nothing here allocates per frame.
 */
const NOISE = `
  #define TAU 6.28318530718
  #define PI 3.14159265359
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise21(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x),
      mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, amp = .55;
    for (int i = 0; i < 3; i++) { sum += noise21(p) * amp; p = p * 2.03 + vec2(17.1, 9.2); amp *= .5; }
    return sum;
  }
  float gaussian(float x) { return exp(-x * x); }
  vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec3 spectrum(float h) { return .5 + .5 * cos(TAU * (h + vec3(0.0, .33, .67))); }
`;
const OUTPUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/**
 * Ring planes: `vPlane` is the position in the ring plane, in world radii. `uLift` lets a belt
 * undulate out of its plane, so it keeps a visible body when the camera sees it nearly edge-on.
 */
export const ringVertex = `
  varying vec2 vPlane;
  uniform float uTime;
  uniform float uLift;
  void main() {
    vPlane = position.xy;
    vec3 p = position;
    float angle = atan(p.y, p.x);
    p.z += (sin(angle * 3.0 - uTime * .6) * .7 + sin(angle * 7.0 + length(p.xy) * 5.0 + uTime * .9) * .3) * uLift;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

/** GLSL for the belt's own 0–1 coordinate, from the same span as its annulus. */
const across = (span: readonly [number, number]) => `((r - ${span[0].toFixed(3)}) / ${(span[1] - span[0]).toFixed(3)})`;

/** Real ring anatomy from a 1D profile, Keplerian shear, B-ring spokes and ice glints. */
export const saturnFragment = `
  uniform float uTime;
  uniform sampler2D uProfile;
  varying vec2 vPlane;
  ${NOISE}
  void main() {
    float r = length(vPlane);
    float t = ${across(RING_SPANS.saturn)};
    if (t < 0.0 || t > 1.0) discard;
    vec4 profile = texture2D(uProfile, vec2(t, .5));
    float orbit = uTime * .05 / pow(r / ${RING_SPANS.saturn[0].toFixed(3)}, 1.5);
    vec2 moving = spin(vPlane, -orbit);
    float angle = atan(moving.y, moving.x);
    // Soft ringlets and wakes: a gentle grain, never the grooves of a record.
    float ringlets = .92 + .08 * noise21(vec2(t * 180.0, .5));
    float wakes = noise21(moving * 26.0 + t * 13.0);
    float density = profile.a * ringlets * (.94 + .12 * wakes);
    float spokes = smoothstep(.6, .92, noise21(normalize(moving) * 3.2 + 5.0)) * smoothstep(.3, .36, t) * (1.0 - smoothstep(.56, .64, t));
    vec3 colour = pow(profile.rgb, vec3(2.2)) * 1.3 * (1.0 - spokes * .3);
    colour *= .7 + .3 * (.5 + .5 * cos(atan(vPlane.y, vPlane.x) - 2.3));
    vec2 cell = floor(vec2(angle * 160.0, t * 90.0));
    float glint = step(.994, hash21(cell)) * smoothstep(.26, .3, t) * pow(max(0.0, .5 + .5 * sin(uTime * 2.2 + hash21(cell + 7.0) * 60.0)), 16.0);
    colour += vec3(1.3, 1.25, 1.15) * glint;
    float alpha = clamp(density * .95 + glint * .4, 0.0, 1.0);
    if (alpha < .01) discard;
    gl_FragColor = vec4(colour, alpha);
    ${OUTPUT}
  }
`;

/** A rainbow diamond-dust belt under the crystal shards. */
export const prismDustFragment = `
  uniform float uTime;
  varying vec2 vPlane;
  ${NOISE}
  void main() {
    float r = length(vPlane);
    float t = ${across(RING_SPANS.prism)};
    // Two halos under the two crystal lanes, joined by a faint veil.
    float lanes = gaussian((t - .3) * 7.0) + .7 * gaussian((t - .78) * 9.0);
    float body = smoothstep(0.0, .12, t) * (1.0 - smoothstep(.86, 1.0, t)) * (.25 + lanes);
    vec2 moving = spin(vPlane, -uTime * .04);
    float swirl = fbm(moving * 3.2);
    float angle = atan(vPlane.y, vPlane.x);
    float grooves = pow(max(0.0, .5 + .5 * sin(r * 140.0)), 18.0);
    vec3 colour = mix(vec3(.72, .9, 1.15), spectrum(t * 1.3 + angle * .16 + uTime * .025) * 1.25, .65);
    vec2 cell = floor(vec2(atan(moving.y, moving.x) * 170.0, t * 70.0));
    float glitter = step(.982, hash21(cell)) * pow(max(0.0, .5 + .5 * sin(uTime * 3.4 + hash21(cell + 3.0) * 50.0)), 10.0);
    float alpha = body * (.08 + .26 * smoothstep(.35, .8, swirl) + grooves * .18) + glitter * body * 1.2;
    if (alpha < .005) discard;
    gl_FragColor = vec4(colour + glitter * .8, alpha);
    ${OUTPUT}
  }
`;

/** Plasma streams: dark crimson depths, bright ridged filaments and a white-hot inner rim. */
export const infernoFragment = `
  uniform float uTime;
  varying vec2 vPlane;
  ${NOISE}
  float ridge(vec2 p) { return pow(max(0.0, 1.0 - abs(2.0 * noise21(p) - 1.0)), 3.0); }
  void main() {
    float r = length(vPlane);
    float t = ${across(RING_SPANS.inferno)};
    float body = smoothstep(0.0, .1, t) * (1.0 - smoothstep(.55, 1.0, t));
    vec2 moving = spin(vPlane, -uTime * .2 / pow(r, 1.5));
    vec2 q = moving * 2.3;
    float warp = fbm(q + uTime * .08);
    float gas = fbm(q * 1.5 + warp * 1.8 - uTime * .15);
    float filaments = ridge(q * 2.6 + warp * 2.4 - uTime * .3) * .7 + ridge(q * 5.3 - warp * 1.5 + uTime * .2) * .35;
    float heat = body * (gas * .65 + filaments * .75) - .22;
    float rim = gaussian((t - .07) * 34.0) * (.55 + .45 * gas);
    vec3 colour = mix(vec3(.3, .015, .0), vec3(.95, .1, .01), smoothstep(.0, .3, heat));
    colour = mix(colour, vec3(1.5, .5, .06), smoothstep(.3, .6, heat));
    colour = mix(colour, vec3(1.75, 1.4, .8), smoothstep(.62, .9, heat));
    colour += vec3(1.6, 1.25, .8) * rim;
    float alpha = smoothstep(-.05, .32, heat) * .92 + rim * .8;
    if (alpha < .01) discard;
    gl_FragColor = vec4(colour, min(alpha, 1.0));
    ${OUTPUT}
  }
`;

/** A miniature spiral galaxy: two winding arms with thin dust lanes, pink star-forming knots, a warm core. */
export const nebulaFragment = `
  uniform float uTime;
  varying vec2 vPlane;
  ${NOISE}
  void main() {
    float r = length(vPlane);
    float t = ${across(RING_SPANS.nebula)};
    float body = smoothstep(0.0, .14, t) * (1.0 - smoothstep(.42, 1.0, t));
    float angle = atan(vPlane.y, vPlane.x);
    float phase = 2.0 * (angle + log(r) * 2.8 - uTime * .04);
    float arms = pow(max(0.0, .5 + .5 * cos(phase)), 3.0);
    float lanes = pow(max(0.0, .5 + .5 * cos(phase - .75)), 26.0);
    vec2 moving = spin(vPlane, -uTime * .03);
    float gas = fbm(moving * 2.2 + arms * .6);
    // Round star-forming knots strung along the arms (one candidate per cell, most cells empty).
    vec2 knotAt = moving * 13.0, knotCell = floor(knotAt);
    vec2 knotCentre = vec2(hash21(knotCell), hash21(knotCell + 5.0)) * .6 + .2;
    float knotDistance = length(fract(knotAt) - knotCentre);
    float knots = step(.74, hash21(knotCell + 9.0)) * (1.0 - smoothstep(.0, .24, knotDistance)) * arms;
    float knotCore = knots * (1.0 - smoothstep(.0, .08, knotDistance));
    float core = exp(-t * 7.0) * body;
    float density = body * (gas * .45 + arms * .8) * (1.0 - lanes * .6);
    vec3 colour = mix(vec3(.42, .2, 1.1), vec3(1.3, .32, .95), smoothstep(.2, .8, arms + gas * .3));
    colour = mix(colour, vec3(.3, .9, 1.05), smoothstep(.5, 1.0, t) * .45);
    colour += vec3(1.45, .42, 1.0) * knots + vec3(1.2) * knotCore + vec3(1.3, .95, .75) * core;
    vec2 cell = floor(moving * 52.0);
    float star = step(.992, hash21(cell)) * (.4 + .6 * hash21(cell + 2.0)) * (.65 + .35 * sin(uTime * 2.0 + hash21(cell + 1.0) * 30.0));
    float alpha = clamp(density * .82 + knots * .45 * body + core * .5, 0.0, .95) + star * body * 1.1;
    if (alpha < .006) discard;
    gl_FragColor = vec4(colour + star * 1.2, alpha);
    ${OUTPUT}
  }
`;

/**
 * The Envoy ring (owner 2026-12-23), won by bringing three friends: three ion wakes chase each other round one orbit.
 * Each is three strands drawn out of one sharp point, twisting wider and dimmer until the next wake's point cuts in.
 */
export const envoyFragment = `
  uniform float uTime;
  varying vec2 vPlane;
  ${NOISE}
  void main() {
    float r = length(vPlane);
    float third = TAU / 3.0;
    float around = mod(uTime * .16 - atan(vPlane.y, vPlane.x), TAU);
    float back = mod(around, third) / third, wake = floor(around / third);
    float fade = pow(1.0 - back, 1.05) * smoothstep(0.0, .012, back);
    float spread = .1 * smoothstep(0.0, .5, back);
    float strands = 0.0, core = 0.0;
    for (int i = 0; i < 3; i++) {
      float turn = back * 17.0 - uTime * 1.5 + float(i) * third + wake * 1.7;
      float line = r - 1.55 - sin(turn) * spread;
      float near = .62 + .38 * cos(turn);
      strands += gaussian(line / (.012 + .012 * back)) * near;
      core += gaussian(line / .0045) * near;
    }
    // Ions torn off the wake: short grains, brighter close behind its point.
    vec2 grid = vec2(back * 150.0 - uTime * .9, (r - 1.2) * 74.0);
    vec2 cell = floor(grid);
    float grain = step(.93, hash21(cell + wake * 31.0)) * (1.0 - smoothstep(.12, .34, length((fract(grid) - .5) * vec2(.55, 1.0))));
    grain *= gaussian((r - 1.55) / (.05 + .11 * back));
    float track = gaussian((r - 1.55) / .0032) * .2;
    vec3 colour = mix(vec3(.08, .85, 1.4), vec3(.22, .34, 1.35), back);
    vec3 light = colour * strands * fade * 1.25 + vec3(.55, 1.05, 1.3) * core * fade * .75 + colour * grain * (1.0 - back) * 1.5 + colour * track;
    float alpha = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);
    if (alpha < .008) discard;
    gl_FragColor = vec4(light / max(alpha, .001), alpha);
    ${OUTPUT}
  }
`;

/**
 * The Admiral ring (1.800 Trophies — Star Admiral exclusive): twin counter-rotating imperial gold astrolabe tracks,
 * precision radial azimuth ticks, and four gliding sapphire command beacons with trailing wakes.
 */
export const admiralFragment = `
  uniform float uTime;
  varying vec2 vPlane;
  ${NOISE}
  void main() {
    float r = length(vPlane);
    float t = ${across(RING_SPANS.admiral)};
    if (t < 0.0 || t > 1.0) discard;
    float a = atan(vPlane.y, vPlane.x);

    // Twin gilded astrolabe tracks (inner & outer) + recessed center compass groove
    float innerTrack = gaussian((r - 1.33) / .022);
    float outerTrack = gaussian((r - 1.77) / .024);
    float midLine = gaussian((r - 1.55) / .008) * .55;

    // Counter-rotating radial compass ticks: 24 major ticks + 72 fine graduations
    float aOuter = a - uTime * .09;
    float aInner = a + uTime * .13;
    float majorTicks = pow(max(0.0, .5 + .5 * cos(aOuter * 24.0)), 26.0) * smoothstep(.24, .34, t) * (1.0 - smoothstep(.74, .84, t));
    float fineTicks = pow(max(0.0, .5 + .5 * cos(aInner * 72.0)), 22.0) * smoothstep(.18, .28, t) * (1.0 - smoothstep(.46, .54, t)) * .55;

    // Four sapphire orbital command beacons gliding cleanly along the outer track
    float q = TAU / 4.0;
    float around = mod(uTime * .22 - a, TAU);
    float back = mod(around, q) / q;
    float wake = pow(1.0 - back, 2.2) * smoothstep(0.0, .016, back);
    float beaconArc = gaussian((r - 1.77) / (.014 + .024 * back)) * wake;
    float head = gaussian((r - 1.77) / .038) * exp(-back * 55.0);

    // Subtle warm celestial gold dust veil between tracks
    vec2 swirl = spin(vPlane, -uTime * .04);
    float dust = fbm(swirl * 3.8) * smoothstep(.04, .22, t) * (1.0 - smoothstep(.82, .98, t)) * .22;

    vec3 gold = vec3(1.08, .74, .18);
    vec3 brightGold = vec3(1.42, 1.12, .48);
    vec3 sapphire = vec3(.08, .76, 1.55);
    vec3 light = gold * (innerTrack * .90 + outerTrack * .80 + midLine + dust)
      + brightGold * (majorTicks * 1.10 + fineTicks * .75)
      + sapphire * beaconArc * 1.65
      + vec3(.38, .98, 1.75) * head * 1.85;

    float alpha = clamp(max(light.r, max(light.g, light.b)) * .92, 0.0, 1.0);
    if (alpha < .008) discard;
    gl_FragColor = vec4(light / max(alpha, .001), alpha);
    ${OUTPUT}
  }
`;

/** Crystal shards: icy facets with thin-film iridescence on the grazing edges. */
export const shardVertex = `
  attribute float aHue;
  varying float vHue;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vHue = aHue;
    vec4 placed = instanceMatrix * vec4(position, 1.0);
    vec4 view = modelViewMatrix * placed;
    vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vView = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`;
export const shardFragment = `
  uniform float uTime;
  varying float vHue;
  varying vec3 vNormal;
  varying vec3 vView;
  ${NOISE}
  void main() {
    float facing = clamp(abs(dot(normalize(vNormal), normalize(vView))), 0.0, 1.0);
    float edge = pow(max(0.0, 1.0 - facing), 1.3);
    vec3 film = spectrum(edge * 1.6 + vHue + uTime * .05);
    float flash = pow(max(0.0, sin(uTime * 1.3 + vHue * 47.0)), 30.0);
    // Dark glass bodies, so the thin-film colour on their edges is what the eye catches.
    vec3 colour = vec3(.06, .14, .26) * (.5 + .5 * facing) + film * (.12 + edge * 1.9) + vec3(.5, .7, 1.0) * pow(facing, 24.0) * .9 + vec3(1.4) * flash;
    gl_FragColor = vec4(colour, 1.0);
    ${OUTPUT}
  }
`;

/** Shared by the new drives: the plume tube from `cosmeticPlume.ts`, instanced per formation. */
export const plumeVertex = `
  attribute float aEnvelope;
  varying float vEnvelope;
  varying vec2 vUv;
  varying vec4 vBolts;
  varying vec4 vForks;
  varying float vPlumePixels;
  uniform float uTime;
  uniform float uStyle;
  uniform float uPixelHeight;
  uniform float uNozzleCount;
  uniform float uFlashMotor;
  uniform float uFlashOuter;
  ${NOISE}
  void main() {
    vUv = uv;
    vEnvelope = aEnvelope;
    vec3 p = position;
    float travel = uv.y;
    p.xy *= 1.0 + sin(travel * 20.0 - uTime * 7.0 + uv.x * TAU) * .05 * sin(travel * PI);
    vBolts = vec4(0.0);
    vForks = vec4(0.0);
    if (uStyle > 39.5) {
      // Tempest: the envelope crackles and four bolts (plus forks) re-seed a dozen times a second.
      // Each bolt's angle is evaluated once per ring of the tube, so it renders as a jagged
      // polyline between rings: the look of lightning, at vertex rather than pixel cost.
      float tick = floor(uTime * 12.0);
      p.xy *= 1.0 + (hash21(vec2(floor(travel * 10.0), tick)) - .5) * .32 * travel;
      for (int k = 0; k < 4; k++) {
        float seed = tick + float(k) * 17.0;
        float base = float(k) * TAU / 4.0;
        vBolts[k] = base + (noise21(vec2(travel * 6.0, seed)) - .5) * 2.4 + (hash21(vec2(travel * 31.0, seed)) - .5) * .5;
        vForks[k] = base + .5 + (noise21(vec2(travel * 6.0, seed + 31.0)) - .5) * 2.4;
      }
    }
    vec4 transformed = vec4(p, 1.0);
    vec4 diameter = vec4(.32, 0.0, 0.0, 0.0);
    #ifdef USE_INSTANCING
      transformed = instanceMatrix * transformed;
      diameter = instanceMatrix * diameter;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * transformed;
    // Approximate the tube's diameter in CSS pixels, including both parent and nozzle scale.
    // Clip w handles perspective distance and stays 1 for orthographic shop previews.
    vPlumePixels = length((modelViewMatrix * diameter).xyz) * abs(projectionMatrix[1][1])
      * uPixelHeight * .5 / max(.01, gl_Position.w);
    if (uv.x >= 4.0) {
      // Exactly one motor carries the map flash (tempestFlash.ts); overlapping motors cannot amplify it.
      #ifdef USE_INSTANCING
        if (float(gl_InstanceID) != uFlashMotor) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
      #endif
      // A round patch the flash's own size in CSS pixels, still anchored at the real motor and depth-tested.
      vec2 corner = (uv - vec2(4.5, .5)) * 2.0;
      vec2 aspect = vec2(abs(projectionMatrix[0][0] / projectionMatrix[1][1]), 1.0);
      gl_Position.xy += corner * aspect * uFlashOuter / max(1.0, uPixelHeight) * gl_Position.w;
    }
  }
`;

/** Blue forked lightning with yellow/white ignition flashes (`tempestFlash.ts`), round at map range. */
export const tempestFragment = `
  varying float vEnvelope;
  varying vec2 vUv;
  varying vec4 vBolts;
  varying vec4 vForks;
  varying float vPlumePixels;
  uniform float uTime;
  uniform float uNozzleCount;
  uniform float uFlash;
  uniform vec3 uFlashColour;
  uniform float uFlashOuter;
  uniform float uFlashCore;
  ${NOISE}
  float arc(float around, float path, float width) {
    float d = abs(mod(around - path + PI, TAU) - PI);
    return (1.0 - smoothstep(0.0, width, d)) + .45 * exp(-d * 5.0);
  }
  void main() {
    float flash = uFlash;
    float mapDetail = smoothstep(2.0, 6.0, vPlumePixels);
    if (vUv.x >= 4.0) {
      // Round: a dense core of uFlashCore px, fading to nothing at the uFlashOuter px edge.
      float r = length((vUv - vec2(4.5, .5)) * 2.0);
      float coreEdge = uFlashCore / max(1.0, uFlashOuter);
      float core = 1.0 - smoothstep(coreEdge * .55, coreEdge, r);
      float halo = pow(max(0.0, 1.0 - r), 2.4);
      float alpha = clamp(core + halo * .9, 0.0, 1.0) * flash * (1.0 - mapDetail);
      if (alpha < .005) discard;
      // With the subpixel tubes beneath, the peak stays under the galaxy bloom threshold (.78):
      // bloom would swell the flash past its size.
      gl_FragColor = vec4(mix(uFlashColour, vec3(1.0), core * .35) * .55, alpha);
      ${OUTPUT}
      return;
    }
    float along = clamp(vUv.y, 0.0, 1.0);
    float tick = floor(uTime * 12.0);
    vec3 colour;
    float alpha;
    if (vUv.x > 1.5) {
      float flicker = .8 + .2 * hash21(vec2(tick, 3.0));
      colour = mix(vec3(.55, .9, 1.8), vec3(1.6, 1.7, 1.8), exp(-along * 9.0));
      alpha = vEnvelope * flicker * exp(-along * 3.5);
    } else {
      float around = vUv.x * TAU;
      float width = .09 * (1.0 - along * .5);
      float forkSpan = smoothstep(.15, .3, along) * (1.0 - smoothstep(.35, .6, along));
      float bolts = 0.0;
      for (int k = 0; k < 4; k++) {
        float alive = step(.25, hash21(vec2(tick + float(k) * 17.0, 9.0)));
        bolts += alive * (arc(around, vBolts[k], width) + arc(around, vForks[k], width * .6) * forkSpan * .8);
      }
      bolts *= 1.0 - smoothstep(.5, .95, along);
      float sheath = .06 + .08 * noise21(vec2(around * 1.2, along * 5.0 - uTime * 4.0));
      colour = mix(vec3(.1, .22, 1.05), vec3(.75, .95, 1.8), clamp(bolts, 0.0, 1.0));
      colour = mix(colour, vec3(1.4, 1.6, 1.8), exp(-along * 9.0) * .5);
      alpha = (sheath + bolts * 1.25) * vEnvelope;
    }
    // Near-view ignition hands over to the readable map lightning as the tube shrinks.
    float flashHead = flash * mapDetail * (1.0 - smoothstep(.08, .42, along));
    colour = mix(colour, uFlashColour * 2.0, flashHead);
    alpha = max(alpha, flashHead * vEnvelope);
    if (alpha < .005) discard;
    // Subpixel front/back shells can still emit full HDR peaks into the wide bloom chain.
    // Preserve the nearby arcs; retain a small visible flash as the nozzle shrinks.
    // Budget the entire formation: separate motors merge into one pixel at map range.
    float detail = smoothstep(.75, 6.0, vPlumePixels);
    float glowGain = mix(.18, 1.0, detail) / mix(max(1.0, uNozzleCount), 1.0, detail);
    gl_FragColor = vec4(colour, min(alpha, 1.0) * glowGain);
    ${OUTPUT}
  }
`;

/** White light that splits into travelling spectral bands, warp rings and glitter. */
export const prismPlumeFragment = `
  varying float vEnvelope;
  varying vec2 vUv;
  uniform float uTime;
  ${NOISE}
  void main() {
    float along = clamp(vUv.y, 0.0, 1.0);
    vec3 colour;
    float alpha;
    if (vUv.x > 1.5) {
      colour = vec3(1.65, 1.6, 1.55);
      alpha = vEnvelope * exp(-along * 5.0);
    } else {
      float around = vUv.x * TAU;
      float disperse = smoothstep(.04, .5, along);
      vec3 bands = spectrum(along * 1.7 - uTime * .8) * 1.4;
      float rings = pow(max(0.0, .5 + .5 * sin(along * 32.0 - uTime * 10.0)), 12.0) * smoothstep(.04, .22, along);
      float silk = .5 + .5 * sin(around * 4.0 + along * 10.0 - uTime * 2.2);
      vec2 cell = floor(vec2(vUv.x * 40.0, along * 46.0 - uTime * 8.0));
      float glitter = step(.97, hash21(cell)) * smoothstep(.1, .3, along);
      colour = mix(vec3(1.45, 1.42, 1.5), bands, disperse) + vec3(1.3) * rings * .5 + vec3(1.2) * glitter;
      alpha = ((.14 + .3 * silk * disperse + rings * .55) * vEnvelope + glitter * .6) * (1.0 - smoothstep(.55, .95, along));
    }
    if (alpha < .005) discard;
    gl_FragColor = vec4(colour, min(alpha, 1.0));
    ${OUTPUT}
  }
`;

/**
 * The third drive wave (vfx lab 2026-11-12, owner: sell them as exhaust skins). Shared ending: far away a
 * formation's motors merge into one pixel, so they share one glow, as Tempest's do; else bloom swells it.
 * Noise is read on a circle round the tube (`rim`), so the shell has no seam where its UV wraps.
 */
const DRIVE_HEAD = `
  varying float vEnvelope;
  varying vec2 vUv;
  varying float vPlumePixels;
  uniform float uTime;
  uniform float uNozzleCount;
  ${NOISE}
  vec2 rim(float around, float r) { return vec2(cos(around), sin(around)) * r; }
`;
const DRIVE_END = `
  if (alpha < .005) discard;
  float detail = smoothstep(.75, 6.0, vPlumePixels);
  float glowGain = mix(.18, 1.0, detail) / mix(max(1.0, uNozzleCount), 1.0, detail);
  gl_FragColor = vec4(colour, min(alpha, 1.0) * glowGain);
  ${OUTPUT}
`;

/** Mach: a white-hot core, an orange sheath that flickers, standing blue-white shock diamonds. */
export const machPlumeFragment = `
  ${DRIVE_HEAD}
  void main() {
    float along = clamp(vUv.y, 0.0, 1.0);
    float around = vUv.x * TAU;
    float flicker = .93 + .07 * sin(uTime * 57.0);
    // The diamonds stand still in the jet, at the waists of its pinches (see plumeRadius), fading downstream.
    float diamond = pow(max(0.0, .5 - .5 * cos(along * TAU * 5.0 - .6)), 6.0) * (1.0 - smoothstep(0.0, .75, along));
    vec3 colour;
    float alpha;
    if (vUv.x > 1.5) {
      // The core cools fast, so the diamonds stand out down the jet as bright beads.
      float core = pow(max(1.0 - along, 0.0), 2.6);
      colour = vec3(1.0, .9, .75) * core + vec3(.7, .9, 1.0) * diamond;
      alpha = vEnvelope * (core * .9 + diamond * 1.2) * flicker;
    } else {
      float n = noise21(rim(around, 1.3) + vec2(along * 7.0 - uTime * 9.0, along * 3.0));
      float n2 = noise21(rim(around, 3.1) + vec2(along * 15.0 - uTime * 14.0, 7.0));
      float body = pow(max(1.0 - along, 0.0), 1.2);
      // Colour at most 1 in its main channel: brighter would wash the orange to beige in sRGB.
      colour = mix(vec3(1.0, .26, .04) * (.7 + .3 * n), vec3(1.0, .85, .65), diamond);
      alpha = vEnvelope * body * (.2 + .5 * n * n2 + diamond * .6) * flicker;
    }
    ${DRIVE_END}
  }
`;

/** Pulsar: a short violet fighter jet round a white core, breathing with the throttle. */
export const pulsarPlumeFragment = `
  ${DRIVE_HEAD}
  void main() {
    float along = clamp(vUv.y, 0.0, 1.0);
    float around = vUv.x * TAU;
    float throb = .9 + .1 * sin(uTime * 31.0) * sin(uTime * 7.3);
    // The jet's reach breathes with the throb; its tip closes before the tube does.
    float reach = along / throb;
    float tip = 1.0 - smoothstep(.55, .95, reach);
    vec3 colour;
    float alpha;
    if (vUv.x > 1.5) {
      colour = vec3(1.5, 1.45, 1.6);
      alpha = vEnvelope * exp(-reach * 3.2) * tip;
    } else {
      // Violet streaks racing back along the jet.
      float n = noise21(rim(around, 2.2) + vec2(along * 6.0 - uTime * 10.0, 0.0));
      float streak = noise21(rim(around, 5.0) + vec2(along * 2.0 - uTime * 6.0, 3.0));
      colour = vec3(.48, .12, 1.0) * (.7 + .3 * n) + vec3(.2, .1, .3) * streak;
      alpha = vEnvelope * tip * (.16 + .26 * n * streak + .08 * n) * throb;
    }
    ${DRIVE_END}
  }
`;

/** Ion: a blue-white needle with pulses running down it, then a long, slow, turbulent wake. */
export const ionPlumeFragment = `
  ${DRIVE_HEAD}
  void main() {
    float along = clamp(vUv.y, 0.0, 1.0);
    float around = vUv.x * TAU;
    vec3 colour;
    float alpha;
    if (vUv.x > 1.5) {
      float pulse = .82 + .18 * sin(uTime * 9.0 - along * 30.0);
      float needle = pow(max(1.0 - along, 0.0), .8) * exp(-along * 2.2);
      colour = vec3(.85, .95, 1.0) * pulse;
      alpha = vEnvelope * needle * pulse;
    } else {
      float wake = fbm(rim(around, 1.4) + vec2(along * 4.5 - uTime * 1.1, along * 2.0));
      float body = pow(max(1.0 - along, 0.0), .9) * smoothstep(.02, .2, along);
      colour = mix(vec3(.2, .6, 1.0), vec3(.08, .3, 1.0), along) * (.75 + .25 * wake);
      alpha = vEnvelope * body * (.08 + .6 * wake * wake);
    }
    ${DRIVE_END}
  }
`;

/**
 * Supernova Drive (1.000 Trophies — Fleet Commander exclusive): pure blackbody supernova lance —
 * incandescent white-gold Mach shock core, blazing solar-gold to crimson-corona plasma helices,
 * streaking stellar embers, and 3 encircling shock-wave expansion halos (no complementary mud).
 */
export const novaPlumeFragment = `
  ${DRIVE_HEAD}
  void main() {
    float along = clamp(vUv.y, 0.0, 1.0);
    float flicker = .93 + .07 * sin(uTime * 42.0 - along * 20.0);
    vec3 colour;
    float alpha;
    if (vUv.x > 2.95) {
      // Sculpted perpendicular supernova shock-wave corona rings (uv.x 3.0 inner -> 3.95 outer)
      float radial = clamp((vUv.x - 3.0) / 0.95, 0.0, 1.0);
      float ringBand = smoothstep(0.0, 0.28, radial) * (1.0 - smoothstep(0.45, 1.0, radial));
      float dr = (radial - 0.34) * 7.5;
      float sharpEdge = exp(-(dr * dr));
      float breath = 0.80 + 0.20 * sin(uTime * 6.5 - along * 14.0);
      colour = mix(vec3(1.0, 0.72, 0.16), vec3(0.98, 0.20, 0.24), smoothstep(0.2, 0.85, radial))
        + vec3(1.0, 0.94, 0.72) * sharpEdge * 0.65;
      alpha = vEnvelope * (ringBand * 0.62 + sharpEdge * 0.72) * breath;
    } else if (vUv.x > 1.5) {
      // Inner fusion spear: white-hot throat + 4 razor-sharp standing Mach diamonds
      float diamond = pow(max(0.0, .5 + .5 * cos(along * TAU * 4.0 - .5)), 6.0) * (1.0 - smoothstep(.05, .86, along));
      float core = pow(max(1.0 - along, 0.0), 1.9);
      colour = mix(vec3(1.0, 0.74, 0.18), vec3(1.0, 0.97, 0.88), clamp(core * 0.85 + diamond, 0.0, 1.0));
      alpha = vEnvelope * (core * 0.95 + diamond * 1.15) * flicker;
    } else {
      // Outer sculpted plasma corona: pure blackbody gold -> fiery orange -> supernova crimson-rose
      float around = vUv.x * TAU;
      float n1 = fbm(rim(around, 1.7) + vec2(along * 6.5 - uTime * 9.5, along * 2.2));
      float n2 = noise21(rim(around, 3.6) + vec2(along * 14.0 - uTime * 15.0, 4.0));
      float h = .5 + .5 * sin(around * 3.0 + along * 14.0 - uTime * 8.5);
      float helix = h * h;
      float shock = pow(max(0.0, .5 + .5 * cos(along * TAU * 4.0 - .5)), 5.0) * (1.0 - smoothstep(.08, .85, along));
      // Elongated streaking solar sparks (stretched along exhaust axis, never polka dots)
      vec2 streakUv = vec2(vUv.x * 22.0, along * 9.5 - uTime * 4.8);
      vec2 cell = floor(streakUv);
      vec2 local = fract(streakUv) - vec2(0.5);
      float streakShape = (1.0 - smoothstep(0.04, 0.16, abs(local.x))) * (1.0 - smoothstep(0.10, 0.48, abs(local.y)));
      float sparks = step(0.88, hash21(cell)) * streakShape * smoothstep(0.08, 0.25, along) * (1.0 - smoothstep(0.75, 1.0, along));
      float body = pow(max(1.0 - along, 0.0), 0.95);
      vec3 hotGold = vec3(1.0, 0.72, 0.12);
      vec3 solarOrange = vec3(1.0, 0.34, 0.04);
      vec3 novaCrimson = vec3(0.92, 0.10, 0.24);
      vec3 sheathCol = mix(hotGold, solarOrange, smoothstep(0.05, 0.48, along));
      sheathCol = mix(sheathCol, novaCrimson, smoothstep(0.42, 0.92, along));
      colour = sheathCol * (0.72 + 0.36 * n1)
        + vec3(1.0, 0.88, 0.48) * (shock * 0.65 + helix * 0.24 * (1.0 - along))
        + vec3(1.0, 0.92, 0.62) * sparks * 1.1;
      alpha = vEnvelope * body * (0.34 + 0.44 * n1 * n2 + helix * 0.24 + shock * 0.48) * flicker + sparks * 0.85;
    }
    ${DRIVE_END}
  }
`;

/**
 * Standards whose cloth outline is authored in the artwork (transparent outside it).
 * Paid standards add a gilded sheen: light sweeping across bright metal thread and the
 * crests of the folds. Included standards keep plain cloth.
 */
export const bannerVertex = `
  varying vec2 vUv;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec3 p = position;
    float freeEdge = pow(max(0.0, uv.x), 1.2);
    p.z += (sin(uv.x * 9.0 - uTime * 2.4 + uv.y * 2.0) * .10
      + sin(uv.x * 17.0 - uTime * 3.1 + uv.y * 4.0) * .035) * freeEdge;
    p.y += sin(uv.x * 6.0 - uTime * 1.4) * .035 * freeEdge;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
export const bannerFragment = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSheen;
  uniform sampler2D uBanner;
  void main() {
    vec4 art = texture2D(uBanner, vUv);
    if (art.a < .5) discard;
    vec3 ink = pow(art.rgb, vec3(2.2));
    float wave = sin(vUv.x * 9.0 - uTime * 2.4 + vUv.y * 2.0);
    vec3 colour = ink * (.78 + .22 * wave);
    if (uSheen > .5) {
      float thread = smoothstep(.5, .88, dot(art.rgb, vec3(.299, .587, .114)));
      float sweep = fract(uTime * .11 + .241) * 2.6 - .8;
      float across = vUv.x * .85 + (1.0 - vUv.y) * .45;
      float glintDistance = (across - sweep) * 8.0;
      float glint = exp(-glintDistance * glintDistance);
      float crest = pow(max(0.0, .5 + .5 * wave), 6.0);
      colour += ink * thread * (glint * 1.5 + crest * .22);
    }
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
