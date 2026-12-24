uniform vec2 uSize;
uniform int uPass;
out vec4 result;
const float PI = 3.14159265359;
const float TAU = 6.28318530718;

uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash3(vec3 cell) { return vec3(pcg(uvec3(ivec3(cell) + 32768))) / 4294967295.0; }
float hash1(vec3 cell) { return hash3(cell).x; }

/** Gradient noise with its slope: xyz the gradient, w the value (about -1..1). */
vec4 noised(vec3 x) {
  vec3 p = floor(x), w = fract(x);
  vec3 u = w * w * w * (w * (w * 6. - 15.) + 10.);
  vec3 du = 30. * w * w * (w * (w - 2.) + 1.);
  vec3 g[8]; float v[8];
  for (int i = 0; i < 8; i++) {
    vec3 o = vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
    g[i] = normalize(hash3(p + o) * 2. - 1. + 1e-4);
    v[i] = dot(g[i], w - o);
  }
  vec4 z0 = mix(vec4(g[0], v[0]), vec4(g[1], v[1]), u.x), z1 = mix(vec4(g[2], v[2]), vec4(g[3], v[3]), u.x);
  vec4 z2 = mix(vec4(g[4], v[4]), vec4(g[5], v[5]), u.x), z3 = mix(vec4(g[6], v[6]), vec4(g[7], v[7]), u.x);
  vec4 y0 = mix(z0, z1, u.y), y1 = mix(z2, z3, u.y);
  vec4 r = mix(y0, y1, u.z);
  r.x += du.x * mix(mix(v[1] - v[0], v[3] - v[2], u.y), mix(v[5] - v[4], v[7] - v[6], u.y), u.z);
  r.y += du.y * mix(mix(v[2], v[3], u.x) - mix(v[0], v[1], u.x), mix(v[6], v[7], u.x) - mix(v[4], v[5], u.x), u.z);
  r.z += du.z * (y1.w - y0.w);
  return r * 1.6;
}
float noise(vec3 x) { return noised(x).w; }
float fbm(vec3 p, int octaves, float gain) {
  float sum = 0., amp = .5;
  for (int i = 0; i < octaves; i++) { sum += amp * noise(p); p = p * 2.03 + 17.3; amp *= gain; }
  return sum;
}
float ridged(vec3 p, int octaves, float gain) {
  float sum = 0., amp = .5, prev = 1.;
  for (int i = 0; i < octaves; i++) { float n = 1. - abs(noise(p)); n *= n; sum += n * amp * prev; prev = n; p = p * 2.07 + 9.1; amp *= gain; }
  return sum;
}
/** The point on the unit sphere this pixel paints (three's SphereGeometry: u runs with -x cos, v up). */
vec3 onSphere() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float lon = uv.x * TAU, lat = (uv.y - .5) * PI;
  return vec3(-cos(lon) * cos(lat), sin(lat), sin(lon) * cos(lat));
}
mat3 turn(vec3 a, float t) {
  float c = cos(t), s = sin(t), k = 1. - c;
  return mat3(a.x*a.x*k+c, a.x*a.y*k+a.z*s, a.x*a.z*k-a.y*s, a.x*a.y*k-a.z*s, a.y*a.y*k+c, a.y*a.z*k+a.x*s, a.x*a.z*k+a.y*s, a.y*a.z*k-a.x*s, a.z*a.z*k+c);
}
vec3 toSrgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
