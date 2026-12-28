import { mainColors } from '../color/mainColors'
import { srgbToOklab } from '../color/oklab'
import type { RGB } from '../color/rgb'
import type { ImageSample } from '../pipeline/effect'

/** How much of the image counts as its border, on each side. */
const BORDER = 0.04

/** Enough to tell the background from a subject that touches the border. */
const GROUPS = 4

/**
 * The most common color along the border of an image, which is nearly always
 * the background. null if the border is fully transparent: then the background
 * is gone already.
 *
 * It groups the border's pixels into a few main colors and takes the biggest
 * group. The average of all of them would be no good: for a green background
 * with a red shoulder in one corner, that is a brown that isn't in the image.
 */
export function borderColor({ width, height, data }: ImageSample): RGB | null {
  const size = Math.max(1, Math.round(Math.min(width, height) * BORDER))
  const pixels: number[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const isBorder = x < size || y < size || x >= width - size || y >= height - size
      const i = (y * width + x) * 4
      if (isBorder && data[i + 3] > 0) pixels.push(data[i], data[i + 1], data[i + 2], data[i + 3])
    }
  }
  if (pixels.length === 0) return null

  const colors = mainColors({ width: pixels.length / 4, height: 1, data: Uint8ClampedArray.from(pixels) }, GROUPS)
  const labs = colors.map(srgbToOklab)
  const counts = colors.map(() => 0)
  for (let i = 0; i < pixels.length; i += 4) {
    const lab = srgbToOklab([pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255])
    const distances = labs.map((c) => Math.hypot(c[0] - lab[0], c[1] - lab[1], c[2] - lab[2]))
    counts[distances.indexOf(Math.min(...distances))] += pixels[i + 3] / 255
  }
  return colors[counts.indexOf(Math.max(...counts))]
}
