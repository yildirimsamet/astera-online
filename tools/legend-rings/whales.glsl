// One sixth of the whales' sea, unrolled: x runs along the stream and meets itself, y across it.
// R, G: how the water slopes along and across. B: the lace of foam and light that rides on it.
const float LONG = 1.68, WIDE = .66;
vec3 place(vec2 uv) { float a = uv.x * TAU, r = LONG / TAU; return vec3(cos(a) * r, uv.y * WIDE, sin(a) * r); }
float sea(vec3 p) {
  vec3 warp = vec3(noise(p * 5.), noise(p * 5. + 9.), noise(p * 5. + 21.)) * .16;
  float swell = 1. - abs(noise(p * vec3(6., 4., 6.) + warp * 4.));
  float chop = 1. - abs(noise(p * vec3(15., 10., 15.) + warp * 9. + 4.));
  float fine = 1. - abs(noise(p * 34. + warp * 14. + 8.));
  return pow(swell, 2.2) * .52 + pow(chop, 2.) * .28 + pow(fine, 2.) * .11 + fbm(p * 70., 3, .5) * .05;
}
float lace(vec3 p) {
  vec3 q = p + vec3(noise(p * 8. + 2.), noise(p * 8. + 5.), noise(p * 8. + 12.)) * .045;
  float web = 1.;
  for (int i = 0; i < 3; i++) { float size = 11. * exp2(float(i)); web = min(web, abs(noise(q * size + float(i) * 7.)) * (1.9 + float(i) * .9)); }
  return smoothstep(.34, .0, web) * (.55 + .45 * smoothstep(-.3, .3, noise(p * 6. + 40.)));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float e = .0035;
  vec3 p = place(uv);
  vec2 slope = vec2(sea(place(uv + vec2(e / LONG, 0.))) - sea(place(uv - vec2(e / LONG, 0.))), sea(p + vec3(0., e, 0.)) - sea(p - vec3(0., e, 0.))) / (2. * e) * .070;
  result = vec4(clamp(slope * .5 + .5, 0., 1.), lace(p), 1.);
}
