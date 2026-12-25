import { describe, expect, it } from 'vitest'
import { PICO8 } from '../color/palettes'
import { rgbToHex } from '../color/rgb'
import { findPalette, paletteUse } from './palette'

const image = { width: 2, height: 1, data: Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 90, 255) }
const locked = { palette: [[0, 1, 0]] as const }

describe('findPalette', () => {
  it('takes the colors from the image', () => {
    const { colors, isReused } = findPalette(image, { palette: 'image', colors: 8 }, {})
    expect(colors.map(rgbToHex)).toEqual(['#00005a', '#ff0000'])
    expect(isReused).toBe(false)
  })

  it('uses a locked palette instead, if an earlier block has one', () => {
    expect(findPalette(image, { palette: 'image', colors: 8 }, locked)).toEqual({ colors: [[0, 1, 0]], isReused: true })
  })

  it('keeps to PICO-8 if that is chosen, also after a lock', () => {
    expect(findPalette(image, { palette: 'pico-8', colors: 8 }, locked)).toEqual({ colors: PICO8, isReused: false })
  })
})

describe('paletteUse', () => {
  it('locks only when asked', () => {
    const analysis = { colors: PICO8, isReused: false }
    const params = { palette: 'pico-8', colors: 8 } as const
    expect(paletteUse({ params: { ...params, lock: true }, analysis }).isLocked).toBe(true)
    expect(paletteUse({ params: { ...params, lock: false }, analysis }).isLocked).toBe(false)
  })
})
