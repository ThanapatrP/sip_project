import { describe, expect, it } from 'vitest'
import type { RGB } from '../color/rgb'
import { type FillOptions, floodFill } from './floodFill'

const COLORS: Record<string, readonly number[]> = {
  g: [0, 180, 60, 255], // green screen
  s: [20, 170, 70, 255], // nearly the same green
  r: [200, 40, 40, 255], // subject
  m: [100, 110, 50, 255], // half green screen, half subject
  k: [0, 0, 0, 255],
  w: [255, 255, 255, 255],
  '.': [90, 10, 10, 0], // transparent
}

/** An image drawn with one letter per pixel. */
function image(...rows: string[]) {
  const data = Uint8ClampedArray.from(rows.flatMap((row) => [...row].flatMap((c) => COLORS[c])))
  return { width: rows[0].length, height: rows.length, data }
}

const OPTIONS: FillOptions = { points: [{ x: 0, y: 0 }], tolerance: 0.1, edge: 0, color: null }

function fill(rows: string[], options: Partial<FillOptions> = {}) {
  const input = image(...rows)
  const output = floodFill(input, { ...OPTIONS, ...options })
  const pixel = (x: number, y: number) => [...output.slice((y * input.width + x) * 4, (y * input.width + x) * 4 + 4)]
  /** Which pixels are left: '#' kept, ' ' gone, '+' partly. */
  const shape = rows.map((row, y) =>
    [...row].map((_, x) => (pixel(x, y)[3] === 0 ? ' ' : pixel(x, y)[3] === 255 ? '#' : '+')).join(''),
  )
  return { shape, pixel, input, output }
}

describe('floodFill', () => {
  it('removes the area around the point, with similar colors', () => {
    expect(fill(['gsg', 'grg', 'ggg']).shape).toEqual(['   ', ' # ', '   '])
  })

  it('keeps the same color where the subject encloses it', () => {
    const rows = ['ggggg', 'grrrg', 'grgrg', 'grrrg', 'ggggg']
    expect(fill(rows).shape).toEqual(['     ', ' ### ', ' ### ', ' ### ', '     '])
    const both = [{ x: 0, y: 0 }, { x: 2, y: 2 }]
    expect(fill(rows, { points: both }).shape).toEqual(['     ', ' ### ', ' # # ', ' ### ', '     '])
  })

  it("doesn't slip through a diagonal gap or around the image's sides", () => {
    expect(fill(['gr', 'rg']).shape).toEqual([' #', '##'])
    expect(fill(['ggr', 'rrg', 'ggg']).shape).toEqual(['  #', '###', '###'])
  })

  it('compares with the color at the point, so it stops halfway along a gradient', () => {
    const data = Uint8ClampedArray.from({ length: 256 * 4 }, (_, i) => (i % 4 === 3 ? 255 : i >> 2))
    const output = floodFill({ width: 256, height: 1, data }, OPTIONS)
    expect(output[3]).toBe(0)
    expect(output[255 * 4 + 3]).toBe(255)
  })

  it('changes nothing without points, or with points outside the image', () => {
    for (const points of [[], [{ x: -1, y: 0 }, { x: 0, y: 5 }]]) {
      const { input, output } = fill(['gr'], { points, edge: 2 })
      expect(output).toEqual(input.data)
      expect(output).not.toBe(input.data)
    }
  })

  it('takes the background out of mixed pixels along the edge', () => {
    const { shape, pixel } = fill(['gggmrrrr'], { edge: 2 })
    expect(shape).toEqual(['   +####'])
    const [r, g, b, a] = pixel(3, 0)
    expect(Math.abs(a - 128)).toBeLessThan(4)
    for (const [got, want] of [[r, 200], [g, 40], [b, 40]]) expect(Math.abs(got - want)).toBeLessThan(6)
  })

  it('leaves a dark outline and thin parts solid', () => {
    expect(fill(['gggkrrrr'], { edge: 2 }).shape).toEqual(['   #####'])
    const hair = ['gggrggg', 'gggrggg', 'ggggggg']
    expect(fill(hair, { edge: 2 }).shape).toEqual(['   #   ', '   #   ', '       '])
  })

  it('only softens along the edge', () => {
    expect(fill(['gggmrrrrmrrr'], { edge: 2 }).shape).toEqual(['   +########'])
  })

  it('fills with a color', () => {
    const color: RGB = [0, 0, 1]
    const { pixel } = fill(['gggmrrrr'], { edge: 2, color })
    expect(pixel(0, 0)).toEqual([0, 0, 255, 255])
    expect(pixel(4, 0)).toEqual(COLORS.r)
    const [r, , b, a] = pixel(3, 0)
    expect(a).toBe(255)
    expect(Math.abs(r - 100)).toBeLessThan(4)
    expect(Math.abs(b - 148)).toBeLessThan(6)
  })

  it('fills transparent areas, whatever their hidden color', () => {
    expect(fill(['..r'], { color: [1, 1, 1] }).pixel(1, 0)).toEqual(COLORS.w)
  })
})
