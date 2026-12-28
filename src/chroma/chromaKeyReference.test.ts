import { describe, expect, it } from 'vitest'
import { hexToRgb, type RGB } from '../color/rgb'
import { chromaKeyPixel, type ChromaKeyOptions, keyDistance } from './chromaKeyReference'

const GREEN = hexToRgb('#00b140')
const options: ChromaKeyOptions = { key: GREEN, tolerance: 0.1, softness: 0.1, shades: 0.3 }
const alphaOf = (hex: string, extra: Partial<ChromaKeyOptions> = {}) =>
  chromaKeyPixel([...hexToRgb(hex), 1], { ...options, ...extra })[3]

describe('keyDistance', () => {
  it('is 0 for the key color, and for its darker shades if those count', () => {
    expect(keyDistance(GREEN, GREEN, 0)).toBeCloseTo(0)
    const shadow = hexToRgb('#007c2c') // the same green with about half the light
    expect(keyDistance(shadow, GREEN, 0)).toBeGreaterThan(0.1)
    expect(keyDistance(shadow, GREEN, 0.3)).toBeLessThan(0.02)
  })

  it('works for a key without any color, and for black', () => {
    expect(keyDistance([1, 1, 1], [1, 1, 1], 0.2)).toBeCloseTo(0)
    expect(keyDistance([0, 0, 0], [1, 1, 1], 0.2)).toBeCloseTo(0.8)
    expect(keyDistance([0, 0, 0], [0, 0, 0], 0.2)).toBeCloseTo(0)
    expect(keyDistance([1, 1, 1], [0, 0, 0], 0.2)).toBeCloseTo(1)
  })
})

describe('chromaKeyPixel', () => {
  it('removes the background and leaves other colors exactly as they are', () => {
    // No color is left behind in the transparent pixels.
    expect(chromaKeyPixel([...GREEN, 1], options)).toEqual([0, 0, 0, 0])
    expect(alphaOf('#009a38')).toBe(0)
    for (const hex of ['#e0ac69', '#1b2a49', '#ffffff', '#000000', '#c81e28']) {
      const pixel = [...hexToRgb(hex), 1]
      chromaKeyPixel(pixel, options).forEach((v, i) => expect(v).toBeCloseTo(pixel[i]))
    }
  })

  it('takes the background out of a mixed pixel', () => {
    const red: RGB = [0.8, 0.1, 0.15]
    const half = [...red.map((v, i) => 0.5 * v + 0.5 * GREEN[i]), 1]
    // Settings under which this pixel is exactly half kept.
    const distance = keyDistance([half[0], half[1], half[2]], GREEN, 0)
    const out = chromaKeyPixel(half, { key: GREEN, tolerance: 0, softness: distance * 2, shades: 0 })
    red.forEach((v, i) => expect(out[i]).toBeCloseTo(v))
    expect(out[3]).toBeCloseTo(0.5)
  })

  it('looks the same as before when it is put back on the key color', () => {
    // Only for colors that really can be such a mix; for others the subject would need more than 0–1.
    for (const [hex, tolerance, softness, shades] of [['#7a8a5a', 0.06, 0.1, 0.15], ['#406a80', 0.02, 0.3, 0.3]] as const) {
      const [r, g, b, a] = chromaKeyPixel([...hexToRgb(hex), 1], { key: GREEN, tolerance, softness, shades })
      expect(a).toBeGreaterThan(0.2)
      expect(a).toBeLessThan(0.9)
      const back = [r, g, b].map((v, i) => v * a + GREEN[i] * (1 - a))
      back.forEach((v, i) => expect(v).toBeCloseTo(hexToRgb(hex)[i]))
    }
  })

  it('never makes a transparent pixel visible', () => {
    expect(chromaKeyPixel([1, 0, 0, 0.4], options)[3]).toBeCloseTo(0.4)
    expect(chromaKeyPixel([1, 0, 0, 0], options)[3]).toBe(0)
  })
})
