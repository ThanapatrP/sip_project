import { describe, expect, it } from 'vitest'
import type { Gradient } from './gradient'
import { behindPixel, blendChannel, colorPixel, colorShare, placeOf } from './gradientReference'
import type { RGB } from './rgb'

const RED: RGB = [1, 0, 0]
const BLUE: RGB = [0, 0, 1]
const gradient: Gradient = [{ at: 0, color: RED }, { at: 1, color: BLUE }]

const close = (got: readonly number[], want: readonly number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 3))

describe('placeOf', () => {
  it('runs from left to right at 0°, and turns counterclockwise', () => {
    const at = (x: number, y: number, angle: number) => placeOf(x, y, 200, 100, 'linear', angle)
    expect([at(0, 70, 0), at(100, 0, 0), at(200, 30, 0)]).toEqual([0, 0.5, 1])
    close([at(60, 100, 90), at(60, 0, 90)], [0, 1])
    close([at(60, 0, -90), at(60, 100, -90)], [0, 1])
    close([at(200, 10, 180), at(0, 10, 180)], [0, 1])
  })

  it('reaches exactly the outer corners at any angle', () => {
    for (const angle of [-170, -100, -45, 20, 45, 130]) {
      const corners = [[0, 0], [200, 0], [0, 100], [200, 100]].map(([x, y]) => placeOf(x, y, 200, 100, 'linear', angle))
      expect(Math.min(...corners)).toBeCloseTo(0, 6)
      expect(Math.max(...corners)).toBeCloseTo(1, 6)
    }
  })

  it('is 0 in the middle and 1 in the corners when radial', () => {
    expect(placeOf(100, 50, 200, 100, 'radial', 0)).toBe(0)
    expect(placeOf(200, 100, 200, 100, 'radial', 30)).toBeCloseTo(1)
  })
})

describe('blendChannel', () => {
  it('keeps black and white with overlay, darkens with multiply, lightens with screen', () => {
    expect([blendChannel(0, 0.7, 'overlay'), blendChannel(1, 0.7, 'overlay')]).toEqual([0, 1])
    expect(blendChannel(0.5, 0.7, 'overlay')).toBeCloseTo(0.7)
    expect(blendChannel(0.4, 0.5, 'multiply')).toBeCloseTo(0.2)
    expect(blendChannel(0.4, 0.5, 'screen')).toBeCloseTo(0.7)
  })
})

describe('colorPixel', () => {
  const normal = { gradient, blend: 'normal', strength: 1 } as const

  it('gives the gradient, or the pixel at strength 0 or outside the area', () => {
    const grey: RGB = [0.5, 0.5, 0.5]
    close(colorPixel(grey, grey, 1, 0, normal), RED)
    close(colorPixel(grey, grey, 0, 0, normal), grey)
    close(colorPixel(grey, grey, 1, 0, { ...normal, strength: 0 }), grey)
  })

  it('replaces only the part of the area in a mixed edge pixel', () => {
    // Half green area, half white subject: the green has to go completely.
    close(colorPixel([0.5, 1, 0.5], [0, 1, 0], 0.5, 1, normal), [0.5, 0.5, 1])
  })
})

describe('colorShare', () => {
  it('takes the color and its shadows, and fades out', () => {
    const shirt: RGB = [0.8, 0.1, 0.1]
    expect(colorShare(shirt, shirt, 0.1, 0.05, 0.3)).toBe(1)
    expect(colorShare([0.62, 0.07, 0.07], shirt, 0.03, 0.05, 0.3)).toBe(1)
    expect(colorShare(BLUE, shirt, 0.1, 0.05, 0.3)).toBe(0)
  })
})

describe('behindPixel', () => {
  it('fills what is transparent and leaves the rest', () => {
    close(behindPixel([0, 0, 0, 0], 1, gradient, 1), [...BLUE, 1])
    close(behindPixel([0.2, 0.4, 0.6, 1], 1, gradient, 1), [0.2, 0.4, 0.6, 1])
    close(behindPixel([1, 1, 1, 0.5], 1, gradient, 1), [0.5, 0.5, 1, 1])
    close(behindPixel([0, 0, 0, 0], 1, gradient, 0.4), [...BLUE, 0.4])
    expect(behindPixel([0.3, 0, 0, 0], 1, gradient, 0)).toEqual([0, 0, 0, 0])
  })
})
