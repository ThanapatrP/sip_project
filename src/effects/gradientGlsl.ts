// What effects with a gradient setting share: the GLSL to look up its colors.

import { type Gradient, MAX_STOPS } from '../color/gradient'
import { srgbToOklab } from '../color/oklab'
import type { Uniforms } from '../pipeline/effect'

/** Goes in front of a shader that uses a gradient. */
export const GRADIENT_GLSL = /* glsl */ `
#define MAX_STOPS ${MAX_STOPS}

// Arrays have a fixed size in GLSL, so loops stop at u_stopCount.
uniform vec3 u_stopColors[MAX_STOPS];  // in OKLab
uniform float u_stopPlaces[MAX_STOPS];
uniform int u_stopCount;

vec3 oklab_to_srgb(vec3 lab) {
  vec3 lms = vec3(
    lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z,
    lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z,
    lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z);
  lms = lms * lms * lms;
  vec3 c = clamp(vec3(
    dot(vec3(4.0767416621, -3.3077115913, 0.2309699292), lms),
    dot(vec3(-1.2684380046, 2.6097574011, -0.3413193965), lms),
    dot(vec3(-0.0041960863, -0.7034186147, 1.7076147010), lms)), 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// The gradient's color at t, in sRGB. The same steps as colorAt() in
// color/gradient.ts, which explains them and is the tested copy.
vec3 gradient_color(float t) {
  vec3 lab = u_stopColors[0];
  for (int i = 1; i < MAX_STOPS; i++) {
    if (i >= u_stopCount || t <= u_stopPlaces[i - 1]) break;
    float width = u_stopPlaces[i] - u_stopPlaces[i - 1];
    float share = width > 0.0 ? min((t - u_stopPlaces[i - 1]) / width, 1.0) : 1.0;
    lab = mix(u_stopColors[i - 1], u_stopColors[i], share);
  }
  return oklab_to_srgb(lab);
}
`

export function gradientUniforms(gradient: Gradient): Uniforms {
  return {
    u_stopColors: gradient.flatMap(({ color }) => srgbToOklab(color)),
    u_stopPlaces: gradient.map(({ at }) => at),
    u_stopCount: gradient.length,
  }
}
