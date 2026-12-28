import { describe, expect, it } from 'vitest'
import { srgbToOklab } from '../color/oklab'
import type { RGB } from '../color/rgb'
import { bayerThresholds } from './bayer'
import { averageCell, ditherPixel, type DitherOptions } from './bayerReference'

describe('averageCell', () => {
  const image = (width: number, ...pixels: number[][]) => ({ data: pixels.flat(), width, height: pixels.length / width })
  const BLACK = [0, 0, 0, 255]
  const WHITE = [255, 255, 255, 255]

  it('gives every pixel of a cell the same average', () => {
    const img = image(2, BLACK, WHITE, WHITE, WHITE)
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]])
      expect(averageCell(img, x, y, 2)).toEqual({ rgb: [0.75, 0.75, 0.75], alpha: 1 })
  })

  it('averages only the pixels that exist when the image edge cuts a cell off', () => {
    expect(averageCell(image(3, BLACK, BLACK, WHITE), 2, 0, 2)).toEqual({ rgb: [1, 1, 1], alpha: 1 })
  })

  it('ignores the hidden color of transparent pixels', () => {
    const img = image(2, [255, 0, 0, 255], [0, 255, 0, 0])
    expect(averageCell(img, 0, 0, 2)).toEqual({ rgb: [1, 0, 0], alpha: 0.5 })
  })

  it('uses 6 × 6 evenly spread pixels of a big cell', () => {
    // 12 px wide, so every second pixel counts: the odd ones. They are white here, the others black.
    const img = image(12, ...Array.from({ length: 144 }, (_, i) => (i % 2 ? WHITE : BLACK)))
    expect(averageCell(img, 5, 5, 12)).toEqual({ rgb: [1, 1, 1], alpha: 1 })
  })

  it('handles a fully transparent cell', () => {
    expect(averageCell(image(1, [0, 255, 0, 0]), 0, 0, 1)).toEqual({ rgb: [0, 0, 0], alpha: 0 })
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
