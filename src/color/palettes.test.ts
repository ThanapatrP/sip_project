import { describe, expect, it } from 'vitest'
import { BUILT_IN_PALETTES, MAX_PALETTE } from './palettes'
import { rgbToHex } from './rgb'

describe.each(Object.entries(BUILT_IN_PALETTES))('built-in palette %s', (_id, { colors }) => {
  it('fits in the shader, with real colors and none of them twice', () => {
    expect(colors.length).toBeLessThanOrEqual(MAX_PALETTE)
    expect(colors.flat().every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(new Set(colors.map(rgbToHex)).size).toBe(colors.length)
  })
})
