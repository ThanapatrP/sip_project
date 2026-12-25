import { describe, expect, it } from 'vitest'
import { defaultParams } from '../pipeline/params'
import { cropExtend } from './cropExtend'

const [step] = cropExtend.steps
const defaults = defaultParams(cropExtend.params)

/** The output size and position for some settings, on a 1000 × 500 image. */
function sizeFor(params: Partial<typeof defaults>) {
  if (step.kind !== 'gpu' || !step.pass.size) throw new Error('expected a size step')
  const input = { width: 1000, height: 500 }
  return step.pass.size({ params: { ...defaults, ...params }, analysis: undefined, input })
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

  it('ignores the settings that are hidden', () => {
    const hidden = { left: 0.5, all: 0.5, leftPx: 90, allPx: 90 }
    expect(sizeFor({ ...hidden, left: 0 })).toMatchObject({ width: 1000, height: 500 })
    expect(sizeFor({ ...hidden, sync: true, all: 0 })).toMatchObject({ width: 1000, height: 500 })
    expect(sizeFor({ ...hidden, unit: 'pixels', leftPx: 0 })).toMatchObject({ width: 1000, height: 500 })
    expect(sizeFor({ ...hidden, unit: 'pixels', sync: true, allPx: 0 })).toMatchObject({ width: 1000, height: 500 })
  })
})
