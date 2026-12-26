import type { Size } from '../pipeline/frame'

/**
 * The size after a downscale to `shorterSide` pixels on the shorter side,
 * keeping the aspect ratio. An image that is already smaller keeps its size.
 */
export function downscaledSize({ width, height }: Size, shorterSide: number): Size {
  const scale = Math.min(1, shorterSide / Math.min(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}
