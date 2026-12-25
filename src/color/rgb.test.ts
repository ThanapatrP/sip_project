import { describe, expect, it } from 'vitest'
import { hexToRgb, rgbToHex } from './rgb'

describe('rgbToHex', () => {
  it('is the reverse of hexToRgb', () => {
    for (const hex of ['#000000', '#ffffff', '#ff004d', '#0a0b0c']) expect(rgbToHex(hexToRgb(hex))).toBe(hex)
  })

  it('rounds, and cuts off values outside 0–1', () => {
    expect(rgbToHex([0.5, -1, 2])).toBe('#8000ff')
  })
})
