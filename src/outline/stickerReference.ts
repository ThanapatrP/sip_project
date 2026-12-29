// CPU copy of the sticker outline shaders (src/effects/stickerOutline.ts), used
// only by the tests. The app never calls it. Change the two together.
//
// The border is every pixel that is close enough to the shape. So each pixel
// needs the distance to the nearest visible pixel. Checking all pixels around
// it would be slow: for a border of 40 px, 81 × 81 = 6561 each. But it can be
// done in two steps that only look along a line:
//
//   1. For each pixel: how far is the nearest visible pixel in the same row?
//   2. For each pixel: look up and down its column. A pixel `dy` rows away
//      knows that the shape is `dx` to the side, so by Pythagoras the shape
//      is √(dx² + dy²) away from here. The smallest one wins.
//
// That is about 81 + 81 pixels, and the distance is still exact.
//
// With only "visible or not", the border would copy every 1 px step of a
// slanted edge. The picture hides those steps with half-transparent pixels, so
// they also tell where in the pixel the edge really is (see edgePosition).
//
// Faint pixels (less than half visible) belong to the shape too, or they would
// stay see-through where the border doesn't reach them. Step 1 looks for them
// separately, because their edge is found in another way.

import type { RGB } from '../color/rgb'
import type { Size } from '../pipeline/frame'

interface Pixels extends Size {
  /** Straight-alpha RGBA, 0–255. */
  readonly data: ArrayLike<number>
}

/** Step 1 stores its distance in one 8-bit value, so this one means "nothing found". */
const NOTHING = 255

/** Fainter pixels than this don't count as part of the shape: leftovers that nobody can see. */
const FAINTEST = 0.05

/** 0–1, and 0 outside the image. */
function alphaAt({ width, height, data }: Pixels, x: number, y: number): number {
  return x >= 0 && y >= 0 && x < width && y < height ? data[(y * width + x) * 4 + 3] / 255 : 0
}

/**
 * How far the shape reaches past the middle of a pixel that is at least half
 * visible, 0–1. The edge is where alpha passes 0.5 on the way to the emptiest neighbor, if it changes
 * evenly in between. For a hard edge that is 0.5: the side of the pixel.
 */
function edgePosition(image: Pixels, x: number, y: number): number {
  const here = alphaAt(image, x, y)
  const emptiest = Math.min(
    alphaAt(image, x - 1, y),
    alphaAt(image, x + 1, y),
    alphaAt(image, x, y - 1),
    alphaAt(image, x, y + 1),
  )
  return emptiest < 0.5 ? (here - 0.5) / (here - emptiest) : 1
}

export interface RowDistances {
  /** To the nearest pixel in the same row that is at least half visible, or NOTHING. */
  readonly distance: Uint8Array
  /** The edgePosition of that pixel, times 255. */
  readonly position: Uint8Array
  /** To the nearest faint pixel in the same row, or NOTHING. */
  readonly faintDistance: Uint8Array
  /** The alpha of that pixel, 0–255. */
  readonly faintAlpha: Uint8Array
}

/** Step 1: for each pixel, the nearest visible ones in its row. */
export function rowDistances(image: Pixels, reach: number): RowDistances {
  const { width, height } = image
  const distance = new Uint8Array(width * height).fill(NOTHING)
  const position = new Uint8Array(width * height)
  const faintDistance = new Uint8Array(width * height).fill(NOTHING)
  const faintAlpha = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const [x, y] = [i % width, Math.floor(i / width)]
    for (let d = 0; d <= reach && distance[i] === NOTHING; d++) {
      const faint = Math.max(...[x - d, x + d].map((px) => alphaAt(image, px, y)).filter((a) => a < 0.5))
      if (faintDistance[i] === NOTHING && faint >= FAINTEST) {
        faintDistance[i] = d
        faintAlpha[i] = Math.round(faint * 255)
      }
      const found = [x - d, x + d].filter((px) => alphaAt(image, px, y) >= 0.5)
      if (found.length === 0) continue
      distance[i] = d
      position[i] = Math.round(Math.max(...found.map((px) => edgePosition(image, px, y))) * 255)
    }
  }
  return { distance, position, faintDistance, faintAlpha }
}

/**
 * Step 2: the distance from the middle of pixel (x, y) to the nearest visible
 * pixel, corrected for where the edge is in that pixel. For hard edges that is
 * just the distance between the two middles. Infinity if nothing is in reach.
 *
 * A faint pixel is covered from its far side up to its alpha: at 0.2, the edge is
 * 0.3 before its middle. So it is never further than 1 from itself, and the
 * border, which is at least 1 thick, always fills it.
 */
export function distanceToShape(rows: RowDistances, { width, height }: Size, x: number, y: number, reach: number) {
  let best = Infinity
  // Further rows can't beat what we have once dy alone is already longer. The
  // correction makes it shorter by half a pixel at most.
  for (let dy = 0; dy <= reach && dy - 0.5 < best; dy++) {
    for (const row of [y - dy, y + dy]) {
      if (row < 0 || row >= height) continue
      const i = row * width + x
      const dx = rows.distance[i]
      if (dx !== NOTHING) best = Math.min(best, Math.hypot(dx, dy) + 0.5 - rows.position[i] / 255)
      const faintDx = rows.faintDistance[i]
      if (faintDx !== NOTHING) best = Math.min(best, Math.hypot(faintDx, dy) + 1 - rows.faintAlpha[i] / 255)
    }
  }
  return best
}

/**
 * Pushes how much of a pixel is covered (0–1) towards 0 or 1, by making the
 * step around 0.5 steeper. Sharpness 0 leaves it as it is, 1 gives only 0 and 1.
 */
export function sharpen(coverage: number, sharpness: number): number {
  if (sharpness === 1) return coverage >= 0.5 ? 1 : 0
  return Math.min(Math.max((coverage - 0.5) / (1 - sharpness) + 0.5, 0), 1)
}

/** The picture on top of its border. Returns RGBA from 0 to 1 for every pixel, in one list. */
export function stickerOutline(image: Pixels, thickness: number, color: RGB, sharpness = 0): number[] {
  const reach = Math.ceil(thickness + 0.5)
  const rows = rowDistances(image, reach)
  const out: number[] = []
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      // The pixel right next to the shape is at distance 1, and is the first of
      // the border. At the outer side, the border covers only part of a pixel.
      const covered = Math.min(Math.max(thickness + 1 - distanceToShape(rows, image, x, y, reach), 0), 1)
      const border = sharpen(covered, sharpness)
      const i = (y * image.width + x) * 4
      const a = sharpen(image.data[i + 3] / 255, sharpness)
      // The picture lies on top, so the border shows only where the picture is see-through.
      const behind = border * (1 - a)
      const alpha = a + behind
      for (let c = 0; c < 3; c++) out.push(alpha > 0 ? ((image.data[i + c] / 255) * a + color[c] * behind) / alpha : 0)
      out.push(alpha)
    }
  }
  return out
}
