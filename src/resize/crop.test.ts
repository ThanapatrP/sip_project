import { describe, expect, it } from 'vitest'
import { cropArea, evenCropArea } from './crop'

const none = { left: 0, right: 0, top: 0, bottom: 0 }
const photo = { width: 1000, height: 500 }

describe('cropArea', () => {
  it('changes nothing at 0', () => {
    expect(cropArea(photo, none)).toEqual({ x: 0, y: 0, width: 1000, height: 500, isLimited: false })
  })

  it('crops with negative values', () => {
    expect(cropArea(photo, { ...none, left: -50 })).toMatchObject({ x: 50, y: 0, width: 950, height: 500 })
    expect(cropArea(photo, { ...none, right: -50 })).toMatchObject({ x: 0, y: 0, width: 950, height: 500 })
    expect(cropArea(photo, { ...none, top: -50, bottom: -100 })).toMatchObject({ x: 0, y: 50, height: 350 })
  })

  it('extends with positive values', () => {
    const area = cropArea(photo, { left: 50, right: 10, top: 20, bottom: 0 })
    expect(area).toEqual({ x: -50, y: -20, width: 1060, height: 520, isLimited: false })
  })

  it('can crop one side and extend the other', () => {
    expect(cropArea(photo, { ...none, left: -100, right: 200 })).toMatchObject({ x: 100, width: 1100 })
  })

  it('always leaves at least one pixel', () => {
    const tooMuch = { left: -5000, right: -5000, top: -5000, bottom: -5000 }
    expect(cropArea({ width: 100, height: 100 }, tooMuch)).toEqual({
      x: 99,
      y: 99,
      width: 1,
      height: 1,
      isLimited: false,
    })
    expect(cropArea({ width: 1, height: 1 }, tooMuch)).toMatchObject({ width: 1, height: 1 })
  })

  it('stops extending at 2048 px, and says so', () => {
    const wide = { width: 2000, height: 1000 }
    expect(cropArea(wide, { ...none, left: 100, right: 100 })).toMatchObject({ x: -24, width: 2048, isLimited: true })
    expect(cropArea(wide, { ...none, left: 300, right: 100 })).toMatchObject({ x: -36, width: 2048, isLimited: true })
    expect(cropArea(wide, { ...none, right: 48 })).toMatchObject({ x: 0, width: 2048, isLimited: false })
  })

  it('has no room to extend an image that is already 2048 px, unless the other side is cropped', () => {
    const full = { width: 2048, height: 1000 }
    expect(cropArea(full, { ...none, left: 500 })).toMatchObject({ x: 0, width: 2048, isLimited: true })
    expect(cropArea(full, { ...none, left: 200, right: -200 })).toMatchObject({ x: -200, width: 2048, isLimited: false })
  })
})

describe('evenCropArea', () => {
  it('moves every side by the same number of pixels', () => {
    expect(evenCropArea(photo, 30)).toEqual({ x: -30, y: -30, width: 1060, height: 560, isLimited: false })
    expect(evenCropArea(photo, -30)).toEqual({ x: 30, y: 30, width: 940, height: 440, isLimited: false })
  })

  it('stays even when one direction runs into the limit', () => {
    // 24 px fit on the left and right, so top and bottom get 24 px too.
    const area = evenCropArea({ width: 2000, height: 1000 }, 100)
    expect(area).toEqual({ x: -24, y: -24, width: 2048, height: 1048, isLimited: true })
    expect(evenCropArea({ width: 2048, height: 1000 }, 100)).toMatchObject({ width: 2048, height: 1000, isLimited: true })
  })

  it('leaves the middle when cropping too much', () => {
    expect(evenCropArea({ width: 101, height: 51 }, -5000)).toEqual({
      x: 25,
      y: 25,
      width: 51,
      height: 1,
      isLimited: false,
    })
    expect(evenCropArea({ width: 1, height: 1 }, -5000)).toMatchObject({ x: 0, y: 0, width: 1, height: 1 })
  })
})
