import * as THREE from 'three';
import { joined, made, plate, seated, type Seat } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE ADMIRAL'S IMPERIAL ASTROLABE & ESCORT ARMADA (1.800 Trophies — Star Admiral exclusive):
 * A solid 3D orbital command assembly in one draw: starry sapphire navigation chart, brushed
 * imperial gold collar & counter-rotating filigree arches, four winged cardinal command bastions
 * crowned with pulsing star-sapphire crystals, obsidian-titanium battlement outer bezel, and
 * six sculpted 3D escort cruisers actively patrolling the orbital command lane.
 */
const KIND = { gold: 0, obsidian: 1, chart: 2, sapphire: 3, crimson: 4, drive: 5 } as const;
const MOVER = { inner: 0, lattice: 1, outer: 2, fleet: 3 } as const;

type Point = readonly [number, number];
const circle = (radius: number, steps: number): Point[] =>
  Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius] as const;
  });

function cut(outline: readonly Point[], holes: readonly (readonly Point[])[], thick: number, bevel: number, kind: number, lift = 0): THREE.BufferGeometry {
  const pts = (src: readonly Point[]) => src.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(pts(outline));
  shape.holes = holes.map(h => new THREE.Path(pts(h)));
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(thick - bevel * 2, 1e-4),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 1,
  });
  body.translate(0, 0, lift - Math.max(thick - bevel * 2, 1e-4) / 2);
  return made(body, kind);
}

/** One sculpted winged cardinal command bastion centred at (0, 0) pointing outward along +Y. */
function cardinalBastion(simple: boolean): THREE.BufferGeometry {
  const bevel = simple ? 0 : 0.006;
  const parts: THREE.BufferGeometry[] = [];
  // Stepped octagonal dark-titanium bastion deck
  const deck = circle(0.145, 8);
  parts.push(cut(deck, [], 0.048, bevel, KIND.obsidian, 0.01));
  // Raised brushed-gold command collar
  parts.push(cut(circle(0.112, 8), [circle(0.068, 8)], 0.032, bevel, KIND.gold, 0.036));
  // Swept triple-pinion admiral wings flanking left & right
  for (const side of [-1, 1] as const) {
    const wingOutline: Point[] = [
      [side * 0.08, -0.05],
      [side * 0.25, -0.08],
      [side * 0.34, -0.01],
      [side * 0.27, 0.045],
      [side * 0.30, 0.095],
      [side * 0.19, 0.115],
      [side * 0.07, 0.08],
    ];
    const pts = side > 0 ? wingOutline : [...wingOutline].reverse();
    parts.push(cut(pts, [], 0.026, bevel * 0.8, KIND.gold, 0.022));
    if (!simple) {
      const inlay: Point[] = [
        [side * 0.11, -0.02],
        [side * 0.24, -0.035],
        [side * 0.26, 0.015],
        [side * 0.11, 0.035],
      ];
      parts.push(cut(side > 0 ? inlay : [...inlay].reverse(), [], 0.014, 0, KIND.crimson, 0.036));
    }
  }
  // Forward prow spearhead pointing radially outward (+Y)
  const prow: Point[] = [[0, 0.28], [0.065, 0.11], [0.036, 0.07], [-0.036, 0.07], [-0.065, 0.11]];
  parts.push(cut(prow, [], 0.034, bevel, KIND.gold, 0.024));
  // Levitating faceted star-sapphire plasma beacon crystal above bastion heart
  const gem = new THREE.OctahedronGeometry(0.066, 0);
  gem.scale(0.82, 0.82, 1.55);
  gem.translate(0, 0, 0.105);
  parts.push(made(gem, KIND.sapphire));
  return joined(parts);
}

/** One sleek 3D miniature Imperial Escort Cruiser pointing forward along +Y (tangent to orbit). */
function escortCruiser(simple: boolean): THREE.BufferGeometry {
  const bevel = simple ? 0 : 0.004;
  const parts: THREE.BufferGeometry[] = [];
  // Swept arrowhead armored hull
  const hull: Point[] = [
    [0, 0.16],
    [0.036, 0.05],
    [0.095, -0.055],
    [0.082, -0.105],
    [0.034, -0.082],
    [0.022, -0.11],
    [-0.022, -0.11],
    [-0.034, -0.082],
    [-0.082, -0.105],
    [-0.095, -0.055],
    [-0.036, 0.05],
  ];
  parts.push(cut(hull, [], 0.030, bevel, KIND.obsidian, 0));
  // Brushed gold spine & forward spear prow
  const spine: Point[] = [[0, 0.175], [0.024, 0.035], [0.018, -0.09], [-0.018, -0.09], [-0.024, 0.035]];
  parts.push(cut(spine, [], 0.024, bevel * 0.7, KIND.gold, 0.016));
  // Crimson wing heraldry accents
  if (!simple) {
    for (const side of [-1, 1] as const) {
      const stripe: Point[] = [
        [side * 0.032, 0.01],
        [side * 0.082, -0.055],
        [side * 0.072, -0.085],
        [side * 0.028, -0.035],
      ];
      parts.push(cut(side > 0 ? stripe : [...stripe].reverse(), [], 0.014, 0, KIND.crimson, 0.018));
    }
    // Raised bridge tower
    const bridge: Point[] = [[0, -0.015], [0.015, -0.055], [-0.015, -0.055]];
    parts.push(cut(bridge, [], 0.026, 0.002, KIND.gold, 0.032));
  }
  // Glowing cyan-white thruster flare cone behind stern (-Y)
  const flare = new THREE.ConeGeometry(0.026, 0.16, simple ? 4 : 8);
  flare.rotateX(Math.PI);
  flare.translate(0, -0.18, 0);
  parts.push(made(flare, KIND.drive));
  return joined(parts);
}

/** Outer battlement bezel outline with 24 crisp scalloped imperial crown teeth. */
function battlementOuter(rBase: number, rTip: number, teeth: number): Point[] {
  const out: Point[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    for (const [r, off] of [[rBase, -0.34], [rTip, -0.14], [rTip, 0.14], [rBase, 0.34]] as const) {
      const ang = a + off * step;
      out.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
  }
  return out;
}

export function admiralGeometry(simple = false): THREE.BufferGeometry {
  const bevel = simple ? 0 : 0.006;
  const parts: THREE.BufferGeometry[] = [];
  const seat = (shape: THREE.BufferGeometry, ...seats: Seat[]): void => {
    parts.push(seated(shape, seats));
  };

  // 1. INNER STAR-CHART RING (MOVER.inner): starry sapphire lacquer + twin golden torus rails + 12 chevron ticks
  const innerSegs = simple ? 48 : 128;
  const innerParts: THREE.BufferGeometry[] = [
    cut(circle(1.44, innerSegs), [circle(1.24, innerSegs)], 0.032, 0, KIND.chart, 0),
    cut(circle(1.255, innerSegs), [circle(1.195, innerSegs)], 0.052, bevel, KIND.gold, 0.006),
  ];
  if (!simple) {
    innerParts.push(
      made(new THREE.TorusGeometry(1.445, 0.014, 6, 128).translate(0, 0, 0.012), KIND.gold),
      made(new THREE.TorusGeometry(1.25, 0.012, 6, 128).translate(0, 0, 0.016), KIND.gold),
    );
    // 12 raised imperial golden compass chevrons along inner star chart
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const major = i % 3 === 0;
      const w = major ? 0.028 : 0.017;
      const l = major ? 0.072 : 0.048;
      const tick = plate([[-w, 1.34 - l * 0.5], [0, 1.34 + l * 0.6], [w, 1.34 - l * 0.5], [0, 1.34 - l * 0.15]], 0.024, 0.004)
        .translate(0, 0, 0.022)
        .rotateZ(ang);
      innerParts.push(made(tick, major ? KIND.gold : KIND.sapphire));
    }
  }
  seat(joined(innerParts), [MOVER.inner, 0, 0, 0]);

  // 2. COUNTER-ROTATING ASTROLABE STRUTS & 4 WINGED CARDINAL BASTIONS (MOVER.lattice)
  const strutParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = ((i + 0.5) / 8) * Math.PI * 2;
    const arch: Point[] = [[-0.042, 1.43], [-0.024, 1.85], [0.024, 1.85], [0.042, 1.43]];
    strutParts.push(cut(arch, [], 0.026, bevel * 0.7, KIND.gold, -0.004).rotateZ(ang));
    if (!simple) {
      const spine: Point[] = [[-0.012, 1.46], [-0.008, 1.82], [0.008, 1.82], [0.012, 1.46]];
      strutParts.push(cut(spine, [], 0.018, 0, KIND.obsidian, 0.014).rotateZ(ang));
    }
  }
  seat(joined(strutParts), [MOVER.lattice, 0, 0, 0]);

  const bastion = cardinalBastion(simple);
  seat(
    bastion,
    ...([0, 1, 2, 3] as const).map((i): Seat => [MOVER.lattice, (i / 4) * Math.PI * 2, 1.56, i]),
  );

  // 3. OUTER OBSIDIAN-TITANIUM & GOLD BATTLEMENT BEZEL (MOVER.outer)
  const outerSegs = simple ? 48 : 144;
  const outerParts: THREE.BufferGeometry[] = [
    cut(battlementOuter(1.94, 2.02, 24), [circle(1.81, outerSegs)], 0.048, bevel, KIND.obsidian, 0),
    cut(circle(1.86, outerSegs), [circle(1.80, outerSegs)], 0.056, bevel, KIND.gold, 0.008),
  ];
  if (!simple) {
    outerParts.push(
      made(new THREE.TorusGeometry(1.945, 0.013, 6, 144).translate(0, 0, 0.016), KIND.gold),
    );
    // 24 radiant sapphire inlays inset into each outer battlement crest
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rivet = new THREE.OctahedronGeometry(0.018, 0);
      rivet.scale(1, 1, 0.7);
      rivet.translate(Math.cos(ang) * 1.975, Math.sin(ang) * 1.975, 0.026);
      outerParts.push(made(rivet, i % 2 === 0 ? KIND.sapphire : KIND.gold));
    }
  }
  seat(joined(outerParts), [MOVER.outer, 0, 0, 0]);

  // 4. SIX SCULPTED 3D ESCORT CRUISERS PATROLLING THEIR OWN DEDICATED OUTER LANE CLEAR OF BASTIONS (MOVER.fleet)
  const cruiser = escortCruiser(simple);
  const fleetCount = simple ? 4 : 6;
  seat(
    cruiser,
    ...Array.from({ length: fleetCount }, (_, i): Seat => [MOVER.fleet, ((i + 0.5) / fleetCount) * Math.PI * 2, 1.74, i]),
  );

  return joined(parts);
}

const vertex = /* glsl */ `
  attribute vec4 aSeat;
  attribute float aKind;
  varying float vKind;
  varying vec2 vPlace;
  varying vec2 vOwn;
  varying vec3 vAlong;
  varying vec3 vAcross;
  varying float vPulse;

  void main() {
    vKind = aKind;
    vOwn = position.xy;
    float mover = aSeat.x;
    float baseAngle = aSeat.y;
    float orbitR = aSeat.z;
    float idx = aSeat.w;
    vPulse = 0.0;

    vec3 p = position;
    vec3 n = normal;
    float turn = 0.0;
    vec2 at = vec2(0.0);
    float lift = 0.0;

    if (mover < 0.5) {
      // Inner star-chart ring: stately clockwise turn
      turn = -uTime * 0.055;
      at = spin(p.xy, turn);
      n.xy = spin(n.xy, turn);
    } else if (mover < 1.5) {
      // Counter-rotating astrolabe filigree & 4 cardinal command bastions
      turn = uTime * 0.068;
      if (orbitR > 0.1) {
        // Cardinal bastion mounted at (baseAngle + turn) pointing radially outward (+Y -> radial)
        float worldA = baseAngle + turn;
        float orient = worldA - 1.5707963;
        // Floating crystal bobs softly in z
        if (aKind > 2.5 && aKind < 3.5) {
          float bob = 0.018 * sin(uTime * 2.4 + idx * 1.57);
          p.z += bob;
          p.xy = spin(p.xy, uTime * 1.1 + idx);
          n.xy = spin(n.xy, uTime * 1.1 + idx);
          vPulse = 0.5 + 0.5 * sin(uTime * 2.4 + idx * 1.57);
        }
        vec2 local = spin(p.xy, orient);
        n.xy = spin(n.xy, orient);
        at = local + vec2(cos(worldA), sin(worldA)) * orbitR;
      } else {
        at = spin(p.xy, turn);
        n.xy = spin(n.xy, turn);
      }
    } else if (mover < 2.5) {
      // Outer obsidian-gold battlement bezel
      turn = -uTime * 0.036;
      at = spin(p.xy, turn);
      n.xy = spin(n.xy, turn);
    } else {
      // 6 sculpted 3D escort cruisers patrolling tangentially along the command lane
      float worldA = baseAngle + uTime * 0.24;
      // Forward nose (+Y) aligns tangentially counter-clockwise along orbit
      float orient = worldA;
      lift = 0.075 + 0.022 * sin(uTime * 1.8 + idx * 2.1);
      // Slight graceful bank into the turn
      float bank = 0.22;
      vec2 xz = spin(vec2(p.x, p.z), bank);
      vec2 nxz = spin(vec2(n.x, n.z), bank);
      p.x = xz.x; p.z = xz.y;
      n.x = nxz.x; n.z = nxz.y;
      vec2 local = spin(p.xy, orient);
      n.xy = spin(n.xy, orient);
      at = local + vec2(cos(worldA), sin(worldA)) * orbitR;
      vPulse = 0.65 + 0.35 * sin(uTime * 11.0 + idx * 3.1);
    }

    vPlace = at;
    vec2 away = length(at) > 1e-4 ? normalize(at) : vec2(1.0, 0.0);
    vAlong = inRoom(vec3(away.x, 0.0, -away.y));
    vAcross = inRoom(vec3(-away.y, 0.0, -away.x));
    stand(vec3(at.x, p.z + lift, -at.y), vec3(n.x, n.z, -n.y));
  }
`;

const fragment = /* glsl */ `
  varying float vKind;
  varying vec2 vPlace;
  varying vec2 vOwn;
  varying vec3 vAlong;
  varying vec3 vAcross;
  varying float vPulse;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }

  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    vec3 along = normalize(vAlong), across = normalize(vAcross);
    float light = mix(0.36, 1.0, sunlit());
    float sun = max(0.0, dot(n, uKey));
    float level = smoothstep(0.75, 0.95, abs(dot(n, normalize(cross(along, across)))));
    float R = length(vPlace);
    float ang = atan(vPlace.y, vPlace.x);
    vec3 colour;

    if (vKind < 0.5) {
      // Sunray-brushed Imperial Gold
      float ray = hash(vec2(floor(ang * 120.0), 5.0)) - 0.5;
      vec3 face = normalize(n + level * (along * 0.30 + across * (ray * 0.14 + 0.18 * sin(ang * 4.0))));
      colour = gold(face, toEye) * light;
    } else if (vKind < 1.5) {
      // Deep obsidian-titanium naval armor steel with crisp studio reflections
      vec3 face = normalize(n + level * along * 0.18);
      vec3 seen = studio(reflect(-toEye, face));
      float fres = pow(1.0 - clamp(dot(face, toEye), 0.0, 1.0), 3.2);
      colour = (vec3(0.014, 0.020, 0.036) + vec3(0.055, 0.072, 0.115) * sun + seen * vec3(0.42, 0.52, 0.72) + vec3(0.18, 0.44, 0.88) * fres * 0.28) * light;
    } else if (vKind < 2.5) {
      // Deep Royal Admiral Aventurine Sapphire Star-Chart + Precision Bearing Ticks + Sweeping Radar Light
      float turn = ang / TAU;
      vec3 seen = studio(reflect(-toEye, n));
      colour = vec3(0.004, 0.014, 0.058) + vec3(0.012, 0.048, 0.165) * smoothstep(1.24, 1.44, R) + seen * vec3(0.015, 0.028, 0.065);
      // Twinkling starlight specks inside deep royal midnight glass
      vec2 grid = vec2(turn * 560.0, R * 110.0), cell = floor(grid);
      float own = hash(cell);
      vec2 off = (vec2(hash(cell + 3.0), hash(cell + 7.0)) - 0.5) * 0.68;
      float speck = step(0.74, own) * (1.0 - smoothstep(0.08, 0.28, length(fract(grid) - 0.5 - off)));
      float wink = pow(max(0.0, sin(own * 80.0 + uTime * 1.6)), 5.0);
      colour += mix(vec3(0.48, 0.84, 1.45), vec3(1.35, 0.96, 0.45), hash(cell + 11.0)) * speck * (0.28 + 1.5 * wink);
      // Precision golden degree ticks & concentric navigation orbit line
      float deg = abs(fract(turn * 72.0 + 0.5) - 0.5) / 72.0 * TAU * R;
      float tick = (1.0 - smoothstep(0.0025, 0.0055, deg)) * step(1.37, R) * step(R, 1.425);
      float orbitLine = 1.0 - smoothstep(0.003, 0.007, abs(R - 1.34));
      // Sweeping cyan-gold tactical scanner wave
      float sweep = pow(max(0.0, cos((ang - uTime * 0.85) * 0.5)), 12.0);
      colour = mix(colour, vec3(1.0, 0.82, 0.42), max(tick * 0.88, orbitLine * 0.58));
      colour += vec3(0.24, 0.82, 1.35) * sweep * 0.34;
      colour *= mix(0.62, 1.0, light);
    } else if (vKind < 3.5) {
      // Faceted luminous Star-Sapphire crystal beacon
      vec3 seen = studio(reflect(-toEye, n));
      float fres = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 2.2);
      colour = vec3(0.14, 0.62, 1.18) * (0.85 + 0.35 * vPulse) + vec3(0.75, 0.96, 1.55) * (0.45 * sun + 0.65 * fres) + seen * vec3(0.35, 0.72, 1.1) * 0.45;
    } else if (vKind < 4.5) {
      // Imperial Crimson-Ruby Enamel inlay
      vec3 seen = studio(reflect(-toEye, n));
      colour = (vec3(0.46, 0.028, 0.075) * (0.45 + 0.9 * sun) + seen * vec3(0.85, 0.22, 0.28) * 0.55) * light;
    } else {
      // Incandescent Escort Cruiser Ion Engine Thruster
      colour = vec3(0.55, 0.95, 1.65) * (0.95 + 0.45 * vPulse);
    }

    gl_FragColor = vec4(colour, 1.0);
    ${RING_FRAGMENT_END}
  }
`;

export function admiralMaterial(): THREE.ShaderMaterial {
  const material = ringMaterial(vertex, fragment);
  material.side = THREE.DoubleSide;
  return material;
}
