import { describe, expect, expectTypeOf, it } from 'vitest'
import type { RGB } from '../color/rgb'
import { type AnyEffect, defineEffect } from './effect'
import { defaultParams, type ParamValues } from './params'

// The expectTypeOf and @ts-expect-error lines are checked by the type-checker
// (`npm run build`), not when the tests run.

const FRAGMENT = 'void fragment() { COLOR = texture(PREV, UV); }'

const everyParam = defineEffect({
  id: 'every-param',
  name: 'Every param',
  version: 1,
  params: {
    strength: { type: 'float', label: 'Strength', min: 0, max: 0.5, step: 0.01, default: 0.15 },
    colors: { type: 'int', label: 'Colors', min: 2, max: 32, default: 8 },
    invert: { type: 'bool', label: 'Invert', default: false },
    tint: { type: 'color', label: 'Tint', default: [1, 0.5, 0.2] },
    matrix: { type: 'select', label: 'Matrix size', options: [2, 4, 8], default: 4 },
    shape: { type: 'select', label: 'Dot shape', options: ['circle', 'square'], default: 'circle' },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: FRAGMENT,
        uniforms({ params, analysis, width, height }) {
          expectTypeOf(params.strength).toEqualTypeOf<number>()
          expectTypeOf(params.matrix).toEqualTypeOf<2 | 4 | 8>()
          expectTypeOf(analysis).toEqualTypeOf<undefined>()
          // @ts-expect-error: no such param
          void params.strenght
          return { u_strength: params.strength, u_tint: params.tint, u_cellPx: Math.min(width, height) * 0.01 }
        },
      },
    },
  ],
})

// Like Palette snap will be (task 3.7): the colors come from the image.
const analyzing = defineEffect({
  id: 'analyzing',
  name: 'Analyzing',
  version: 1,
  params: { colors: { type: 'int', label: 'Colors', min: 2, max: 32, default: 2 } },
  async analyze(input, params) {
    expectTypeOf(params.colors).toEqualTypeOf<number>()
    const palette: RGB[] = Array.from({ length: params.colors }, () => [input.data[0] / 255, 0, 0])
    return { palette }
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: FRAGMENT,
        uniforms({ analysis }) {
          // The awaited result, not the promise.
          expectTypeOf(analysis).toEqualTypeOf<{ palette: RGB[] }>()
          return { u_palette: analysis.palette.flat(), u_paletteSize: analysis.palette.length }
        },
      },
    },
  ],
})

describe('params', () => {
  it('gives a new block the default of every param', () => {
    expect(defaultParams(everyParam.params)).toEqual({
      strength: 0.15,
      colors: 8,
      invert: false,
      tint: [1, 0.5, 0.2],
      matrix: 4,
      shape: 'circle',
    })
  })

  it('works out the value types from the schema', () => {
    expectTypeOf<ParamValues<typeof everyParam.params>>().toEqualTypeOf<{
      readonly strength: number
      readonly colors: number
      readonly invert: boolean
      readonly tint: RGB
      readonly matrix: 2 | 4 | 8
      readonly shape: 'circle' | 'square'
    }>()
  })

  it('rejects a default of the wrong type', () => {
    defineEffect({
      id: 'wrong',
      name: 'Wrong',
      version: 1,
      // @ts-expect-error: a float's default must be a number
      params: { size: { type: 'float', label: 'Size', min: 0, max: 1, default: 'big' } },
      steps: [],
    })
  })
})

describe('effects', () => {
  it('can all go in one list, whatever their params and analysis are', async () => {
    const effects: AnyEffect[] = [everyParam, analyzing]

    // What the engine will do for each block, minus the GPU.
    const uniforms = []
    for (const effect of effects) {
      const params = defaultParams(effect.params)
      const sample = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255]) }
      const analysis = await effect.analyze?.(sample, params, {})
      const step = effect.steps[0]
      if (step.kind === 'gpu') uniforms.push(step.pass.uniforms({ params, analysis, input: sample, blockInput: sample, width: 200, height: 100 }))
    }

    expect(uniforms).toEqual([
      { u_strength: 0.15, u_tint: [1, 0.5, 0.2], u_cellPx: 1 },
      { u_palette: [1, 0, 0, 1, 0, 0], u_paletteSize: 2 },
    ])
  })
})
