/**
 * A STORM GIANT AS JUNO SAW JUPITER. Colour is laid down in calm bands, then carried along the wind: every pixel is
 * walked back through jets, great storms and three sizes of eddy, and takes the colour of where its cloud came from.
 * Pass 0 colour. Pass 1 form: RG the slope of the cloud tops (tangent space), B where lightning lives.
 */
const int STORMS = 22;
vec4 storm(int i) {
  // The Eye of the storm first, then its companions; xyz where, w how wide.
  if (i == 0) return vec4(normalize(vec3(-.56, .12, .80)), .36);
  if (i == 1) return vec4(normalize(vec3(.82, .34, -.35)), .22);
  if (i == 2) return vec4(normalize(vec3(-.1, .5, -.86)), .19);
  vec3 h = hash3(vec3(float(i), 7., 3.)), k = hash3(vec3(float(i), 2., 9.));
  // Spread by the golden angle, so no storm sits on another.
  float lat = asin(clamp(-.88 + 1.76 * (float(i) + h.x * .6) / float(STORMS), -1., 1.)), lon = float(i) * 2.39996 + h.y * .5;
  return vec4(cos(lon) * cos(lat), sin(lat), sin(lon) * cos(lat), mix(.03, .1, k.x * k.x));
}
/** How fast the wind blows round the axis at one height: jets that turn against each other. */
float jet(float y) { return sin(y * 15. + 1.2 * sin(y * 5.)) * (1. - .35 * abs(y)); }
vec3 curl(vec3 p, float scale, float seed) {
  vec3 g = noised(p * scale + seed).xyz;
  return cross(p, g);
}
vec3 wind(vec3 p) {
  vec3 v = cross(vec3(0., 1., 0.), p) * jet(p.y) * .55;
  // Eddies live where jets shear past each other.
  float shear = .35 + .65 * pow(abs(cos(p.y * 15. + 1.2 * sin(p.y * 5.))), 2.);
  v += curl(p * vec3(1., 1.7, 1.), 3.2, 11.) * .16;
  v += curl(p * vec3(1., 1.5, 1.), 8., 47.) * .15 * shear;
  v += curl(p, 19., 83.) * .085 * shear;
  v += curl(p, 43., 131.) * .035;
  for (int i = 0; i < STORMS; i++) {
    vec4 s = storm(i);
    float d = distance(p, s.xyz) / s.w;
    if (d < 2.2) {
      float hold = smoothstep(2.2, .9, d);
      float side = s.y > 0. ? -1. : 1.;
      v = mix(v, cross(s.xyz, p) * side / s.w * 1.7 * d * exp(-d * d * .8) , hold * .88);
    }
  }
  return v;
}
vec3 upstream(vec3 p, out float turned) {
  turned = 0.;
  const int STEPS = 150;
  for (int i = 0; i < STEPS; i++) {
    vec3 v = wind(p);
    vec3 mid = normalize(p - v * .006);
    v = wind(mid);
    p = normalize(p - v * .012);
    turned += length(v) * .012;
  }
  return p;
}
/** Deep blue abyss, steel, ice, and a rare breath of warm ammonia. */
vec3 cloudColour(vec3 q, float turned, out float tall) {
  float y = q.y + .035 * fbm(q * 4., 5, .55);
  float belts = .5 + .5 * sin(y * 13. + 2.1 * sin(y * 4.3) + .6);
  float fine = fbm(vec3(q.x * 5., q.y * 34., q.z * 5.), 6, .58);
  float mote = fbm(q * 26., 5, .6);
  float t = clamp(belts * .78 + fine * .42 + mote * .16 + .06, 0., 1.);
  vec3 c = mix(vec3(.004, .012, .045), vec3(.012, .062, .20), smoothstep(0., .3, t));
  c = mix(c, vec3(.045, .24, .50), smoothstep(.24, .5, t));
  c = mix(c, vec3(.30, .58, .78), smoothstep(.46, .72, t));
  c = mix(c, vec3(.86, .93, .97), smoothstep(.7, .97, t));
  float warm = smoothstep(.12, .5, fbm(vec3(q.x * 2., q.y * 9., q.z * 2.) + 40., 4, .5)) * smoothstep(.3, .6, t);
  c = mix(c, vec3(.86, .56, .33) * (.4 + t * .85), warm * .8);
  tall = t;
  return c;
}
/** The whole face at one place: its colour, how tall its cloud stands, and whether a great storm holds it. */
vec3 face(vec3 p, out float tall, out float heart) {
  float turned;
  vec3 q = upstream(p, turned);
  vec3 c = cloudColour(q, turned, tall);
  // The great storms: arms winding into a small dark heart, drawn from the storm's own spiral.
  heart = 0.;
  for (int i = 0; i < STORMS; i++) {
    vec4 s = storm(i);
    float d = distance(p, s.xyz) / s.w;
    if (d > 1.6) continue;
    vec3 e = normalize(cross(vec3(0., 1., 0.), s.xyz)), n = cross(s.xyz, e);
    float side = s.y > 0. ? 1. : -1.;
    float around = atan(dot(p, n), dot(p, e)) * side + 3.1 * log(d + .05) + .5 * noise(p * 9. / s.w * .3);
    vec3 lane = vec3(cos(around), sin(around), log(d + .06) * 1.1 + float(i) * 5.);
    float arms = .5 + .5 * sin(around * 2. + 1.4 * fbm(lane * 1.7, 5, .55));
    float wisps = .5 + .9 * fbm(vec3(lane.xy * 2.2, lane.z * 5.), 6, .6);
    float t = clamp(arms * .55 + wisps * .55, 0., 1.);
    vec3 own = mix(vec3(.008, .05, .16), vec3(.07, .30, .56), smoothstep(.1, .42, t));
    own = mix(own, vec3(.42, .70, .87), smoothstep(.38, .68, t));
    own = mix(own, vec3(.95, .98, 1.), smoothstep(.62, .95, t));
    if (i == 0) {
      // The Eye of the storm: chemistry dredged up from far below, copper against the blue.
      vec3 deep = mix(vec3(.10, .010, .006), vec3(.42, .070, .018), smoothstep(.1, .42, t));
      deep = mix(deep, vec3(.88, .34, .10), smoothstep(.38, .68, t));
      deep = mix(deep, vec3(1., .80, .56), smoothstep(.64, .95, t));
      own = mix(deep, own, smoothstep(.62, 1.15, d + .16 * (wisps - .5)));
    }
    float hold = smoothstep(1.35, .55, d) * (i < 3 ? .92 : .7);
    float eye = smoothstep(.15, .03, d);
    own = mix(own, vec3(.002, .008, .03), eye);
    c = mix(c, own, hold);
    tall = mix(tall, t * (1. - eye), hold);
    heart = max(heart, smoothstep(1.2, .5, d) * (i < 3 ? 1. : .6));
  }
  // The poles sink into a deep violet cold.
  float pole = smoothstep(.62, .98, abs(p.y));
  c = mix(c, c * c * vec3(.55, .62, 1.) + c * vec3(.10, .12, .30), pole);
  return c;
}
float heightAt(vec3 p) { float tall, heart; face(p, tall, heart); return tall; }
void main() {
  vec3 p = onSphere();
  vec3 east = normalize(cross(vec3(0., 1., 0.), p) + 1e-5), north = cross(p, east);
  if (uPass == 2) {
    // Where the wind goes, for the slow churn: a few times too strong for the picture, so it is scaled here.
    vec3 v = wind(p) * .5;
    result = vec4(clamp(vec2(dot(v, east), dot(v, north)) * .5 + .5, 0., 1.), 0., 1.);
    return;
  }
  float tall, heart;
  vec3 c = face(p, tall, heart);
  if (uPass == 0) { result = vec4(toSrgb(c), 1.); return; }
  const float e = .004;
  float hx = heightAt(normalize(p + east * e)) - heightAt(normalize(p - east * e));
  float hy = heightAt(normalize(p + north * e)) - heightAt(normalize(p - north * e));
  float cells = smoothstep(.15, .6, fbm(p * 5. + 90., 3, .5) + .25) * smoothstep(.25, .7, tall);
  result = vec4(.5 - clamp(hx * .9, -.5, .5), .5 - clamp(hy * .9, -.5, .5), clamp(cells + heart * .5, 0., 1.), 1.);
}
