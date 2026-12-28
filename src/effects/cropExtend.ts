import { defineEffect } from '../pipeline/effect'
import type { Size } from '../pipeline/frame'
import type { ParamSchema, ParamValues } from '../pipeline/params'
import { cropArea, evenCropArea } from '../resize/crop'

// Percentages are of the image's shorter side, on all four sides: the same
// value everywhere gives an even border, and a preset looks alike on any image.
// Pixels are for exact sizes, like a 2 px border around pixel art.
const PERCENT = { type: 'float', unit: '%', min: -1, max: 1, step: 0.01, default: 0 } as const
const PIXELS = { type: 'int', unit: 'px', min: -2048, max: 2048, default: 0 } as const

// Percent and pixels are separate params, because the numbers don't mean the
// same: switching the unit must not turn 20% into 20 px.
const PARAMS = {
  unit: { type: 'select', label: 'Unit', options: ['percent', 'pixels'], default: 'percent' },
  sync: { type: 'bool', label: 'Same on all sides', default: false },
  all: { ...PERCENT, label: 'All (− crops, + extends)', showIf: { unit: 'percent', sync: true } },
  left: { ...PERCENT, label: 'Left (− crops, + extends)', showIf: { unit: 'percent', sync: false } },
  right: { ...PERCENT, label: 'Right', showIf: { unit: 'percent', sync: false } },
  top: { ...PERCENT, label: 'Top', showIf: { unit: 'percent', sync: false } },
  bottom: { ...PERCENT, label: 'Bottom', showIf: { unit: 'percent', sync: false } },
  allPx: { ...PIXELS, label: 'All (− crops, + extends)', showIf: { unit: 'pixels', sync: true } },
  leftPx: { ...PIXELS, label: 'Left (− crops, + extends)', showIf: { unit: 'pixels', sync: false } },
  rightPx: { ...PIXELS, label: 'Right', showIf: { unit: 'pixels', sync: false } },
  topPx: { ...PIXELS, label: 'Top', showIf: { unit: 'pixels', sync: false } },
  bottomPx: { ...PIXELS, label: 'Bottom', showIf: { unit: 'pixels', sync: false } },
  fill: { type: 'select', label: 'New space', options: ['transparent', 'color'], default: 'transparent' },
  color: { type: 'color', label: 'Color', default: [1, 1, 1], showIf: { fill: 'color' } },
  fillTransparent: { type: 'bool', label: 'Fill transparent parts too', default: false, showIf: { fill: 'color' } },
} as const satisfies ParamSchema

function areaFor(input: Size, params: ParamValues<typeof PARAMS>) {
  const inPercent = params.unit === 'percent'
  const toPixels = (fraction: number) => Math.round(fraction * Math.min(input.width, input.height))
  if (params.sync) return evenCropArea(input, inPercent ? toPixels(params.all) : params.allPx)
  return cropArea(
    input,
    inPercent
      ? {
          left: toPixels(params.left),
          right: toPixels(params.right),
          top: toPixels(params.top),
          bottom: toPixels(params.bottom),
        }
      : { left: params.leftPx, right: params.rightPx, top: params.topPx, bottom: params.bottomPx },
  )
}

/** Cuts off the edges of the image, or adds space around it. The picture itself is never resized. */
export const cropExtend = defineEffect({
  id: 'crop-extend',
  name: 'Crop / extend',
  version: 1,
  params: PARAMS,
  steps: [
    // Puts the color behind what is already transparent. A step of its own,
    // because the next one also runs on ORIGINAL (see ShaderPass.size), which
    // gets the new space but should keep its own transparency.
    {
      kind: 'gpu',
      pass: {
        fragment: /* glsl */ `
uniform bool u_fillTransparent;
uniform vec3 u_color;

void fragment() {
  vec4 c = texelFetch(PREV, ivec2(gl_FragCoord.xy), 0);
  // A half-transparent pixel shows half its own color and half the one behind it.
  COLOR = u_fillTransparent ? vec4(mix(u_color, c.rgb, c.a), 1.0) : c;
}
`,
        uniforms: ({ params }) => ({
          u_fillTransparent: params.fill === 'color' && params.fillTransparent,
          u_color: params.color,
        }),
      },
    },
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
          const { x, y, width, height, isLimited } = areaFor(input, params)
          return { width, height, start: { x, y }, isLimited }
        },
        uniforms({ params, input }) {
          const { x, y } = areaFor(input, params)
          return { u_start: [x, y], u_fill: params.fill === 'color' ? [...params.color, 1] : [0, 0, 0, 0] }
        },
      },
    },
  ],
})
