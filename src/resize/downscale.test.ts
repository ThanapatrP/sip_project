import { describe, expect, it } from 'vitest'
import { downscaledSize } from './downscale'
import { averageDown } from './downscaleReference'

describe('downscaledSize', () => {
  it('sets the shorter side and keeps the aspect ratio', () => {
    expect(downscaledSize({ width: 1734, height: 2048 }, 180)).toEqual({ width: 180, height: 213 })
    expect(downscaledSize({ width: 2048, height: 1152 }, 180)).toEqual({ width: 320, height: 180 })
  })

  it('never enlarges', () => {
    expect(downscaledSize({ width: 100, height: 50 }, 180)).toEqual({ width: 100, height: 50 })
  })

  it('never makes a side 0 px', () => {
    expect(downscaledSize({ width: 1, height: 2048 }, 1)).toEqual({ width: 1, height: 2048 })
    expect(downscaledSize({ width: 2048, height: 16 }, 16)).toEqual({ width: 2048, height: 16 })
  })
})

describe('averageDown', () => {
  /** One row of opaque grey pixels. */
  const greys = (...values: number[]) => ({
    width: values.length,
    height: 1,
    data: values.flatMap((v) => [v, v, v, 255]),
  })
  const row = (width: number) => ({ width, height: 1 })

  it('averages the pixels that each new pixel covers', () => {
    expect([...averageDown(greys(0, 100, 200, 40), row(2))]).toEqual([50, 50, 50, 255, 120, 120, 120, 255])
  })

  it('splits a pixel that lies on the border between two new ones', () => {
    // Each new pixel covers 1.5 old ones: (0 + 90/2) / 1.5 and (90/2 + 180) / 1.5.
    expect([...averageDown(greys(0, 90, 180), row(2))]).toEqual([30, 30, 30, 255, 150, 150, 150, 255])
  })

  it('changes nothing at the same size', () => {
    const image = greys(1, 2, 3)
    expect([...averageDown(image, row(3))]).toEqual(image.data)
  })

  it('keeps the hidden color of transparent pixels out', () => {
    // Opaque red next to fully transparent green: half-visible, but pure red.
    const image = { width: 2, height: 1, data: [255, 0, 0, 255, 0, 255, 0, 0] }
    expect([...averageDown(image, row(1))]).toEqual([255, 0, 0, 128])
  })
})
