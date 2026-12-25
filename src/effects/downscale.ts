import { defineEffect } from '../pipeline/effect'
import { downscaledSize } from '../resize/downscale'

/**
 * Makes the image smaller. Blocks after it work on fewer, bigger pixels, which
 * is what gives a dither the look of pixel art.
 *
 * Sizes in presets are normally relative to the image, but this one is a number
 * of pixels on purpose: a preset then gives equally big pixels for a small and
 * a large image (context.md → Size blocks).
 */
export const downscale = defineEffect({
  id: 'downscale',
  name: 'Downscale',
  version: 1,
  params: {
    shorterSide: { type: 'int', label: 'Shorter side (px)', min: 16, max: 1024, default: 180 },
    // smooth = the average of all pixels that become one; sharp = just the
    // middle one, which keeps hard edges and exact colors but skips detail.
    mode: { type: 'select', label: 'Mode', options: ['smooth', 'sharp'], default: 'smooth' },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        // The smooth part is the same as averageDown() in
        // resize/downscaleReference.ts, which is the tested copy.
        fragment: /* glsl */ `
uniform bool u_smooth;

void fragment() {
  ivec2 inputSize = textureSize(PREV, 0);
  // How many input pixels one output pixel covers, in each direction.
  vec2 scale = vec2(inputSize) * PIXEL_SIZE;

  if (!u_smooth) {
    COLOR = texelFetch(PREV, ivec2(gl_FragCoord.xy * scale), 0);
    return;
  }

  // The rectangle of input pixels under this output pixel. Its edges can fall
  // inside a pixel; that pixel then counts only for the part that is covered.
  // This reads every input pixel about once in total, so the cost hardly
  // depends on the output size.
  vec2 start = (gl_FragCoord.xy - 0.5) * scale;
  vec2 end = start + scale;
  ivec2 first = ivec2(floor(start));
  ivec2 last = min(ivec2(ceil(end)), inputSize);
  vec4 sum = vec4(0.0);
  for (int y = first.y; y < last.y; y++) {
    for (int x = first.x; x < last.x; x++) {
      vec2 p = vec2(x, y);
      vec2 covered = min(p + 1.0, end) - max(p, start);
      vec4 c = texelFetch(PREV, ivec2(x, y), 0);
      sum += vec4(c.rgb * c.a, c.a) * covered.x * covered.y;  // premultiplied
    }
  }
  COLOR = vec4(sum.a > 0.0 ? sum.rgb / sum.a : vec3(0.0), sum.a / (scale.x * scale.y));
}
`,
        size: ({ params, width, height }) => downscaledSize({ width, height }, params.shorterSide),
        uniforms: ({ params }) => ({ u_smooth: params.mode === 'smooth' }),
      },
    },
  ],
})
