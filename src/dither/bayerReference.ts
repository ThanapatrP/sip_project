// CPU copy of the dither shader's per-pixel math, used only by the tests. The
// app never calls it: src/effects/bayerDither.ts draws the image. Tests run without
// a GPU, so they check this version instead. Nothing compares the two
// automatically, so change them together.
//
// Both the nudge and "nearest" happen in OKLab, the same space. Mixing spaces
// (nudge in sRGB, compare in OKLab) breaks at the extremes: OKLab stretches
// dark tones, so a small sRGB nudge on pure black becomes a big jump and
// black areas get specks of the next-darkest color.

import { srgbToOklab } from '../color/oklab'
import type { RGB } from '../color/rgb'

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

/** The shader averages every pixel of a small cell, but at most 6 × 6 of a big one. */
const MAX_SAMPLES = 6

/**
 * The average color and alpha of the cell that pixel (x, y) is in. `data` is
 * straight-alpha RGBA, like ImageData. Dithering this instead of the pixel's
 * own color is what keeps every cell one solid block.
 */
export function averageCell(
  { data, width, height }: { data: ArrayLike<number>; width: number; height: number },
  x: number,
  y: number,
  cellPx: number,
): { rgb: RGB; alpha: number } {
  const startX = Math.floor(x / cellPx) * cellPx
  const startY = Math.floor(y / cellPx) * cellPx
  // The image's edge can cut a cell off.
  const sizeX = Math.min(cellPx, width - startX)
  const sizeY = Math.min(cellPx, height - startY)
  const countX = Math.min(sizeX, MAX_SAMPLES)
  const countY = Math.min(sizeY, MAX_SAMPLES)
  let [r, g, b, a] = [0, 0, 0, 0]
  for (let sy = 0; sy < countY; sy++) {
    for (let sx = 0; sx < countX; sx++) {
      // The middle of each part of the cell. With as many parts as pixels, that is every pixel.
      const px = startX + Math.floor(((sx + 0.5) * sizeX) / countX)
      const py = startY + Math.floor(((sy + 0.5) * sizeY) / countY)
      const i = (py * width + px) * 4
      const alpha = data[i + 3] / 255
      r += (data[i] / 255) * alpha
      g += (data[i + 1] / 255) * alpha
      b += (data[i + 2] / 255) * alpha
      a += alpha
    }
  }
  return { rgb: a > 0 ? [r / a, g / a, b / a] : [0, 0, 0], alpha: a / (countX * countY) }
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
 * The palette index pixel (x, y) gets, where `rgb` is its cell's average color.
 * Same steps as the shader: convert to OKLab → nudge lightness → nearest
 * palette color.
 *
 * Trade-off: the mix follows *perceived* lightness, not physical light. sRGB
 * 50% grey has OKLab lightness ~0.6, so between black and white it gets
 * ~10/16 white pixels; seen from a distance that averages lighter than the
 * original grey. Dithering in linear light would match brightness exactly
 * but looks different. With a palette from the image it hardly matters: with 8
 * colors, the average brightness of two test images changed by at most 1 of 255,
 * and with 2 colors by 7.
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
