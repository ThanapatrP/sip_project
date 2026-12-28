import { describe, expect, it } from 'vitest'
import { posterizeValue } from './posterizeReference'

const ALL_VALUES = Array.from({ length: 256 }, (_, i) => i)
const ALL_LEVELS = Array.from({ length: 15 }, (_, i) => i + 2) // what the slider allows: 2 to 16

describe('posterizeValue', () => {
  it('cuts the range into equal bins', () => {
    expect([0, 63, 64, 127, 128, 191, 192, 255].map((v) => posterizeValue(v, 4))).toEqual([
      0, 0, 85, 85, 170, 170, 255, 255,
    ])
  })

  it('is a plain threshold with 2 levels', () => {
    expect([0, 127, 128, 255].map((v) => posterizeValue(v, 2))).toEqual([0, 0, 255, 255])
  })

  it.each(ALL_LEVELS)('gives exactly %i values, from black to white', (levels) => {
    const values = new Set(ALL_VALUES.map((v) => posterizeValue(v, levels)))
    expect(values.size).toBe(levels)
    expect(Math.min(...values)).toBe(0)
    expect(Math.max(...values)).toBe(255)
  })

  it.each(ALL_LEVELS)('changes nothing the second time, with %i levels', (levels) => {
    for (const v of ALL_VALUES) {
      const once = posterizeValue(v, levels)
      expect(posterizeValue(once, levels)).toBe(once)
    }
  })
})
