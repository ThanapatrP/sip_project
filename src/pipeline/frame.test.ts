import { describe, expect, it } from 'vitest'
import { regionOf, toPixel, WHOLE_IMAGE } from './frame'

describe('regionOf', () => {
  it('turns a crop in pixels into fractions of the opened image', () => {
    const half = regionOf({ x: 100, y: 0, width: 100, height: 50 }, { width: 200, height: 100 }, WHOLE_IMAGE)
    expect(half).toEqual({ x: 0.5, y: 0, width: 0.5, height: 0.5 })
  })

  it('counts a second crop from what the first one left, also after a resize', () => {
    // Showing the right half, now at 10 × 10 px. Cutting off its left half leaves the last quarter.
    const right = { x: 0.5, y: 0, width: 0.5, height: 1 }
    const quarter = regionOf({ x: 5, y: 0, width: 5, height: 10 }, { width: 10, height: 10 }, right)
    expect(quarter).toEqual({ x: 0.75, y: 0, width: 0.25, height: 1 })
  })

  it('sticks out of the image after an extend', () => {
    const wider = regionOf({ x: -50, y: 0, width: 200, height: 100 }, { width: 100, height: 100 }, WHOLE_IMAGE)
    expect(wider).toEqual({ x: -0.5, y: 0, width: 2, height: 1 })
  })
})

describe('toPixel', () => {
  const size = { width: 100, height: 50 }

  it('finds the pixel at a point', () => {
    expect(toPixel({ x: 0, y: 0 }, WHOLE_IMAGE, size)).toEqual({ x: 0, y: 0 })
    expect(toPixel({ x: 0.5, y: 0.999 }, WHOLE_IMAGE, size)).toEqual({ x: 50, y: 49 })
  })

  it('stays on the same spot of the picture after a crop, and falls outside if that spot is gone', () => {
    const right = { x: 0.5, y: 0, width: 0.5, height: 1 }
    expect(toPixel({ x: 0.75, y: 0.5 }, right, size)).toEqual({ x: 50, y: 25 })
    expect(toPixel({ x: 0.25, y: 0.5 }, right, size).x).toBeLessThan(0)
  })
})
