import { defineEffect } from '../pipeline/effect'
import { FIND_PALETTE_PARAMS, findPalette, PALETTE_GLSL, PALETTE_PARAMS, paletteUniforms, paletteUse } from './palette'

/**
 * Gives every pixel the palette color that looks most like it. With a palette
 * from the image, that is a poster in the image's own main colors.
 */
export const paletteSnap = defineEffect({
  id: 'palette-snap',
  name: 'Palette snap',
  version: 1,
  params: PALETTE_PARAMS,
  analyze: findPalette,
  analyzeParams: FIND_PALETTE_PARAMS,
  palette: paletteUse,
  steps: [
    {
      kind: 'gpu',
      pass: {
        // The same comparison as nearestIndex() in dither/bayerReference.ts, which is the tested copy.
        fragment: /* glsl */ `${PALETTE_GLSL}
void fragment() {
  vec4 c = texelFetch(PREV, ivec2(gl_FragCoord.xy), 0);
  COLOR = vec4(PALETTE[nearest_in_palette(srgb_to_oklab(c.rgb))], c.a);
}
`,
        uniforms: ({ analysis }) => paletteUniforms(analysis.colors),
      },
    },
  ],
})
