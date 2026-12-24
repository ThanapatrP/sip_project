// Ordered (Bayer) dithering, the CPU reference. The shader in
// src/gl/glsl/bayer.ts does the same per pixel; these functions exist so the
// math can be tested, and so the shader's matrix comes from tested code.
//
// The idea: reducing an image to a few colors makes smooth areas snap into
// flat bands. Dithering trades those bands for a *pattern* of palette colors
// that the eye averages back into the in-between tone. Ordered dithering
// decides the pattern with a fixed grid of thresholds: each pixel nudges its
// lightness up or down by its grid value, and only then snaps to the nearest
// palette color. Neighbors get very different nudges, so a tone halfway
// between two palette colors becomes an even mix of both.
//
// Both the nudge and "nearest" happen in OKLab, the same space. Mixing spaces
// (nudge in sRGB, compare in OKLab) breaks at the extremes: OKLab stretches
// dark tones, so a small sRGB nudge on pure black becomes a big jump and
// black areas get specks of the next-darkest color.

import { srgbToOklab } from '../color/oklab'
import type { RGB } from '../color/rgb'

/**
 * The n × n Bayer matrix (n = 1, 2, 4, 8, …), row by row: values 0 … n²−1.
 *
 * Built recursively, each size from the one half its size:
 *     M(2n) = | 4·M     4·M + 2 |
 *             | 4·M + 3 4·M + 1 |
 * Starting from M(1) = [0] that gives M(2) = [0 2; 3 1]. The recursion
 * places each new threshold as far as possible from the earlier ones, so at
 * any tone the "on" pixels are spread out evenly instead of clumping.
 */
export function bayerMatrix(n: number): number[] {
  if (n < 1 || (n & (n - 1)) !== 0) throw new Error(`Bayer size must be a power of 2, got ${n}`)
  let m = [0]
  for (let size = 1; size < n; size *= 2) {
    const next = new Array<number>(4 * size * size)
    const big = size * 2
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = 4 * m[y * size + x]
        next[y * big + x] = v // top left
        next[y * big + x + size] = v + 2 // top right
        next[(y + size) * big + x] = v + 3 // bottom left
        next[(y + size) * big + x + size] = v + 1 // bottom right
      }
    }
    m = next
  }
  return m
}

/**
 * The matrix as nudges between −0.5 and +0.5, centered on 0 so the image
 * doesn't get lighter or darker on average: (value + 0.5) / n² − 0.5.
 */
export function bayerThresholds(n: number): number[] {
  return bayerMatrix(n).map((v) => (v + 0.5) / (n * n) - 0.5)
}

export interface DitherOptions {
  /** Matrix size: 2, 4 or 8. */
  size: number
  /**
   * How far the nudge reaches, in OKLab lightness (0 black … 1 white).
   * 0 = no dithering, just nearest color. A palette color stays exactly
   * itself while this is below the lightness gap to its neighbors.
   */
  strength: number
  /** Size of one matrix cell in pixels (≥ 1). The pattern is anchored to the image's top-left. */
  cellPx: number
}

/** Index of the palette color nearest to `oklab`, by squared distance in OKLab. */
export function nearestIndex(oklab: RGB, paletteOklab: readonly RGB[]): number {
  let best = 0
  let bestDist = Infinity
  paletteOklab.forEach((p, i) => {
    const d = (oklab[0] - p[0]) ** 2 + (oklab[1] - p[1]) ** 2 + (oklab[2] - p[2]) ** 2
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  })
  return best
}

/**
 * The palette index pixel (x, y) gets. Same steps as the shader:
 * convert to OKLab → nudge lightness → nearest palette color.
 *
 * Trade-off: the mix follows *perceived* lightness, not physical light. sRGB
 * 50% grey has OKLab lightness ~0.6, so between black and white it gets
 * ~10/16 white pixels; seen from a distance that averages lighter than the
 * original grey. Dithering in linear light would match brightness exactly
 * but looks different. Revisit in task 3.8.
 */
export function ditherPixel(
  rgb: RGB,
  x: number,
  y: number,
  paletteOklab: readonly RGB[],
  thresholds: readonly number[],
  { size, strength, cellPx }: DitherOptions,
): number {
  const cx = Math.floor(x / cellPx) % size
  const cy = Math.floor(y / cellPx) % size
  const t = thresholds[cy * size + cx] * strength
  const [L, a, b] = srgbToOklab(rgb)
  return nearestIndex([L + t, a, b], paletteOklab)
}
