import { describe, expect, it } from 'vitest'
import { colorAt, type Gradient, gradientToCss, insertStop, nextStopAt } from './gradient'
import { srgbToOklab } from './oklab'
import type { RGB } from './rgb'

const BLACK: RGB = [0, 0, 0]
const WHITE: RGB = [1, 1, 1]
const RED: RGB = [1, 0, 0]
const BLUE: RGB = [0, 0, 1]

function expectColor(actual: RGB, expected: RGB) {
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 3))
}

describe('colorAt', () => {
  const three: Gradient = [
    { at: 0.2, color: RED },
    { at: 0.5, color: WHITE },
    { at: 0.8, color: BLUE },
  ]

  it('gives the color of a stop at its place', () => {
    for (const { at, color } of three) expectColor(colorAt(three, at), color)
  })

  it('keeps the first and last color beyond the ends', () => {
    expectColor(colorAt(three, 0), RED)
    expectColor(colorAt(three, 1), BLUE)
  })

  it('mixes the two neighbors in OKLab', () => {
    // Muted colors: a mix of vivid ones can be a color that no screen shows.
    const from: RGB = [0.6, 0.3, 0.3]
    const to: RGB = [0.4, 0.5, 0.7]
    const quarter = srgbToOklab(colorAt([{ at: 0.2, color: from }, { at: 0.6, color: to }], 0.3))
    const a = srgbToOklab(from)
    const b = srgbToOklab(to)
    quarter.forEach((v, i) => expect(v).toBeCloseTo(a[i] * 0.75 + b[i] * 0.25, 4))
  })

  it('turns a grey into itself, from black to white by its lightness', () => {
    const greys: Gradient = [{ at: 0, color: BLACK }, { at: 1, color: WHITE }]
    for (let v = 0; v <= 255; v += 15) {
      const grey: RGB = [v / 255, v / 255, v / 255]
      expectColor(colorAt(greys, srgbToOklab(grey)[0]), grey)
    }
  })

  it('has a hard edge between two stops at the same place', () => {
    const edge: Gradient = [
      { at: 0, color: RED },
      { at: 0.5, color: RED },
      { at: 0.5, color: BLUE },
      { at: 1, color: BLUE },
    ]
    expectColor(colorAt(edge, 0.499), RED)
    expectColor(colorAt(edge, 0.501), BLUE)
  })

  it('works with all stops at one place', () => {
    const start: Gradient = [{ at: 0, color: RED }, { at: 0, color: BLUE }]
    const end: Gradient = [{ at: 1, color: RED }, { at: 1, color: BLUE }]
    expectColor(colorAt(start, 0.5), BLUE)
    expectColor(colorAt(end, 0.5), RED)
  })
})

describe('insertStop', () => {
  const two: Gradient = [{ at: 0, color: BLACK }, { at: 1, color: WHITE }]

  it('keeps the stops sorted and tells where the new one is', () => {
    const { gradient, index } = insertStop(two, { at: 0.5, color: RED })
    expect(gradient.map((s) => s.at)).toEqual([0, 0.5, 1])
    expect(gradient[index].color).toBe(RED)
  })

  it('goes after a stop at the same place', () => {
    expect(insertStop(two, { at: 0, color: RED }).index).toBe(1)
    expect(insertStop(two, { at: 1, color: RED }).index).toBe(2)
  })
})

describe('nextStopAt', () => {
  it('picks the midpoint of the widest gap', () => {
    expect(nextStopAt([{ at: 0, color: BLACK }, { at: 1, color: WHITE }])).toBe(0.5)
    expect(nextStopAt([{ at: 0, color: BLACK }, { at: 0.2, color: RED }, { at: 1, color: WHITE }])).toBe(0.6)
  })

  it('also considers empty space before the first or after the last stop', () => {
    expect(nextStopAt([{ at: 0.6, color: BLACK }, { at: 0.8, color: WHITE }])).toBe(0.3)
    expect(nextStopAt([{ at: 0.2, color: BLACK }, { at: 0.4, color: WHITE }])).toBe(0.7)
  })
})

describe('gradientToCss', () => {
  it('lists the stops and the colors in between, in order', () => {
    const css = gradientToCss([{ at: 0, color: BLACK }, { at: 1, color: WHITE }])
    expect(css).toMatch(/^linear-gradient\(to right, #000000 0%, .*, #ffffff 100%\)$/)
    const places = [...css.matchAll(/ ([\d.]+)%/g)].map((m) => Number(m[1]))
    expect(places).toEqual([0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100])
  })

  it('keeps hard edges', () => {
    const css = gradientToCss([{ at: 0.5, color: BLACK }, { at: 0.5, color: WHITE }])
    expect(css).toBe('linear-gradient(to right, #000000 50%, #ffffff 50%)')
  })
})
