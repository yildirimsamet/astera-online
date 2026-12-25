/* A world that is one city. Districts are cells on the ball, each with its own street plan; canals of black water part them. */
struct City { float height; float street; float avenue; float water; float shore; float tone; float lit; float gold; float kind; float core; };

const int DISTRICTS = 150;
/** Where district i stands. `sovereignCity.ts` puts its towers by the very same rule. */
vec3 middleOf(int i) {
  float k = float(i), y = 1. - (k + .5 + .38 * sin(k * 1.7)) / float(DISTRICTS) * 2., a = k * 2.399963 + .16 * sin(k * 2.3), w = sqrt(max(0., 1. - y * y));
  return vec3(cos(a) * w, y, sin(a) * w);
}
/** The nearest two district middles: xyz the nearest, w how much further the second is. */
vec4 district(vec3 p, out float id, out float near) {
  vec3 best = vec3(0.);
  float one = 9., two = 9.;
  for (int i = 0; i < DISTRICTS; i++) {
    vec3 s = middleOf(i);
    float d = distance(p, s);
    if (d < one) { two = one; one = d; best = s; id = fract(float(i) * .618034 + .13); } else if (d < two) two = d;
  }
  near = one;
  return vec4(best, two - one);
}
City city(vec3 p) {
  City c;
  vec3 bent = p + .035 * vec3(noise(p * 5.), noise(p * 5. + 9.), noise(p * 5. + 19.));
  float id = 0., near = 0.;
  vec4 home = district(bent, id, near);
  float sea = fbm(p * 1.7 + 3.1, 5, .5) + .12 * noise(p * 9.);
  // Each district's middle stands on land, made or found; so does the whole head of the world, where the crown is.
  float land = max(sea + .10, (.052 - near) * 1.4) + .3 * smoothstep(.60, .74, p.y);
  c.water = smoothstep(.012, -.004, land);
  c.shore = smoothstep(.030, .012, land) * (1. - c.water);
  c.avenue = smoothstep(.0135, .006, home.w);

  vec3 up = home.xyz, east = normalize(cross(vec3(.13, 1., .07), up)), north = cross(up, east);
  float lean = id * PI;
  vec2 at = vec2(dot(bent - up, east), dot(bent - up, north));
  at = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * at;
  float far = length(at);
  vec2 grid;
  // A third of the districts are laid in rings round a great square, the rest in blocks.
  bool rings = id > .62;
  if (rings) grid = vec2(far * 30., atan(at.y, at.x) / TAU * max(6., floor(far * 30.) * 5. + 5.));
  else grid = at * vec2(30., 26.);
  vec2 block = floor(grid), in_ = fract(grid);
  float own = hash1(vec3(block, id * 97.));
  // Big plots are left whole, small ones cut again.
  float cut = own > .45 ? 2. : 1.;
  vec2 small = floor(in_ * cut), inner = fract(in_ * cut);
  float lot = hash1(vec3(block * 3. + small, id * 41. + 5.));
  vec2 rim = min(inner, 1. - inner);
  float edge = min(rim.x, rim.y);
  float road = min(min(in_.x, 1. - in_.x), min(in_.y, 1. - in_.y));
  c.street = smoothstep(.11, .05, road);
  float built = smoothstep(.09, .15, edge) * (1. - c.street);
  float middle = exp(-far * far * 60.);
  float stories = .22 + .5 * lot * lot + .55 * middle * own;
  float setback = smoothstep(.24, .29, edge) * step(.4, lot);
  c.height = built * (stories + setback * .28);
  // Roof ribs and wells.
  c.height -= built * .10 * step(.5, fract(inner.x * 4. + lot)) * step(lot, .4);
  c.tone = lot;
  c.kind = id;
  c.core = exp(-near * near * 85.);
  // Each district has its trade: a few are roofed in gold throughout, most only on their finest roofs.
  c.gold = built * step(id < .34 ? .22 : .74, own) + setback * step(.78, lot);
  c.lit = own;
  float hold = (1. - c.water) * (1. - c.avenue);
  c.height *= hold; c.street *= hold; c.gold *= hold;
  c.avenue *= 1. - c.water;
  return c;
}
void main() {
  vec3 p = onSphere();
  City c = city(p);
  if (uPass == 0) {
    vec3 stone = mix(vec3(.060, .040, .028), vec3(.30, .185, .095), c.tone);
    stone *= mix(vec3(.36, .30, .30), vec3(.95, .74, .52), smoothstep(.3, .9, fract(c.kind * 7.)));
    if (c.kind > .80) stone = mix(vec3(.16, .11, .075), vec3(.60, .46, .29), c.tone);
    vec3 gold = vec3(.86, .47, .115);
    vec3 col = mix(vec3(.030, .021, .017), stone, smoothstep(.02, .2, c.height));
    col = mix(col, gold, clamp(c.gold, 0., 1.) * .92);
    col = mix(col, vec3(.020, .015, .013), c.street * .7);
    col = mix(col, vec3(.028, .018, .012), c.avenue);
    col = mix(col, vec3(.62, .36, .10), c.shore);
    vec3 sea = mix(vec3(.0015, .006, .016), vec3(.004, .020, .042), .5 + .5 * noise(p * 14.));
    col = mix(col, sea, c.water);
    col *= .86 + .28 * noise(p * 6.);
    result = vec4(toSrgb(col), 1.);
  } else {
    // Slopes from the height itself, then the lights: streets as threads, windows as grains, avenues as rivers.
    vec3 east = normalize(vec3(p.z, 0., -p.x) + 1e-6), north = cross(p, east);
    float e = .0016;
    vec2 slope = vec2(city(normalize(p - east * e)).height - city(normalize(p + east * e)).height, city(normalize(p - north * e)).height - city(normalize(p + north * e)).height);
    float busy = smoothstep(-.45, .35, noise(p * 2.6 + 8.));
    float glow = busy * (.16 + .84 * c.core);
    // Windows: grains that crowd towards each district's heart and thin out at its edge.
    float grain = hash1(floor(p * 330.));
    float light = c.street * glow * .62 + c.avenue * (.34 + .3 * busy) + c.shore * .42;
    light += smoothstep(.08, .25, c.height) * smoothstep(1. - .55 * glow, 1., grain) * (.35 + .65 * glow);
    light += smoothstep(.86, .99, c.core) * .5;
    light *= 1. - c.water;
    result = vec4(clamp(slope * .5 + .5, 0., 1.), clamp(light, 0., 1.), 1.);
  }
}
