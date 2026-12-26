import { borderColor } from '../chroma/borderColor'
import { defineEffect } from '../pipeline/effect'

/**
 * Makes one color transparent, such as a green screen or a plain wall. It looks
 * only at colors, so parts of the subject with the same color disappear too.
 */
export const chromaKey = defineEffect({
  id: 'chroma-key',
  name: 'Chroma key',
  version: 1,
  params: {
    // auto: the most common color along the image's border.
    key: { type: 'select', label: 'Color to remove', options: ['auto', 'color'], default: 'auto' },
    keyColor: { type: 'color', label: 'Color', default: [0, 177 / 255, 64 / 255], showIf: { key: 'color' } },
    // The first two are distances in OKLab, where black to white is 1. Wider soft
    // edges look a bit better around hair, but on a white wall they make skin see-through.
    tolerance: { type: 'float', label: 'Tolerance', min: 0, max: 0.5, step: 0.005, default: 0.05 },
    softness: { type: 'float', label: 'Soft edges', min: 0, max: 0.5, step: 0.005, default: 0.05 },
    shades: { type: 'float', label: 'Include shadows', unit: '%', min: 0, max: 1, step: 0.01, default: 0.15 },
  },
  analyze: (input, params) => (params.key === 'auto' ? borderColor(input) : null),
  analyzeParams: ['key'],
  // Shows which color "auto" found.
  palette: ({ analysis }) => (analysis ? { colors: [analysis], isReused: false, isLocked: false } : undefined),
  steps: [
    {
      kind: 'gpu',
      pass: {
        // The same steps as chroma/chromaKeyReference.ts, which explains them and is the tested copy.
        fragment: /* glsl */ `
uniform bool u_hasKey;  // false: the background is transparent already
uniform vec3 u_key;
uniform float u_tolerance;
uniform float u_softness;
uniform float u_shades;

void fragment() {
  vec4 c = texelFetch(PREV, ivec2(gl_FragCoord.xy), 0);
  if (!u_hasKey) {
    COLOR = c;
    return;
  }
  // The distance to the key color and its shades, which lie on a line through black.
  vec3 lab = srgb_to_oklab(c.rgb);
  vec3 key = srgb_to_oklab(u_key);
  float shade = clamp(dot(lab, key) / max(dot(key, key), 1e-6), 1.0 - u_shades, 1.0 + u_shades);
  float kept = clamp((distance(lab, key * shade) - u_tolerance) / max(u_softness, 1e-4), 0.0, 1.0);

  if (kept == 0.0) {
    COLOR = vec4(0.0);
    return;
  }

  // An edge pixel is a mix of subject and background: take the background out.
  vec3 subject = (c.rgb - (1.0 - kept) * u_key) / kept;
  COLOR = vec4(clamp(subject, 0.0, 1.0), c.a * kept);
}
`,
        uniforms({ params, analysis }) {
          const key = params.key === 'auto' ? analysis : params.keyColor
          return {
            u_hasKey: key !== null,
            u_key: key ?? [0, 0, 0],
            u_tolerance: params.tolerance,
            u_softness: params.softness,
            u_shades: params.shades,
          }
        },
      },
    },
  ],
})
