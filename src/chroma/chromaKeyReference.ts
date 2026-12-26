// CPU copy of the chroma key shader (src/effects/chromaKey.ts), used only by
// the tests. The app never calls it. Change the two together.
//
// The idea: every pixel that looks like the key color becomes transparent. Two
// things make that harder than it sounds.
//
// Shadows. A green wall isn't one green: parts of it are darker. In OKLab,
// making a color darker or lighter moves it along a straight line through
// black. So instead of the distance to one point (the key color), this takes
// the distance to a piece of that line: the key color with its nearest shades.
//
// Edges. A pixel on the edge of the subject is partly background, so it has
// some green in it. Making it half transparent isn't enough: that leaves a
// green rim. Its color is a mix, and two of the three parts are known:
//
//   pixel = alpha × subject + (1 − alpha) × key
//
// Solving that for the subject gives the color without the green.

import { srgbToOklab } from '../color/oklab'
import type { RGB } from '../color/rgb'

export interface ChromaKeyOptions {
  key: RGB
  /** OKLab distance up to which a pixel is background. 0.1 is a small but clear difference. */
  tolerance: number
  /** How much further a pixel must be to be fully kept. In between, it is partly transparent. */
  softness: number
  /** How much darker and lighter than the key color still counts as the same, 0–1. */
  shades: number
}

/** How different a color is from the key color and its shades, in OKLab. */
export function keyDistance(rgb: RGB, key: RGB, shades: number): number {
  const lab = srgbToOklab(rgb)
  const keyLab = srgbToOklab(key)
  const dot = (a: RGB, b: RGB) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  // The shade that is nearest: 1 = the key color itself, 0 = black.
  const nearest = dot(lab, keyLab) / Math.max(dot(keyLab, keyLab), 1e-6)
  const shade = Math.min(Math.max(nearest, 1 - shades), 1 + shades)
  return Math.hypot(lab[0] - keyLab[0] * shade, lab[1] - keyLab[1] * shade, lab[2] - keyLab[2] * shade)
}

/** One pixel, straight alpha, 0–1. */
export function chromaKeyPixel([r, g, b, a]: readonly number[], options: ChromaKeyOptions): number[] {
  const { key, tolerance, softness, shades } = options
  const distance = keyDistance([r, g, b], key, shades)
  const kept = Math.min(Math.max((distance - tolerance) / Math.max(softness, 1e-4), 0), 1)
  if (kept === 0) return [0, 0, 0, 0]
  // The share of the background is a guess (from the distance), so this can end up outside 0–1.
  const subject = [r, g, b].map((v, i) => Math.min(Math.max((v - (1 - kept) * key[i]) / kept, 0), 1))
  return [...subject, a * kept]
}
