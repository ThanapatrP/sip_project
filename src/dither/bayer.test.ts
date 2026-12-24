import { describe, expect, it } from 'vitest'
import { srgbToOklab } from '../color/oklab'
import type { RGB } from '../color/rgb'
import { bayerMatrix, bayerThresholds, ditherPixel, type DitherOptions } from './bayer'

describe('bayerMatrix', () => {
  it('builds the 2×2 and 4×4 matrices', () => {
    expect(bayerMatrix(2)).toEqual([0, 2, 3, 1])
    expect(bayerMatrix(4)).toEqual([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5])
  })

  it('uses every value 0 … n²−1 exactly once', () => {
    expect([...bayerMatrix(8)].sort((a, b) => a - b)).toEqual([...Array(64).keys()])
  })

  it('rejects sizes that are not powers of 2', () => {
    expect(() => bayerMatrix(3)).toThrow()
  })
})

describe('bayerThresholds', () => {
  it('stays inside −0.5 … 0.5 and averages to 0', () => {
    const t = bayerThresholds(4)
    expect(Math.min(...t)).toBeGreaterThan(-0.5)
    expect(Math.max(...t)).toBeLessThan(0.5)
    expect(t.reduce((a, b) => a + b) / t.length).toBeCloseTo(0)
  })
})

describe('ditherPixel', () => {
  const BLACK_WHITE = ([[0, 0, 0], [1, 1, 1]] as RGB[]).map((c) => srgbToOklab(c))
  const options: DitherOptions = { size: 4, strength: 1, cellPx: 1 }
  const thresholds = bayerThresholds(4)

  // How many of one 4×4 tile's pixels come out white for a flat grey.
  const whiteCount = (grey: number, opts = options) => {
    let n = 0
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) n += ditherPixel([grey, grey, grey], x, y, BLACK_WHITE, thresholds, opts)
    return n
  }

  it('keeps black black and white white, even at full strength', () => {
    expect(whiteCount(0)).toBe(0)
    expect(whiteCount(1)).toBe(16)
  })

  it('mixes both colors for a mid grey, more white for lighter greys', () => {
    const counts = [0.2, 0.4, 0.5, 0.6, 0.8].map((g) => whiteCount(g))
    expect(counts[2]).toBeGreaterThan(0)
    expect(counts[2]).toBeLessThan(16)
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1])
  })

  it('snaps to the nearest color with strength 0', () => {
    expect(whiteCount(0.45, { ...options, strength: 0 })).toBe(16) // OKLab lightness of 0.45 is above 0.5
    expect(whiteCount(0.3, { ...options, strength: 0 })).toBe(0)
  })

  it('never specks a color that is already in the palette (PICO-8 black next to dark blue)', () => {
    const blackAndDarkBlue = ([[0, 0, 0], [0x1d / 255, 0x2b / 255, 0x53 / 255]] as RGB[]).map((c) => srgbToOklab(c))
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++)
        expect(ditherPixel([0, 0, 0], x, y, blackAndDarkBlue, thresholds, { ...options, strength: 0.15 })).toBe(0)
  })

  it('makes each matrix cell cellPx × cellPx pixels big', () => {
    const at = (x: number, y: number) =>
      ditherPixel([0.5, 0.5, 0.5], x, y, BLACK_WHITE, thresholds, { ...options, cellPx: 2 })
    expect(at(0, 0)).toBe(at(1, 1))
    expect(at(2, 0)).toBe(at(3, 1))
  })
})
