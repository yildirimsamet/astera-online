/** Gas round a black hole, unrolled: around across, out from the hole upward. R broad gas, G laminar lanes, B torn clouds. */
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float a = uv.x * TAU + 1.7 * log(1. + uv.y * 2.4);
  vec2 ring = vec2(cos(a), sin(a));
  vec3 p = vec3(ring * 1.35, uv.y * 5.);
  vec3 bend = vec3(fbm(p * 1.1, 5, .5), fbm(p * 1.1 + 31., 5, .5), fbm(p * 1.1 + 57., 5, .5));
  float broad = .5 + .85 * fbm(vec3(ring * 1.1, uv.y * 7.) + bend * .7, 6, .55);
  // Lanes run nearly true round the hole: long, silken, of many widths.
  float y = uv.y * 26. + bend.x * 2.6;
  float lanes = .5 + .55 * fbm(vec3(ring * .55, y * .5), 4, .6) + .42 * fbm(vec3(ring * .9, y * 1.7), 5, .62);
  // Clouds torn along the turn: billows with a sharp leading edge.
  vec3 c = vec3(ring * 2.6, uv.y * 7.5) + bend * 1.5;
  float cloud = .5 + .75 * fbm(c, 7, .56) + .22 * (ridged(c * 1.7, 5, .55) - .5);
  result = vec4(smoothstep(.08, .95, broad), smoothstep(.1, .98, lanes), smoothstep(.1, .92, cloud), 1.);
}
