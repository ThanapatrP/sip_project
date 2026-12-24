// GLSL color helpers. Same math as src/color/oklab.ts; keep the two in step.
// These become the `srgb_to_linear` / `srgb_to_oklab` built-ins of the
// shared shader header (task 2.1 and context.md → SIP shading language).

export const COLOR_GLSL = /* glsl */ `
vec3 srgb_to_linear(vec3 c) {
  // step(edge, x) is 1.0 where x >= edge: picks the curve part per channel.
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec3 srgb_to_oklab(vec3 c) {
  vec3 lin = srgb_to_linear(c);
  vec3 lms = vec3(
    dot(vec3(0.4122214708, 0.5363325363, 0.0514459929), lin),
    dot(vec3(0.2119034982, 0.6806995451, 0.1073969566), lin),
    dot(vec3(0.0883024619, 0.2817188376, 0.6299787005), lin));
  // GLSL has no cbrt(). pow() is undefined for negative bases; LMS is never
  // negative for colors inside 0–1, but max() keeps rounding errors safe.
  lms = pow(max(lms, 0.0), vec3(1.0 / 3.0));
  return vec3(
    dot(vec3(0.2104542553, 0.7936177850, -0.0040720468), lms),
    dot(vec3(1.9779984951, -2.4285922050, 0.4505937099), lms),
    dot(vec3(0.0259040371, 0.7827717662, -0.8086757660), lms));
}
`
