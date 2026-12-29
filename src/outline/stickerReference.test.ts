import { describe, expect, it } from 'vitest'
import type { RGB } from '../color/rgb'
import { distanceToShape, rowDistances, sharpen, stickerOutline } from './stickerReference'

/** An image where `alpha` gives how visible each pixel is, 0–255. All of it is blue. */
function draw(width: number, height: number, alpha: (x: number, y: number) => number) {
  const data = Array.from({ length: width * height }, (_, i) => [0, 0, 255, alpha(i % width, Math.floor(i / width))])
  return { width, height, data: data.flat() }
}

const WHITE: RGB = [1, 1, 1]

describe('distanceToShape', () => {
  it('gives the same distance as checking every pixel', () => {
    // A few scattered dots: x and y through a formula that looks random but always gives the same ones.
    const isDot = (x: number, y: number) => (x * 7919 + y * 104729) % 97 === 0
    const image = draw(40, 30, (x, y) => (isDot(x, y) ? 255 : 0))
    const reach = 9
    const rows = rowDistances(image, reach)
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 40; x++) {
        let nearest = Infinity
        for (let py = 0; py < 30; py++) {
          for (let px = 0; px < 40; px++) if (isDot(px, py)) nearest = Math.min(nearest, Math.hypot(px - x, py - y))
        }
        const found = distanceToShape(rows, image, x, y, reach)
        // Rounded to 8 bits, so only close: 0.5 becomes 128/255.
        if (nearest <= reach) expect(found).toBeCloseTo(nearest, 2)
        else expect(found).toBeGreaterThan(reach)
      }
    }
  })
})

describe('sharpen', () => {
  it('changes nothing at 0, and makes the step around 0.5 steeper above it', () => {
    for (const v of [0, 0.2, 0.5, 0.9, 1]) expect(sharpen(v, 0)).toBeCloseTo(v)
    expect(sharpen(0.4, 0.5)).toBeCloseTo(0.3)
    expect(sharpen(0.8, 0.5)).toBe(1)
    expect([0.49, 0.5].map((v) => sharpen(v, 1))).toEqual([0, 1])
  })
})

describe('stickerOutline', () => {
  const alphaRow = (out: number[], width: number, y: number) =>
    Array.from({ length: width }, (_, x) => Number(out[(y * width + x) * 4 + 3].toFixed(1)))

  it('is exactly as thick as asked on straight sides', () => {
    const square = draw(16, 16, (x, y) => (x >= 6 && x < 10 && y >= 6 && y < 10 ? 255 : 0))
    expect(alphaRow(stickerOutline(square, 3, WHITE), 16, 8)).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0])
    expect(alphaRow(stickerOutline(square, 2.5, WHITE), 16, 8).slice(0, 6)).toEqual([0, 0, 0, 0.5, 1, 1])
  })

  it('puts the picture on top, with its colors unchanged', () => {
    const square = draw(16, 16, (x, y) => (x >= 6 && x < 10 && y >= 6 && y < 10 ? 255 : 0))
    const out = stickerOutline(square, 3, [1, 0, 0])
    expect(out.slice((8 * 16 + 8) * 4, (8 * 16 + 8) * 4 + 4)).toEqual([0, 0, 1, 1])
    expect(out.slice((8 * 16 + 4) * 4, (8 * 16 + 4) * 4 + 4)).toEqual([1, 0, 0, 1])
  })

  it('has a smooth outer side along a slanted edge, without 1 px steps', () => {
    // The shape is below a line that drops 1 px every 25 px, with the soft pixels a drawing app would make.
    const line = (x: number) => 20.3 + x / 25
    const slanted = draw(100, 40, (x, y) => Math.round(255 * Math.min(Math.max(y + 1 - line(x), 0), 1)))
    const out = stickerOutline(slanted, 6, WHITE)
    const top = Array.from({ length: 100 }, (_, x) => {
      let filled = 0
      for (let y = 0; y < 40; y++) filled += out[(y * 100 + x) * 4 + 3]
      return 40 - filled // where the border begins in this column
    })
    for (let x = 1; x < 100; x++) expect(Math.abs(top[x] - top[x - 1])).toBeLessThan(0.15)
    // And it is as far from the line as asked.
    for (const x of [30, 50, 70]) expect(Math.abs(line(x) - top[x] - 6)).toBeLessThan(0.15)
  })

  it('leaves no gap behind a soft edge', () => {
    const soft = draw(16, 1, (x) => [255, 255, 255, 255, 200, 128, 60, 10][x] ?? 0)
    // Pixel 6 is the last one that can be seen, and about a quarter covered. The border ends 4 px after that.
    expect(alphaRow(stickerOutline(soft, 4, WHITE), 16, 0).slice(0, 12)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.2, 0])
  })

  it('fills everything that can be seen, however soft or faint', () => {
    const disc = (fade: number) => (x: number, y: number) => (12 - Math.hypot(x - 30, y - 30)) / fade + 0.5
    const spot = (x: number, y: number) => (x > 50 && x < 55 && y > 25 && y < 35 ? 0.3 : disc(1)(x, y))
    const hole = (x: number, y: number) => (Math.hypot(x - 30, y - 30) < 8 ? 0.3 : disc(1)(x, y))
    for (const shape of [disc(1), disc(4), disc(16), spot, hole]) {
      const image = draw(60, 60, (x, y) => Math.round(255 * Math.min(Math.max(shape(x, y), 0), 1)))
      for (const thickness of [1, 1.28, 4]) {
        for (const sharpness of [0, 0.5, 1]) {
          const out = stickerOutline(image, thickness, WHITE, sharpness)
          for (let i = 3; i < out.length; i += 4) if (image.data[i] >= 0.05 * 255) expect(out[i]).toBeCloseTo(1, 6)
        }
      }
    }
  })

  it('ignores leftovers that are too faint to see', () => {
    const dust = draw(9, 9, (x, y) => (x === 4 && y === 4 ? 10 : 0))
    expect(stickerOutline(dust, 2, WHITE).filter((_, i) => i % 4 === 3 && i !== (4 * 9 + 4) * 4 + 3).every((a) => a === 0)).toBe(true)
  })

  it('has only full and empty pixels at the highest sharpness', () => {
    const disc = draw(40, 40, (x, y) => Math.round(255 * Math.min(Math.max(9.5 - Math.hypot(x - 20, y - 20), 0), 1)))
    const alphas = (sharpness: number) => stickerOutline(disc, 4.3, WHITE, sharpness).filter((_, i) => i % 4 === 3)
    const soft = (list: number[]) => list.filter((a) => a > 0 && a < 1).length
    expect(soft(alphas(0))).toBeGreaterThan(20)
    expect(soft(alphas(0.7))).toBeLessThan(soft(alphas(0)) / 2)
    expect(soft(alphas(1))).toBe(0)
    // Sharper, but not thicker or thinner.
    const area = (list: number[]) => list.reduce((sum, a) => sum + a, 0)
    expect(Math.abs(area(alphas(1)) / area(alphas(0)) - 1)).toBeLessThan(0.02)
  })

  it('does nothing without a visible shape, or without transparency', () => {
    expect(Math.max(...stickerOutline(draw(8, 8, () => 0), 3, WHITE))).toBe(0)
    expect(stickerOutline(draw(2, 1, () => 255), 3, WHITE)).toEqual([0, 0, 1, 1, 0, 0, 1, 1])
  })
})
