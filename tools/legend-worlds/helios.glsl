/** A star's boiling skin. R the grain of rising cells, G the bright faculae and filaments, B the dark spots. */
float cells(vec3 p, out float edge) {
  vec3 id = floor(p), f = fract(p);
  float a = 9., b = 9.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(x, y, z);
    float d = length(o + hash3(id + o) - f);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  edge = b - a;
  return a;
}
void main() {
  vec3 p = onSphere();
  vec3 w = p + .05 * vec3(fbm(p * 6., 4, .5), fbm(p * 6. + 20., 4, .5), fbm(p * 6. + 40., 4, .5));
  float e1, e2;
  float big = cells(w * 17., e1), small = cells(w * 41., e2);
  float grain = smoothstep(.02, .4, e1) * .62 + smoothstep(.02, .42, e2) * .38;
  grain *= .82 + .3 * fbm(p * 60., 3, .5);
  float loops = ridged(w * 3.1 + vec3(0., 3., 0.), 6, .58);
  float threads = ridged(w * 9. + 60., 5, .55);
  float faculae = smoothstep(.42, .95, loops) * .8 + smoothstep(.55, 1., threads) * .4;
  float belt = exp(-pow((abs(p.y) - .33) / .2, 2.));
  float s = fbm(p * 2.7 + 200., 5, .55) + .25 * belt;
  float spots = smoothstep(.38, .55, s + .05 * noise(p * 40.));
  result = vec4(clamp(grain, 0., 1.), clamp(faculae, 0., 1.), clamp(spots, 0., 1.), 1.);
}
