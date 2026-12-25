import { defineEffect } from '../pipeline/effect'
import { cropArea } from '../resize/crop'

const SIDE = { type: 'float', min: -1, max: 1, step: 0.01, default: 0 } as const

/** Cuts off the edges of the image, or adds space around it. The picture itself is never resized. */
export const cropExtend = defineEffect({
  id: 'crop-extend',
  name: 'Crop / extend',
  version: 1,
  params: {
    left: { ...SIDE, label: 'Left (− crops, + extends)' },
    right: { ...SIDE, label: 'Right' },
    top: { ...SIDE, label: 'Top' },
    bottom: { ...SIDE, label: 'Bottom' },
    fill: { type: 'select', label: 'New space', options: ['transparent', 'color'], default: 'transparent' },
    color: { type: 'color', label: 'Color', default: [1, 1, 1] },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: /* glsl */ `
uniform ivec2 u_start;  // where the output's top-left pixel lies on the input
uniform vec4 u_fill;

void fragment() {
  ivec2 p = ivec2(gl_FragCoord.xy) + u_start;
  bool isInside = all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, textureSize(PREV, 0)));
  COLOR = isInside ? texelFetch(PREV, p, 0) : u_fill;
}
`,
        size({ params, input }) {
          const { x, y, width, height } = cropArea(input, params)
          return { width, height, start: { x, y } }
        },
        uniforms({ params, input }) {
          const { x, y } = cropArea(input, params)
          return { u_start: [x, y], u_fill: params.fill === 'color' ? [...params.color, 1] : [0, 0, 0, 0] }
        },
      },
    },
  ],
})
