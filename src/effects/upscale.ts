import { defineEffect } from '../pipeline/effect'
import { upscaledSize } from '../resize/upscale'

/**
 * Makes the image bigger without blurring it: every pixel becomes a solid
 * square. Meant for the end of a pixel art chain, so the PNG is big enough to share.
 */
export const upscale = defineEffect({
  id: 'upscale',
  name: 'Upscale',
  version: 1,
  params: {
    factor: { type: 'float', label: 'Multiplier', min: 1, max: 16, step: 0.1, default: 4 },
    // At ×2.5, some pixels become 2 wide and others 3, which looks uneven.
    wholeOnly: { type: 'bool', label: 'Whole numbers only', default: true },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: /* glsl */ `
void fragment() {
  // Which input pixel lies under the middle of this output pixel.
  // gl_FragCoord already points at the middle: 0.5, 1.5, 2.5, …
  vec2 scale = vec2(textureSize(PREV, 0)) * PIXEL_SIZE;
  COLOR = texelFetch(PREV, ivec2(gl_FragCoord.xy * scale), 0);
}
`,
        size: ({ params, width, height }) => upscaledSize({ width, height }, params.factor, params.wholeOnly),
        uniforms: () => ({}),
      },
    },
  ],
})
