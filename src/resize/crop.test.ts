import { describe, expect, it } from 'vitest'
import { cropArea } from './crop'

const none = { left: 0, right: 0, top: 0, bottom: 0 }
const photo = { width: 1000, height: 500 } // so 0.1 = 50 px, on every side

describe('cropArea', () => {
  it('changes nothing at 0', () => {
    expect(cropArea(photo, none)).toEqual({ x: 0, y: 0, width: 1000, height: 500 })
  })

  it('crops with negative values', () => {
    expect(cropArea(photo, { ...none, left: -0.1 })).toEqual({ x: 50, y: 0, width: 950, height: 500 })
    expect(cropArea(photo, { ...none, right: -0.1 })).toEqual({ x: 0, y: 0, width: 950, height: 500 })
    expect(cropArea(photo, { ...none, top: -0.1, bottom: -0.2 })).toEqual({ x: 0, y: 50, width: 1000, height: 350 })
  })

  it('extends with positive values, the same distance on every side', () => {
    expect(cropArea(photo, { left: 0.1, right: 0.1, top: 0.1, bottom: 0.1 })).toEqual({
      x: -50,
      y: -50,
      width: 1100,
      height: 600,
    })
  })

  it('can crop one side and extend the other', () => {
    expect(cropArea(photo, { ...none, left: -0.2, right: 0.4 })).toEqual({ x: 100, y: 0, width: 1100, height: 500 })
  })

  it('always leaves at least one pixel', () => {
    const all = cropArea({ width: 100, height: 100 }, { left: -1, right: -1, top: -1, bottom: -1 })
    expect(all).toEqual({ x: 99, y: 99, width: 1, height: 1 })
    expect(cropArea({ width: 1, height: 1 }, { left: -1, right: -1, top: -1, bottom: -1 })).toMatchObject({
      width: 1,
      height: 1,
    })
  })

  it('stops extending at 2048 px, and keeps an even border even', () => {
    const wide = { width: 2000, height: 1000 }
    expect(cropArea(wide, { ...none, left: 0.1, right: 0.1 })).toEqual({ x: -24, y: 0, width: 2048, height: 1000 })
    expect(cropArea(wide, { ...none, left: 0.3, right: 0.1 })).toEqual({ x: -36, y: 0, width: 2048, height: 1000 })
    expect(cropArea(wide, { ...none, right: 0.1 })).toEqual({ x: 0, y: 0, width: 2048, height: 1000 })
  })

  it('has no room to extend an image that is already 2048 px, unless the other side is cropped', () => {
    const full = { width: 2048, height: 1000 }
    expect(cropArea(full, { ...none, left: 0.5 })).toEqual({ x: 0, y: 0, width: 2048, height: 1000 })
    expect(cropArea(full, { ...none, left: 0.5, right: -0.2 })).toEqual({ x: -200, y: 0, width: 2048, height: 1000 })
  })
})
