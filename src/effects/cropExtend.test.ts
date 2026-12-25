import { describe, expect, it } from 'vitest'
import { defaultParams } from '../pipeline/params'
import { cropExtend } from './cropExtend'

const [fillStep, step] = cropExtend.steps
const defaults = defaultParams(cropExtend.params)

/** The output size and position for some settings, on a 1000 × 500 image. */
function sizeFor(params: Partial<typeof defaults>) {
  if (step.kind !== 'gpu' || !step.pass.size) throw new Error('expected a size step')
  const input = { width: 1000, height: 500 }
  return step.pass.size({ params: { ...defaults, ...params }, analysis: undefined, input, blockInput: input })
}

describe('crop / extend settings', () => {
  it('takes percentages of the shorter side', () => {
    expect(sizeFor({ left: 0.1, bottom: -0.2 })).toMatchObject({ width: 1050, height: 400, start: { x: -50, y: 0 } })
  })

  it('takes exact pixels', () => {
    expect(sizeFor({ unit: 'pixels', leftPx: 7, topPx: -3 })).toMatchObject({
      width: 1007,
      height: 497,
      start: { x: -7, y: 3 },
    })
  })

  it('uses one value for all sides when they are synced', () => {
    expect(sizeFor({ sync: true, all: 0.1 })).toMatchObject({ width: 1100, height: 600, start: { x: -50, y: -50 } })
    expect(sizeFor({ sync: true, unit: 'pixels', allPx: -2 })).toMatchObject({ width: 996, height: 496 })
  })

  it('fills transparent parts only when that is on and visible', () => {
    if (fillStep.kind !== 'gpu') throw new Error('expected a gpu step')
    const { uniforms } = fillStep.pass
    const size = { width: 10, height: 10 }
    const isFilling = (params: Partial<typeof defaults>) =>
      uniforms({ params: { ...defaults, ...params }, analysis: undefined, input: size, blockInput: size, ...size }).u_fillTransparent
    expect(isFilling({ fill: 'color', fillTransparent: true })).toBe(true)
    expect(isFilling({ fill: 'color' })).toBe(false)
    expect(isFilling({ fill: 'transparent', fillTransparent: true })).toBe(false)
  })

  it('ignores the settings that are hidden', () => {
    const hidden = { left: 0.5, all: 0.5, leftPx: 90, allPx: 90 }
    expect(sizeFor({ ...hidden, left: 0 })).toMatchObject({ width: 1000, height: 500 })
    expect(sizeFor({ ...hidden, sync: true, all: 0 })).toMatchObject({ width: 1000, height: 500 })
    expect(sizeFor({ ...hidden, unit: 'pixels', leftPx: 0 })).toMatchObject({ width: 1000, height: 500 })
    expect(sizeFor({ ...hidden, unit: 'pixels', sync: true, allPx: 0 })).toMatchObject({ width: 1000, height: 500 })
  })
})
