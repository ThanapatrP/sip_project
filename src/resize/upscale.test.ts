import { describe, expect, it } from 'vitest'
import { upscaledSize } from './upscale'

const fish = { width: 180, height: 213 }

describe('upscaledSize', () => {
  it('multiplies both sides', () => {
    expect(upscaledSize(fish, 4, true)).toEqual({ width: 720, height: 852, isLimited: false })
    expect(upscaledSize(fish, 2.5, false)).toEqual({ width: 450, height: 533, isLimited: false })
  })

  it('rounds the factor when only whole numbers are allowed', () => {
    expect(upscaledSize(fish, 2.4, true)).toEqual({ width: 360, height: 426, isLimited: false })
    expect(upscaledSize(fish, 2.6, true)).toEqual({ width: 540, height: 639, isLimited: false })
  })

  it('stops at 2048 px', () => {
    // 2048 / 213 = 9.6…
    expect(upscaledSize(fish, 16, true)).toEqual({ width: 1620, height: 1917, isLimited: true })
    expect(upscaledSize(fish, 16, false)).toEqual({ width: 1731, height: 2048, isLimited: true })
  })

  it('keeps the size of an image that has no room to grow', () => {
    for (const wholeOnly of [true, false]) {
      expect(upscaledSize({ width: 2048, height: 10 }, 4, wholeOnly)).toEqual({ width: 2048, height: 10, isLimited: true })
    }
    // Room for ×1.2, but not for a whole ×2.
    expect(upscaledSize({ width: 1700, height: 1000 }, 4, true)).toEqual({ width: 1700, height: 1000, isLimited: true })
  })
})
