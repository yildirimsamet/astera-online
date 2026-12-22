/**
 * THE BORDER round a ship or a building (owner 2026-12-08: "dış çeperine, border gibi, silüet gibi", in the hull's own colour a tone off; an inverted hull in the shader, no copy
 * of the geometry): the hull's back faces pushed out across the screen along its corner normals (`smoothNormals`) by
 * the same few pixels at every zoom, and back from the viewer by `back` (world units; a ship: most of its size), so the hull itself covers it
 * everywhere inside its silhouette and only the outer edge is drawn. Back along its own line of sight: pushed straight
 * back, a ship off the middle of the screen saw its border slide towards the middle (owner 2026-12-09 M11, "kayıyor"). `px`: how wide, `uPx` unless told.
 */
export const outlineVertex = (back: string, px = 'uPx'): string => /* glsl */`
  attribute vec3 aSmooth;
  uniform vec2 uScreen;
  uniform float uPx;
  uniform float uNearer;
  varying vec3 vInk;
  void main() {
    vec4 local = instanceMatrix * vec4(position, 1.0);
    vec3 n = mat3(instanceMatrix) * aSmooth;
    float size = length(instanceMatrix[0].xyz);
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(0.0);
    #endif
    vec4 seen = modelViewMatrix * local;
    seen.xyz += normalize(seen.xyz) * ${back};
    seen.z += uNearer;
    vec4 clip = projectionMatrix * seen;
    vec2 way = (projectionMatrix * vec4(normalize(normalMatrix * n), 0.0)).xy;
    float len = length(way);
    if (len > 1e-5) clip.xy += way / len * ${px} * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;
export const OUTLINE_FRAGMENT = /* glsl */`
  varying vec3 vInk;
  void main() { gl_FragColor = vec4(vInk, 1.0); }`;
