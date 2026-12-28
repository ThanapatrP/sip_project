import { defineEffect } from '../pipeline/effect'

/**
 * How much contrast stretches the distance to middle grey: 1 changes nothing,
 * 0 leaves only grey, and 255 pushes every 8-bit value to black or white.
 */
export function contrastGain(contrast: number): number {
  return contrast < 0 ? 1 + contrast : 1 / Math.max(1 - contrast, 1 / 255)
}

/**
 * Basic color correction: brightness, contrast, hue and saturation.
 *
 * Brightness and contrast work on red, green and blue directly. Hue and
 * saturation work in OKLab, where they don't change how light a color looks:
 * there, a color's distance from grey is its saturation, and the direction it
 * lies in is its hue. So one stretches that arrow, and the other turns it.
 */
export const colorControl = defineEffect({
  id: 'color-control',
  name: 'Color control',
  version: 1,
  params: {
    brightness: { type: 'float', label: 'Brightness', unit: '%', min: -1, max: 1, step: 0.01, default: 0 },
    contrast: { type: 'float', label: 'Contrast', unit: '%', min: -1, max: 1, step: 0.01, default: 0 },
    hue: { type: 'int', label: 'Hue', unit: '°', min: -180, max: 180, default: 0 },
    saturation: { type: 'float', label: 'Saturation', unit: '%', min: -1, max: 1, step: 0.01, default: 0 },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        // The same math as controlColor() in color/colorControlReference.ts, the tested copy.
        fragment: /* glsl */ `
uniform float u_brightness;
uniform float u_contrast;    // see contrastGain()
uniform float u_hue;         // in radians
uniform float u_saturation;  // 0 = grey, 1 = unchanged, 2 = twice as far from grey

// Not cut off at 0 and 1, so that shows() can see whether it would have to be.
vec3 oklab_to_linear(vec3 lab) {
  vec3 lms = vec3(
    lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z,
    lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z,
    lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z);
  lms = lms * lms * lms;
  return vec3(
    dot(vec3(4.0767416621, -3.3077115913, 0.2309699292), lms),
    dot(vec3(-1.2684380046, 2.6097574011, -0.3413193965), lms),
    dot(vec3(-0.0041960863, -0.7034186147, 1.7076147010), lms));
}

vec3 linear_to_srgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Whether a screen can show this color. The margin is for rounding.
bool shows(vec3 lin) {
  return all(greaterThan(lin, vec3(-0.0005))) && all(lessThan(lin, vec3(1.0005)));
}

void fragment() {
  vec4 c = texelFetch(PREV, ivec2(gl_FragCoord.xy), 0);
  vec3 rgb = clamp((c.rgb + u_brightness - 0.5) * u_contrast + 0.5, 0.0, 1.0);

  // Skipped if there is nothing to do, so that colors stay exactly the same.
  if (u_hue != 0.0 || u_saturation != 1.0) {
    vec3 lab = srgb_to_oklab(rgb);
    float s = sin(u_hue);
    float k = cos(u_hue);
    vec2 ab = vec2(lab.y * k - lab.z * s, lab.y * s + lab.z * k) * u_saturation;

    // Not every color can be shown: there is no yellow as dark as pure blue.
    // Cutting off its channels would change how light it looks. So look for the
    // most vivid version that fits, by halving the range it must be in.
    vec3 lin = oklab_to_linear(vec3(lab.x, ab));
    if (!shows(lin)) {
      float fits = 0.0;  // grey always does
      float tooMuch = 1.0;
      for (int i = 0; i < 14; i++) {
        float middle = (fits + tooMuch) / 2.0;
        if (shows(oklab_to_linear(vec3(lab.x, ab * middle)))) fits = middle;
        else tooMuch = middle;
      }
      lin = oklab_to_linear(vec3(lab.x, ab * fits));
    }
    rgb = linear_to_srgb(lin);
  }
  COLOR = vec4(rgb, c.a);
}
`,
        uniforms: ({ params }) => ({
          u_brightness: params.brightness,
          u_contrast: contrastGain(params.contrast),
          u_hue: (params.hue * Math.PI) / 180,
          u_saturation: 1 + params.saturation,
        }),
      },
    },
  ],
})
