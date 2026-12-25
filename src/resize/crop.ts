import { MAX_WORKING_SIZE } from '../image/sourceImage'
import type { Size } from '../pipeline/frame'

/** How far each edge moves outward, as a fraction of the image's shorter side. Negative crops, positive extends. */
export interface EdgeMoves {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

/** A rectangle on the old image, in its pixels. It can stick out on any side. */
export interface CropArea extends Size {
  readonly x: number
  readonly y: number
}

/**
 * The part of the image that is left after a crop, or the bigger rectangle
 * around it after an extend. At least 1 px and at most 2048 px on each side.
 */
export function cropArea({ width, height }: Size, { left, right, top, bottom }: EdgeMoves): CropArea {
  // One unit for all four sides, so the same value everywhere gives an even border.
  const unit = Math.min(width, height)
  const [x, newWidth] = moveEdges(width, Math.round(left * unit), Math.round(right * unit))
  const [y, newHeight] = moveEdges(height, Math.round(top * unit), Math.round(bottom * unit))
  return { x, y, width: newWidth, height: newHeight }
}

/** One direction: moves the start and end of a line of `length` pixels. Returns the new start and length. */
function moveEdges(length: number, start: number, end: number): [start: number, length: number] {
  // Crops first, keeping at least 1 pixel.
  const cropStart = Math.min(Math.max(-start, 0), length - 1)
  const cropEnd = Math.min(Math.max(-end, 0), length - 1 - cropStart)
  const kept = length - cropStart - cropEnd

  // Then extends. If both sides together don't fit, both get smaller by the
  // same factor, so an even border stays even.
  let addStart = Math.max(start, 0)
  let addEnd = Math.max(end, 0)
  const room = MAX_WORKING_SIZE - kept
  if (addStart + addEnd > room) {
    addStart = Math.floor((addStart * room) / (addStart + addEnd))
    addEnd = end > 0 ? room - addStart : 0
  }
  // || 0 turns the -0 that comes out of "0 - 0" into a plain 0.
  return [cropStart - addStart || 0, kept + addStart + addEnd]
}
