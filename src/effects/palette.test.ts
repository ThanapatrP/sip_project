import { describe, expect, it } from 'vitest'
import { PICO8 } from '../color/palettes'
import { rgbToHex } from '../color/rgb'
import { defaultParams } from '../pipeline/params'
import { findPalette, PALETTE_PARAMS, paletteUse } from './palette'

const image = { width: 2, height: 1, data: Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 90, 255) }
const defaults = defaultParams(PALETTE_PARAMS)
const locked = { palette: [[0, 1, 0]] as const }

describe('findPalette', () => {
  it('takes the colors from the image', () => {
    const { colors, isReused } = findPalette(image, defaults, {})
    expect(colors.map(rgbToHex)).toEqual(['#00005a', '#ff0000'])
    expect(isReused).toBe(false)
  })

  it('uses a locked palette instead, if an earlier block has one', () => {
    expect(findPalette(image, defaults, locked)).toEqual({ colors: [[0, 1, 0]], isReused: true })
  })

  it('keeps to a built-in palette if that is chosen, also after a lock', () => {
    const params = { ...defaults, paletteFrom: 'built-in' } as const
    expect(findPalette(image, params, locked)).toEqual({ colors: PICO8, isReused: false })
    expect(findPalette(image, { ...params, builtIn: 'gameboy-bgb' }, locked).colors.map(rgbToHex)).toEqual([
      '#081820', '#346856', '#88c070', '#e0f8d0',
    ])
  })

  it('keeps to a custom palette if that is chosen, also after a lock', () => {
    const params = { ...defaults, paletteFrom: 'custom', palette: [[1, 0, 1]] } as const
    expect(findPalette(image, params, locked)).toEqual({ colors: [[1, 0, 1]], isReused: false })
  })
})

describe('paletteUse', () => {
  it('locks only when asked', () => {
    const analysis = { colors: PICO8, isReused: false }
    expect(paletteUse({ params: { ...defaults, lock: true }, analysis }).isLocked).toBe(true)
    expect(paletteUse({ params: { ...defaults, lock: false }, analysis }).isLocked).toBe(false)
  })
})
