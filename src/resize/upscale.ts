import { MAX_WORKING_SIZE } from '../image/sourceImage'
import type { Size } from '../pipeline/frame'

/**
 * The size after enlarging by `factor`, or by as much as fits in 2048 px. With
 * `wholeOnly` the factor is rounded to a whole number that fits, so every pixel
 * becomes a square of the same size. Never shrinks.
 */
export function upscaledSize({ width, height }: Size, factor: number, wholeOnly: boolean): Size {
  const largest = MAX_WORKING_SIZE / Math.max(width, height)
  const wanted = wholeOnly ? Math.min(Math.round(factor), Math.floor(largest)) : Math.min(factor, largest)
  const applied = Math.max(1, wanted)
  return { width: Math.round(width * applied), height: Math.round(height * applied) }
}
