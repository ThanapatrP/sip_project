import { describe, expect, it } from 'vitest'
import { regionOf, WHOLE_IMAGE } from './frame'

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
