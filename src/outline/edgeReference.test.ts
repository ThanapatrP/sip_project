import { describe, expect, it } from 'vitest'
import { blurOneWay, edgeLines, type EdgeOptions, edgeStrength } from './edgeReference'

/** An image from a function that gives the RGBA of each pixel. */
function draw(width: number, height: number, pixel: (x: number, y: number) => number[]) {
  const data = Array.from({ length: width * height }, (_, i) => pixel(i % width, Math.floor(i / width))).flat()
  return { width, height, data }
}

const BLACK = [0, 0, 0, 255]
const WHITE = [255, 255, 255, 255]
const options: EdgeOptions = { sigma: 0, spacing: 1, threshold: 0.3, color: [1, 0, 0], background: null }

describe('edgeStrength', () => {
  it('is 0 in a flat area, also at the sides of the image', () => {
    const flat = draw(5, 5, () => [90, 120, 40, 255])
    for (const [x, y] of [[2, 2], [0, 0], [4, 2]]) expect(edgeStrength(flat, x, y, 1)).toBe(0)
  })

  it('is 1 on a straight edge between black and white', () => {
    expect(edgeStrength(draw(8, 8, (x) => (x < 4 ? BLACK : WHITE)), 4, 4, 1)).toBeCloseTo(1)
    expect(edgeStrength(draw(8, 8, (_, y) => (y < 4 ? BLACK : WHITE)), 4, 4, 1)).toBeCloseTo(1)
  })

  it('is about as strong on a diagonal edge', () => {
    const diagonal = draw(9, 9, (x, y) => (x + y < 8 ? BLACK : WHITE))
    expect(edgeStrength(diagonal, 4, 4, 1)).toBeGreaterThan(0.9)
    expect(edgeStrength(diagonal, 4, 4, 1)).toBeLessThan(1.15)
  })

  it('finds an edge between two colors that are equally light', () => {
    // Both have a luma of about 0.36.
    const image = draw(8, 8, (x) => (x < 4 ? [255, 53, 0, 255] : [0, 128, 0, 255]))
    expect(edgeStrength(image, 4, 4, 1)).toBeCloseTo(1)
  })
})

describe('blurOneWay', () => {
  it('changes nothing with sigma 0, and nothing in a flat area', () => {
    const image = draw(6, 4, (x, y) => [x * 40, y * 60, 7, 255])
    expect(Array.from(blurOneWay(image, 0, 1, 0).data)).toEqual(image.data)
    const flat = draw(6, 4, () => [90, 120, 40, 255])
    expect(Array.from(blurOneWay(flat, 2, 1, 0).data)).toEqual(flat.data)
  })

  it('spreads a single pixel out evenly, without losing any of it', () => {
    const { data } = blurOneWay(draw(21, 1, (x) => (x === 10 ? WHITE : BLACK)), 2, 1, 0)
    const row = Array.from({ length: 21 }, (_, x) => data[x * 4])
    expect(row.slice(0, 10)).toEqual(row.slice(11).reverse())
    expect(Math.abs(row.reduce((a, b) => a + b) - 255)).toBeLessThan(6) // rounding to whole values
  })
})

describe('edgeLines', () => {
  /** Red (= the line color) in the middle row of an image with an edge at x = 10. */
  const lineAt = (extra: Partial<EdgeOptions>) => {
    const image = draw(20, 5, (x) => (x < 10 ? BLACK : [0, 0, 255, 255]))
    const out = edgeLines(image, image, { ...options, ...extra })
    return Array.from({ length: 20 }, (_, x) => out[(2 * 20 + x) * 4])
  }

  it('draws a line twice as wide as the spacing, centered on the edge', () => {
    const drawn = (row: number[]) => row.flatMap((v, x) => (v > 0.5 ? [x] : []))
    expect(drawn(lineAt({ spacing: 1 }))).toEqual([9, 10])
    expect(drawn(lineAt({ spacing: 3 }))).toEqual([7, 8, 9, 10, 11, 12])
  })

  it('draws nothing where the edge is weaker than the threshold', () => {
    const faint = draw(20, 5, (x) => (x < 10 ? BLACK : [50, 50, 50, 255]))
    const out = edgeLines(faint, faint, { ...options, threshold: 0.4, color: [1, 1, 1] })
    expect(Math.max(...out.filter((_, i) => i % 4 !== 3))).toBeCloseTo(50 / 255)
  })

  it('can take the edges from another image, and draw on a plain color', () => {
    const picture = draw(20, 5, () => [0, 200, 0, 255])
    const other = draw(20, 5, (x) => (x < 10 ? BLACK : WHITE))
    const out = edgeLines(picture, other, { ...options, background: [1, 1, 1] })
    expect(out.slice(0, 4)).toEqual([1, 1, 1, 1])
    expect(out.slice(10 * 4, 11 * 4)).toEqual([1, 0, 0, 1])
  })

  it('ignores the hidden color of transparent pixels, but outlines a cut-out', () => {
    const hidden = draw(20, 5, (x) => (x < 10 ? [255, 0, 0, 0] : [0, 255, 0, 0]))
    expect(Math.max(...edgeLines(hidden, hidden, { ...options, background: [0, 0, 0] }))).toBe(0)
    const cutout = draw(20, 5, (x) => (x < 10 ? [0, 0, 0, 0] : BLACK))
    const out = edgeLines(cutout, cutout, options)
    expect(out.slice(10 * 4, 11 * 4)).toEqual([1, 0, 0, 1])
    expect(out[9 * 4 + 3]).toBe(0) // the picture keeps its transparency
  })
})
