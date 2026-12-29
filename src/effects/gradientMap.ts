import { hexToRgb } from '../color/rgb'
import { defineEffect } from '../pipeline/effect'
import { GRADIENT_GLSL, gradientUniforms } from './gradientGlsl'

/**
 * Gives every brightness its own color: dark pixels take theirs from the start
 * of the gradient, bright ones from the end. With two colors it is a duotone.
 *
 * How light a pixel looks is its lightness in OKLab, 0 for black and 1 for
 * white, which is directly the place on the gradient.
 */
export const gradientMap = defineEffect({
  id: 'gradient-map',
  name: 'Gradient map',
  version: 1,
  params: {
    gradient: {
      type: 'gradient',
      label: 'Colors, dark to bright',
      default: [
        { at: 0, color: hexToRgb('#14213D') },
        { at: 0.5, color: hexToRgb('#E76F51') },
        { at: 1, color: hexToRgb('#FFF3D6') },
      ],
    },
    strength: { type: 'float', label: 'Strength', unit: '%', min: 0, max: 1, step: 0.01, default: 1 },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: /* glsl */ `${GRADIENT_GLSL}
uniform float u_strength;

void fragment() {
  vec4 c = texelFetch(PREV, ivec2(gl_FragCoord.xy), 0);
  COLOR = vec4(mix(c.rgb, gradient_color(srgb_to_oklab(c.rgb).x), u_strength), c.a);
}
`,
        uniforms: ({ params }) => ({ ...gradientUniforms(params.gradient), u_strength: params.strength }),
      },
    },
  ],
})
