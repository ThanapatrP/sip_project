import { describe, expect, it } from 'vitest'
import { controlColor } from './colorControlReference'
import { srgbToOklab } from './oklab'
import type { RGB } from './rgb'

const NOTHING = { brightness: 0, contrast: 0, hue: 0, saturation: 0 }
const STEPS = [0, 51, 102, 153, 204, 255].map((v) => v / 255)
const COLORS = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b): RGB => [r, g, b])))
const bytes = (color: RGB) => color.map((v) => Math.round(v * 255))
const chroma = (color: RGB) => Math.hypot(...srgbToOklab(color).slice(1))

describe('controlColor', () => {
  it('changes nothing by default', () => {
    for (const color of COLORS) expect(bytes(controlColor(color, NOTHING))).toEqual(bytes(color))
  })

  it('adds brightness, up to white and down to black', () => {
    expect(bytes(controlColor([0.2, 0.4, 0.9], { ...NOTHING, brightness: 0.2 }))).toEqual([102, 153, 255])
    expect(bytes(controlColor([1, 1, 1], { ...NOTHING, brightness: -1 }))).toEqual([0, 0, 0])
  })

  it('goes from only grey to only black and white with contrast', () => {
    for (let v = 0; v < 256; v++) {
      const grey: RGB = [v / 255, v / 255, v / 255]
      expect(controlColor(grey, { ...NOTHING, contrast: -1 })[0]).toBe(0.5)
      expect(controlColor(grey, { ...NOTHING, contrast: 1 })[0]).toBeCloseTo(v < 128 ? 0 : 1, 6)
    }
  })

  it('keeps how light a color looks when hue or saturation change', () => {
    for (const color of COLORS) {
      for (const change of [{ hue: 90 }, { hue: 180 }, { hue: -45 }, { saturation: 1 }, { saturation: -1 }]) {
        const [L] = srgbToOklab(controlColor(color, { ...NOTHING, ...change }))
        expect(Math.abs(L - srgbToOklab(color)[0])).toBeLessThan(0.01)
      }
    }
  })

  it('turns the hue by the given angle', () => {
    const muted: RGB = [0.6, 0.45, 0.4]
    const angle = (color: RGB) => (Math.atan2(srgbToOklab(color)[2], srgbToOklab(color)[1]) * 180) / Math.PI
    expect(angle(controlColor(muted, { ...NOTHING, hue: 90 })) - angle(muted)).toBeCloseTo(90, 1)
  })

  it('makes colors grey without saturation, and leaves grey alone', () => {
    for (const color of COLORS) expect(chroma(controlColor(color, { ...NOTHING, saturation: -1 }))).toBeLessThan(0.001)
    for (const v of STEPS) {
      expect(bytes(controlColor([v, v, v], { ...NOTHING, hue: 120, saturation: 1 }))).toEqual(bytes([v, v, v]))
    }
  })

  it('makes muted colors more vivid with saturation', () => {
    const muted: RGB = [0.6, 0.45, 0.4]
    expect(chroma(controlColor(muted, { ...NOTHING, saturation: 0.5 })) / chroma(muted)).toBeCloseTo(1.5, 2)
  })
})
