/** Gas round a black hole, unrolled: around across, out from the hole upward. R broad lanes, G hair-fine strands. */
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float r = 1. + uv.y * 2.;
  // Everything trails: outer gas lags the inner.
  float a = uv.x * TAU + 2.6 * log(r);
  vec3 p = vec3(cos(a) * 1.5, sin(a) * 1.5, uv.y * 7.);
  vec3 warp = vec3(fbm(p * 1.3, 4, .5), fbm(p * 1.3 + 31., 4, .5), 0.) * .5;
  p.z += fbm(p * vec3(1.2, 1.2, .5) + 5., 5, .55) * 1.1;
  float lanes = .5 + .75 * fbm(vec3(p.xy * .9, p.z * 2.2) + warp, 7, .58);
  float dust = ridged(vec3(p.xy * 1.6, p.z * 3.) + warp * 1.4, 6, .55);
  float body = clamp(lanes * .8 + dust * .45 - .12, 0., 1.);
  float strands = pow(clamp(ridged(vec3(p.xy * 1.9 + warp.xy, p.z * 4.2 + warp.x * 2.), 6, .62) * 1.15, 0., 1.), 2.2);
  float knots = pow(clamp(.5 + fbm(vec3(p.xy * 5., p.z * 5.), 5, .55), 0., 1.), 3.);
  result = vec4(smoothstep(.12, .95, body), clamp(strands * 1.2 + knots * .5, 0., 1.), 0., 1.);
}
