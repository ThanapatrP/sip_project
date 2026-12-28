import { MAX_WORKING_SIZE } from '../image/sourceImage'
import type { Size } from '../pipeline/frame'

/** How many pixels each edge moves outward. Negative crops, positive extends. */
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
  /** Whether it was extended less than asked, because of the 2048 px limit. */
  readonly isLimited: boolean
}

/**
 * The part of the image that is left after a crop, or the bigger rectangle
 * around it after an extend. At least 1 px and at most 2048 px on each side.
 */
export function cropArea({ width, height }: Size, { left, right, top, bottom }: EdgeMoves): CropArea {
  const x = moveEdges(width, left, right)
  const y = moveEdges(height, top, bottom)
  return { x: x.start, y: y.start, width: x.length, height: y.length, isLimited: x.isLimited || y.isLimited }
}

/**
 * Moves all four edges by the same number of pixels. If one direction runs into
 * a limit, the other one stops there too, so the border is always even.
 */
export function evenCropArea(size: Size, move: number): CropArea {
  const mostExtend = Math.floor((MAX_WORKING_SIZE - Math.max(size.width, size.height)) / 2)
  const mostCrop = Math.floor((Math.min(size.width, size.height) - 1) / 2)
  const allowed = Math.max(-mostCrop, Math.min(move, mostExtend))
  const area = cropArea(size, { left: allowed, right: allowed, top: allowed, bottom: allowed })
  return { ...area, isLimited: move > mostExtend }
}

/** One direction: moves the start and end of a line of `length` pixels. */
function moveEdges(length: number, start: number, end: number) {
  // Crops first, keeping at least 1 pixel.
  const cropStart = Math.min(Math.max(-start, 0), length - 1)
  const cropEnd = Math.min(Math.max(-end, 0), length - 1 - cropStart)
  const kept = length - cropStart - cropEnd

  // Then extends. If both sides together don't fit, both get smaller by the
  // same factor.
  let addStart = Math.max(start, 0)
  let addEnd = Math.max(end, 0)
  const room = MAX_WORKING_SIZE - kept
  const isLimited = addStart + addEnd > room
  if (isLimited) {
    addStart = Math.floor((addStart * room) / (addStart + addEnd))
    addEnd = end > 0 ? room - addStart : 0
  }
  // || 0 turns the -0 that comes out of "0 - 0" into a plain 0.
  return { start: cropStart - addStart || 0, length: kept + addStart + addEnd, isLimited }
}
