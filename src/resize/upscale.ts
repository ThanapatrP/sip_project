import { MAX_WORKING_SIZE } from '../image/sourceImage'
import type { OutputSize } from '../pipeline/effect'
import type { Size } from '../pipeline/frame'

/**
 * The size after enlarging by `factor`, or by as much as fits in 2048 px. With
 * `wholeOnly` the factor is rounded to a whole number that fits, so every pixel
 * becomes a square of the same size. Never shrinks.
 */
export function upscaledSize({ width, height }: Size, factor: number, wholeOnly: boolean): OutputSize {
  const largest = MAX_WORKING_SIZE / Math.max(width, height)
  const wanted = wholeOnly ? Math.round(factor) : factor
  const applied = Math.max(1, Math.min(wanted, wholeOnly ? Math.floor(largest) : largest))
  return {
    width: Math.round(width * applied),
    height: Math.round(height * applied),
    isLimited: applied < wanted,
  }
}
