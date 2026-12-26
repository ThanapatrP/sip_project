import { describe, expect, it } from 'vitest'
import { srgbToLinear, srgbToOklab } from './oklab'
import type { RGB } from './rgb'

const expectClose = (actual: RGB, expected: RGB) =>
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 3))

describe('srgbToLinear', () => {
  it('keeps black and white, darkens mid-tones', () => {
    expect(srgbToLinear(0)).toBe(0)
    expect(srgbToLinear(1)).toBeCloseTo(1)
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3) // "50% grey" is only ~21% of white's light
  })
})

describe('srgbToOklab', () => {
  // Reference values: the CSS Color 4 spec's oklab() for these sRGB colors.
  it('matches known values', () => {
    expectClose(srgbToOklab([0, 0, 0]), [0, 0, 0])
    expectClose(srgbToOklab([1, 1, 1]), [1, 0, 0])
    expectClose(srgbToOklab([1, 0, 0]), [0.628, 0.2249, 0.1258])
    expectClose(srgbToOklab([0, 1, 0]), [0.8664, -0.2339, 0.1795])
    expectClose(srgbToOklab([0, 0, 1]), [0.452, -0.0325, -0.3115])
  })

  it('puts sRGB 50% grey at about 60% lightness', () => {
    expect(srgbToOklab([0.5, 0.5, 0.5])[0]).toBeCloseTo(0.598, 2)
  })
})
