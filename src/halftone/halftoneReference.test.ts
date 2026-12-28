import { describe, expect, it } from 'vitest'
import type { RGB } from '../color/rgb'
import { type DotShape, dotFor, type HalftoneOptions, halftonePixel, threshold } from './halftoneReference'

const SHAPES: DotShape[] = ['circle', 'square', 'diamond', 'line']
const BLACK: RGB = [0, 0, 0]
const WHITE: RGB = [1, 1, 1]

describe('threshold', () => {
  it.each(SHAPES)('inks as much of the cell as asked, for a %s', (shape) => {
    const n = 400
    const values: number[] = []
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) values.push(threshold(shape, [(x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5]))
    }
    // 0.785 is where a circle touches the sides of the cell and its formula changes.
    for (const amount of [0, 0.1, 0.3, 0.5, 0.78, 0.79, 0.95, 1]) {
      const inked = values.filter((v) => v < amount).length / values.length
      expect(Math.abs(inked - amount)).toBeLessThan(0.01)
    }
  })
})

describe('dotFor', () => {
  const mix = (dot: { amount: number; color: RGB }, paper: RGB) =>
    dot.color.map((v, i) => v * dot.amount + paper[i] * (1 - dot.amount))

  it('uses more ink for darker cells', () => {
    expect(dotFor(WHITE, BLACK, WHITE).amount).toBeCloseTo(0)
    expect(dotFor([0.5, 0.5, 0.5], BLACK, WHITE).amount).toBeCloseTo(0.5)
    expect(dotFor(BLACK, BLACK, WHITE).amount).toBeCloseTo(1)
  })

  it('uses more ink for lighter cells when the ink is lighter than the paper', () => {
    expect(dotFor(WHITE, WHITE, BLACK).amount).toBeCloseTo(1)
    expect(dotFor([0.2, 0.2, 0.2], WHITE, BLACK).amount).toBeCloseTo(0.2)
  })

  it('makes image-colored dots that mix with the paper into the right color', () => {
    const cells: RGB[] = [WHITE, BLACK, [1, 0.8, 0.8], [0.5, 0.5, 0.5], [0.2, 0.9, 0.4]]
    for (const paper of [WHITE, BLACK, [0.9, 0.8, 0.6]] as RGB[]) {
      for (const cell of cells) {
        const dot = dotFor(cell, null, paper)
        expect(dot.amount).toBeLessThanOrEqual(1)
        for (const v of dot.color) {
          expect(v).toBeGreaterThanOrEqual(-1e-6)
          expect(v).toBeLessThanOrEqual(1 + 1e-6)
        }
        mix(dot, paper).forEach((v, i) => expect(v).toBeCloseTo(cell[i], 3))
      }
    }
  })
})

describe('halftonePixel', () => {
  const flat = (size: number, rgba: number[]) => ({
    width: size,
    height: size,
    data: Array.from({ length: size * size }, () => rgba).flat(),
  })
  const average = (image: ReturnType<typeof flat>, options: HalftoneOptions) => {
    const sum = [0, 0, 0, 0]
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) halftonePixel(image, x, y, options).forEach((v, i) => (sum[i] += v))
    }
    return sum.map((v) => v / (image.width * image.height))
  }
  const options: HalftoneOptions = { cellPx: 8, degrees: 0, shape: 'circle', ink: BLACK, paper: WHITE }

  it.each(SHAPES)('keeps the brightness of a flat area, with a %s', (shape) => {
    // 32 px = exactly 4 × 4 cells when the grid isn't turned.
    const [r] = average(flat(32, [179, 179, 179, 255]), { ...options, shape })
    // Not exact: a dot's edge can only move in steps of a quarter pixel.
    expect(Math.abs(r - 179 / 255)).toBeLessThan(0.03)
  })

  it('keeps the color of a flat area at any angle', () => {
    const color = [230, 120, 60, 255]
    const result = average(flat(48, color), { ...options, ink: null, degrees: 30 })
    result.forEach((v, i) => expect(Math.abs(v - color[i] / 255)).toBeLessThan(0.03))
  })

  it('keeps transparency, and never shows the hidden color of transparent pixels', () => {
    const image = flat(16, [255, 255, 255, 255])
    for (let i = 0; i < image.data.length / 2; i += 4) image.data.splice(i, 4, 255, 0, 0, 0)
    expect(halftonePixel(image, 3, 3, options)[3]).toBe(0)
    // Row 8 is the first visible row. The red above it must not leak in.
    expect(halftonePixel(image, 3, 8, { ...options, cellPx: 5, ink: null })).toEqual([1, 1, 1, 1])
  })
})
