// The valley of the Ring World, unrolled: x runs once round the ring, y from its inner shore to its outer one.
// Pass 0: colour. Pass 1: lower half slopes (R round, G across) and city lights (B); upper half water (R), cloud (G), height (B).
// Pass 2: one eighth of the hull: R plate shade, G lit windows, B plate tone.
const float INNER = 1.26, WIDE = .52, RING = INNER + WIDE * .5;
vec3 place(vec2 uv) { float a = uv.x * TAU, r = INNER + uv.y * WIDE; return vec3(cos(a) * r, 0., sin(a) * r); }

float land(vec3 p) {
  vec3 warp = vec3(fbm(p * 2.1 + 3.1, 4, .5), fbm(p * 2.1 + 11.7, 4, .5), fbm(p * 2.1 + 23.9, 4, .5));
  float broad = fbm(p * 1.9 + warp * .55, 5, .5) + .02;
  float chain = ridged(p * 3.6 + warp * .9 + 5., 6, .52);
  float h = broad * 1.5 + smoothstep(.0, .30, broad) * chain * .62 + fbm(p * 14. + warp * 2., 4, .5) * .10;
  return h;
}
float stream(vec3 p, float h) {
  vec3 q = p * 5.2 + vec3(noise(p * 9.), noise(p * 9. + 7.), noise(p * 9. + 13.)) * .45;
  float line = abs(noise(q));
  return (1. - smoothstep(.010, .028, line)) * smoothstep(.02, .08, h) * (1. - smoothstep(.32, .50, h));
}
float cloud(vec3 p) {
  vec3 w = vec3(fbm(p * 2.6 + 31., 4, .5), fbm(p * 2.6 + 47., 4, .5), fbm(p * 2.6 + 61., 4, .5));
  float c = fbm(p * 3.4 + w * 1.5, 7, .56);
  float sheet = fbm(p * vec3(1.6, 5., 1.6) + w * 2.2 + 90., 6, .55);
  return clamp(smoothstep(.02, .42, c) * .95 + smoothstep(.12, .5, sheet) * .5, 0., 1.);
}
vec3 paint(vec3 p, float h, float steep) {
  float warm = fbm(p * .75 + 71., 3, .5) * 1.7;
  float wet = fbm(p * 2.4 + 19., 4, .5) + .1;
  float fine = fbm(p * 38., 4, .6);
  vec3 sea = mix(vec3(.004, .030, .095), vec3(.010, .085, .175), smoothstep(-.7, -.16, h));
  sea = mix(sea, vec3(.030, .33, .37), smoothstep(-.14, -.005, h));
  vec3 grass = mix(vec3(.105, .235, .040), vec3(.032, .125, .030), smoothstep(-.1, .25, wet + fine * .25));
  vec3 sand = mix(vec3(.60, .40, .19), vec3(.42, .20, .085), smoothstep(-.1, .3, fine + h * .6));
  vec3 cold = mix(vec3(.16, .20, .15), vec3(.62, .68, .74), smoothstep(-.15, .2, wet + fine * .3));
  vec3 ground = mix(grass, sand, smoothstep(.16, .46, warm));
  ground = mix(ground, cold, smoothstep(.34, .7, -warm));
  vec3 rock = mix(vec3(.19, .15, .12), vec3(.34, .28, .24), .5 + fine);
  ground = mix(ground, rock, smoothstep(.46, .74, h + steep * .10));
  ground = mix(ground, vec3(.90, .94, 1.), smoothstep(.86, 1.0, h + fine * .12 - warm * .12));
  ground = mix(vec3(.66, .56, .37), ground, smoothstep(.004, .030, h));
  vec3 c = mix(sea, ground, smoothstep(-.003, .003, h));
  return mix(c, vec3(.020, .17, .24), stream(p, h));
}
float city(vec2 uv, vec3 p, float h) {
  float lowland = smoothstep(.012, .05, h) * (1. - smoothstep(.45, .66, h));
  float shore = 1. - smoothstep(.04, .24, h);
  float crowd = smoothstep(-.02, .34, fbm(p * 4.6 + 130., 4, .55) + shore * .16);
  vec2 grid = vec2(uv.x * TAU * RING, uv.y * WIDE) * 210.;
  vec3 own = hash3(vec3(floor(grid), 5.));
  float lamp = step(.42, own.x) * (1. - smoothstep(.18, .52, length(fract(grid) - .5))) * (.35 + own.y);
  float roads = 1. - smoothstep(.0, .035, abs(noise(p * 11. + noise(p * 23.) * .12)));
  return clamp(lowland * (crowd * crowd * lamp * 1.5 + roads * smoothstep(.02, .3, crowd) * .55), 0., 1.);
}

/** Plates laid on plates: each cell splits again or stays whole. */
vec3 hull(vec2 uv) {
  vec2 at = uv * vec2(14., 5.);
  float shade = 1., tone = .5, windows = 0.;
  for (int i = 0; i < 4; i++) {
    float size = exp2(float(i));
    vec2 q = at * size + (i == 0 ? vec2(0.) : vec2(hash1(vec3(float(i), 1., 2.)), 0.));
    q.x = mod(q.x, 14. * size);
    vec2 cell = floor(q), f = fract(q);
    vec3 own = hash3(vec3(cell, float(i) * 17. + 3.));
    if (i > 0 && own.z < .42) continue;
    vec2 edge = min(f, 1. - f) / size;
    float d = min(edge.x * 1.4, edge.y);
    shade *= mix(1., .30, (1. - smoothstep(.004, .016, d)) / (1. + float(i) * .4));
    shade += .20 * (1. - smoothstep(.004, .012, abs(f.y - 1. + .03) / size)) / (1. + float(i));
    tone = mix(tone, own.x, .55 / (1. + float(i) * .3));
    if (i == 2 && own.y > .66) {
      vec2 w = vec2(f.x * 7., f.y * 4.);
      vec3 lit = hash3(vec3(cell * 9. + floor(w), 41.));
      windows = max(windows, step(.45, lit.x) * step(.22, fract(w.x)) * step(fract(w.x), .78) * step(.3, fract(w.y)) * step(fract(w.y), .72) * step(.08, f.y) * step(f.y, .92) * (.4 + .6 * lit.y));
    }
  }
  return vec3(clamp(shade, 0., 1.), windows, tone);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  if (uPass == 2) { result = vec4(hull(uv), 1.); return; }
  bool upper = uPass == 1 && uv.y > .5;
  if (uPass == 1) uv.y = fract(uv.y * 2.);
  vec3 p = place(uv);
  float h = land(p);
  float e = .0022;
  vec3 away = normalize(p);
  float across = land(p + away * e), round_ = land(p + vec3(-away.z, 0., away.x) * e);
  vec2 slope = vec2(round_ - h, across - h) / e * .085 * smoothstep(-.01, .02, h);
  float water = max(1. - smoothstep(-.004, .002, h), stream(p, h));
  if (uPass == 0) { result = vec4(toSrgb(paint(p, h, length(slope))), 1.); return; }
  if (upper) { result = vec4(water, cloud(p), clamp(h, 0., 1.), 1.); return; }
  result = vec4(clamp(slope * .5 + .5, 0., 1.), city(uv, p, h) * (1. - water), 1.);
}
