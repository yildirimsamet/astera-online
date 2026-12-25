/* The eye, unrolled: u runs round it, v from the edge of the pupil (0) through the iris (.6) and out over the white (1). */
vec3 around(float a, float r) { return vec3(cos(a) * r, sin(a) * r, 0.); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float a = uv.x * TAU;
  if (uv.y < .6) {
    float t = uv.y / .6;
    // Fibres: ridges much longer along the radius than across it, wandering a little as they go.
    float sway = .10 * noise(around(a, 3.) + vec3(0., 0., t * 2.2)) + .035 * noise(around(a, 11.) + vec3(4., 0., t * 5.));
    float at = a + sway * (.35 + t);
    float broad = ridged(around(at, 9.) + vec3(0., 0., t * .8), 4, .55);
    float fine = ridged(around(at, 34.) + vec3(7., 3., t * 1.5), 4, .6);
    float hair = ridged(around(at, 90.) + vec3(2., 9., t * 2.5), 3, .6);
    float fibre = clamp(broad * .55 + fine * .55 + hair * .25 - .28, 0., 1.);
    // Crypts: dark almond holes where the fibres part.
    float hole = smoothstep(.22, .50, noise(around(at, 12.) + vec3(1., 5., t * 3.4))) * smoothstep(.22, .42, t) * smoothstep(.95, .7, t);
    // The collarette: a ragged crown of gold where the inner ring meets the outer one.
    float crown = .30 + .055 * noise(around(a, 6.)) + .035 * noise(around(a, 21.));
    float inner = smoothstep(crown + .05, crown - .06, t);
    float ridge = exp(-pow((t - crown) / .045, 2.));

    vec3 deep = vec3(.030, .002, .085), violet = vec3(.24, .018, .62), magenta = vec3(.92, .045, .50), hot = vec3(1., .42, .78);
    vec3 gold = vec3(1., .46, .055), pale = vec3(1., .86, .42);
    vec3 outer = mix(deep, mix(magenta, violet, smoothstep(.35, .9, t)), smoothstep(.05, .75, fibre));
    outer = mix(outer, hot, smoothstep(.62, 1., fibre) * smoothstep(.85, .4, t) * .8);
    outer *= 1. - .85 * hole;
    vec3 heart = mix(vec3(.16, .015, .02), gold, smoothstep(.05, .6, fibre));
    heart = mix(heart, pale, smoothstep(.55, .95, fibre));
    vec3 c = mix(outer, heart, inner);
    c += pale * ridge * smoothstep(.25, .8, fibre) * .55;
    // The pupil's own dark frill, and the dark ring that holds the iris in.
    c *= smoothstep(-.02, .07, t + .02 * noise(around(a, 40.)));
    c *= mix(1., .05, smoothstep(.80, 1., t + .03 * noise(around(a, 14.))));
    result = vec4(toSrgb(c), 1.);
  } else {
    float t = (uv.y - .6) / .4;
    // The white of it is no white: bruised dark, with lit veins that branch as they come in from the lids.
    float sway = .22 * noise(around(a, 4.) + vec3(3., 0., t * 3.)) + .09 * noise(around(a, 12.) + vec3(0., 8., t * 7.));
    float at = a + sway;
    float veins = 0., thin = 0.;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float n = abs(noise(around(at + .04 * k * noise(around(a, 20.) + vec3(k, 0., t * 6.)), 11. + 13. * k) + vec3(k * 5., 0., t * (.7 + .8 * k))));
      float line = smoothstep(.085 - .012 * k, .0, n) * smoothstep(-.35, .25, noise(around(at, 4. + 5. * k) + vec3(9., k, t * 1.6)));
      if (i == 0) veins += line; else thin += line * .5;
    }
    float reach = smoothstep(.0, .55, t);
    vec3 c = mix(vec3(.010, .004, .022), vec3(.075, .012, .085), .5 + .5 * fbm(around(a, 5.) + vec3(0., 0., t * 3.), 5, .55));
    c += vec3(.62, .03, .30) * veins * reach + vec3(.34, .025, .30) * thin * smoothstep(.15, .9, t);
    c *= smoothstep(-.1, .25, t) * .9 + .1;
    result = vec4(toSrgb(c), 1.);
  }
}
