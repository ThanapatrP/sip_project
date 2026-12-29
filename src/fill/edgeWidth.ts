import type { Size } from '../pipeline/frame'

/**
 * The `edge` for floodFill(), from a "Soft edges" setting that is relative to the
 * image's shorter side. At least one pixel, so that small images get soft edges too.
 */
export function edgeWidth(softness: number, { width, height }: Size): number {
  return softness === 0 ? 0 : Math.max(1, Math.round(softness * Math.min(width, height)))
}
