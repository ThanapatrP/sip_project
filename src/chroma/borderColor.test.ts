import { describe, expect, it } from 'vitest'
import { rgbToHex } from '../color/rgb'
import { borderColor } from './borderColor'

function draw(width: number, height: number, pixel: (x: number, y: number) => number[]) {
  const pixels = Array.from({ length: width * height }, (_, i) => pixel(i % width, Math.floor(i / width)))
  return { width, height, data: Uint8ClampedArray.from(pixels.flat()) }
}
const GREEN = [0, 177, 64, 255]
const RED = [200, 30, 40, 255]

describe('borderColor', () => {
  it('finds the background behind a subject in the middle', () => {
    const image = draw(60, 40, (x, y) => (x > 5 && x < 54 && y > 5 && y < 34 ? RED : GREEN))
    expect(rgbToHex(borderColor(image)!)).toBe('#00b140')
  })

  it('is not mixed with a subject that touches the border', () => {
    const image = draw(60, 40, (x, y) => (x > 15 && x < 45 && y > 10 ? RED : GREEN))
    expect(rgbToHex(borderColor(image)!)).toBe('#00b140')
  })

  it('finds nothing if the background is transparent already', () => {
    expect(borderColor(draw(60, 40, (x, y) => (x > 9 && x < 50 && y > 9 && y < 30 ? RED : [0, 0, 0, 0])))).toBeNull()
  })

  it('works for an image of a single pixel', () => {
    expect(rgbToHex(borderColor(draw(1, 1, () => GREEN))!)).toBe('#00b140')
  })
})
