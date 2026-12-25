import { describe, expect, it } from 'vitest'
import { mainColors } from './mainColors'
import { oklabToSrgb, srgbToOklab } from './oklab'
import { PICO8 } from './palettes'
import { hexToRgb, type RGB, rgbToHex } from './rgb'

/** An image that is just a list of pixels. */
function image(...pixels: (readonly number[])[]) {
  return { width: pixels.length, height: 1, data: Uint8ClampedArray.from(pixels.flat()) }
}
const pixel = (hex: string, alpha = 255) => [...hexToRgb(hex).map((v) => v * 255), alpha]
const repeat = (n: number, p: readonly number[]) => Array.from({ length: n }, () => p)

/** Numbers that look random, but are the same on every run. */
function pseudoRandom(seed: number) {
  let v = seed
  return () => (v = (v * 48271) % 2147483647) / 2147483647
}

describe('oklabToSrgb', () => {
  it('undoes srgbToOklab', () => {
    for (const color of [...PICO8, [1, 0, 0], [0, 1, 0], [0, 0, 1]] as RGB[]) {
      expect(rgbToHex(oklabToSrgb(srgbToOklab(color)))).toBe(rgbToHex(color))
    }
  })
})

describe('mainColors', () => {
  it('returns exactly the colors of an image that has no more than asked, from dark to light', () => {
    const colors = image(pixel('#ffcc00'), pixel('#102030'), pixel('#ffcc00'), pixel('#cc3344'))
    expect(mainColors(colors, 8).map(rgbToHex)).toEqual(['#102030', '#cc3344', '#ffcc00'])
    expect(mainColors(colors, 3).map(rgbToHex)).toEqual(['#102030', '#cc3344', '#ffcc00'])
  })

  it('finds all 16 colors of PICO-8, also when some are rare', () => {
    const pixels = PICO8.flatMap((c, i) => repeat(1 + i * i, pixel(rgbToHex(c))))
    expect(new Set(mainColors(image(...pixels), 16).map(rgbToHex))).toEqual(new Set(PICO8.map(rgbToHex)))
  })

  it('finds the middle of each group of similar colors', () => {
    const random = pseudoRandom(7)
    const groups = [[40, 60, 160], [230, 190, 60], [90, 170, 90]]
    const pixels = groups.flatMap((middle) =>
      // Over 1024 different colors in total, so nearly equal ones get grouped.
      Array.from({ length: 1000 }, () => [...middle.map((v) => v + (random() - 0.5) * 30), 255]),
    )
    const found = mainColors(image(...pixels), 3)
    for (const middle of groups) {
      const closest = Math.min(...found.map((c) => Math.max(...c.map((v, i) => Math.abs(v * 255 - middle[i])))))
      expect(closest).toBeLessThan(4)
    }
  })

  it('leans towards common colors', () => {
    const [color] = mainColors(image(...repeat(9, pixel('#ffffff')), pixel('#000000')), 1)
    expect(color[0]).toBeGreaterThan(0.8)
  })

  it('ignores the hidden color of transparent pixels', () => {
    expect(mainColors(image(pixel('#ff0000', 0), pixel('#0000ff')), 4).map(rgbToHex)).toEqual(['#0000ff'])
    expect(mainColors(image(pixel('#ff0000', 0)), 4)).toEqual([[0, 0, 0]])
  })

  it('gives the same colors every time', () => {
    const random = pseudoRandom(3)
    const noise = image(...Array.from({ length: 500 }, () => [random() * 255, random() * 255, random() * 255, 255]))
    expect(mainColors(noise, 12)).toEqual(mainColors(noise, 12))
    expect(mainColors(noise, 12)).toHaveLength(12)
  })
})
