// CPU copy of the smooth mode of the downscale shader (src/effects/downscale.ts),
// used only by the tests. The app never calls it. Change the two together.

import type { Size } from '../pipeline/frame'

interface Pixels extends Size {
  /** Straight-alpha RGBA, like ImageData. */
  readonly data: ArrayLike<number>
}

/**
 * Shrinks an image by averaging. Lay the small image's grid over the big one:
 * every small pixel covers a rectangle of big pixels, and becomes their average.
 *
 * The rectangle's edges usually fall inside a pixel. From 3 pixels to 2, each
 * new pixel covers 1.5 old ones, so the middle one counts for half in both.
 * Without that weighting, some rows and columns would count more than others.
 */
export function averageDown(image: Pixels, to: Size): Uint8ClampedArray {
  const out = new Uint8ClampedArray(to.width * to.height * 4)
  const scaleX = image.width / to.width
  const scaleY = image.height / to.height
  for (let y = 0; y < to.height; y++) {
    for (let x = 0; x < to.width; x++) {
      const [startX, endX] = [x * scaleX, (x + 1) * scaleX]
      const [startY, endY] = [y * scaleY, (y + 1) * scaleY]
      const sum = [0, 0, 0, 0]
      for (let py = Math.floor(startY); py < Math.min(Math.ceil(endY), image.height); py++) {
        for (let px = Math.floor(startX); px < Math.min(Math.ceil(endX), image.width); px++) {
          // How much of this pixel lies inside the rectangle, 0–1.
          const covered =
            (Math.min(px + 1, endX) - Math.max(px, startX)) * (Math.min(py + 1, endY) - Math.max(py, startY))
          const i = (py * image.width + px) * 4
          // Premultiplied: colors count as much as they are visible, so the
          // hidden color of transparent pixels doesn't leak in.
          const weight = covered * image.data[i + 3]
          sum[0] += image.data[i] * weight
          sum[1] += image.data[i + 1] * weight
          sum[2] += image.data[i + 2] * weight
          sum[3] += weight
        }
      }
      const o = (y * to.width + x) * 4
      if (sum[3] > 0) for (let c = 0; c < 3; c++) out[o + c] = sum[c] / sum[3]
      out[o + 3] = sum[3] / (scaleX * scaleY)
    }
  }
  return out
}
