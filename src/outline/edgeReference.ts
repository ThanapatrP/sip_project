// CPU copy of the edge lines shaders (src/effects/edgeLines.ts), used only by
// the tests. The app never calls it. Change the two together.
//
// Three steps: blur a little, find edges, draw lines there. An edge is a place
// where the image changes quickly. To measure how quickly, subtract the pixel
// on the left from the one on the right, and the one above from the one below.
// Those two differences are the sides of a right triangle, and its long side
// is the strength of the edge, whatever direction the edge runs in.

import type { RGB } from '../color/rgb'
import type { Size } from '../pipeline/frame'

interface Pixels extends Size {
  /** RGBA, 0–255. */
  readonly data: ArrayLike<number>
}

export interface EdgeOptions {
  /** How far the blur reaches, in pixels (the sigma of the bell curve). 0 = no blur. */
  sigma: number
  /** Distance between the compared pixels and the middle. Lines get about twice as wide. */
  spacing: number
  /** How strong an edge must be to get a line. 1 = from black to white. */
  threshold: number
  color: RGB
  /** What the lines are drawn on. null = the picture. */
  background: RGB | null
}

/** Multiplies the colors by their alpha, so the hidden color of transparent pixels counts for nothing. */
function premultiply({ width, height, data }: Pixels): Pixels {
  const out = Array.from(data, (v, i) => (i % 4 === 3 ? v : (v * data[i - (i % 4) + 3]) / 255))
  return { width, height, data: out }
}

/** The pixel at (x, y), or the nearest one inside the image, as RGBA from 0 to 1. */
function at({ width, height, data }: Pixels, x: number, y: number): number[] {
  const cx = Math.min(Math.max(x, 0), width - 1)
  const cy = Math.min(Math.max(y, 0), height - 1)
  const i = (cy * width + cx) * 4
  return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, data[i + 3] / 255]
}

/**
 * Blurs in one direction: every pixel becomes an average of its neighbors, in
 * which near ones count more, following a bell curve (a Gaussian).
 *
 * Doing the rows first and then the columns gives the same result as using the
 * whole square around each pixel at once, with far less work: for a reach of 10
 * pixels, 21 + 21 instead of 21 × 21 = 441.
 */
export function blurOneWay(image: Pixels, sigma: number, dx: number, dy: number): Pixels {
  const { width, height } = image
  const reach = Math.ceil(sigma * 2.5)
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0]
      let total = 0
      for (let i = -reach; i <= reach; i++) {
        const weight = Math.exp((-0.5 * i * i) / Math.max(sigma * sigma, 1e-6))
        at(image, x + i * dx, y + i * dy).forEach((v, c) => (sum[c] += v * weight))
        total += weight
      }
      sum.forEach((v, c) => (data[(y * width + x) * 4 + c] = (v / total) * 255))
    }
  }
  return { width, height, data }
}

/**
 * How strong the edge at (x, y) is: 0 in a flat area, 1 on a straight edge
 * between black and white. This is the Sobel operator. It compares three pairs
 * of pixels in each direction, and the middle pair counts double:
 *
 *   -1  0  1        -1 -2 -1
 *   -2  0  2         0  0  0
 *   -1  0  1         1  2  1
 *
 * It looks at red, green, blue and alpha separately, and the strongest one
 * decides. So it also finds edges between two colors that are equally light,
 * and the outline of a cut-out.
 */
export function edgeStrength(image: Pixels, x: number, y: number, spacing: number): number {
  const p = (dx: number, dy: number) => at(image, x + dx * spacing, y + dy * spacing)
  const [topLeft, top, topRight] = [p(-1, -1), p(0, -1), p(1, -1)]
  const [left, right] = [p(-1, 0), p(1, 0)]
  const [bottomLeft, bottom, bottomRight] = [p(-1, 1), p(0, 1), p(1, 1)]
  const strengths = [0, 1, 2, 3].map((c) => {
    const gx = topRight[c] + 2 * right[c] + bottomRight[c] - (topLeft[c] + 2 * left[c] + bottomLeft[c])
    const gy = bottomLeft[c] + 2 * bottom[c] + bottomRight[c] - (topLeft[c] + 2 * top[c] + topRight[c])
    return Math.hypot(gx, gy) / 4 // the weights on each side add up to 4
  })
  return Math.max(...strengths)
}

/** 0 below `from`, 1 above `to`, and a smooth curve in between. The same as in GLSL. */
function smoothstep(from: number, to: number, v: number): number {
  const t = Math.min(Math.max((v - from) / (to - from), 0), 1)
  return t * t * (3 - 2 * t)
}

/** Draws lines on `picture` where `edgesOf` has edges. Returns RGBA from 0 to 1 for every pixel, in one list. */
export function edgeLines(picture: Pixels, edgesOf: Pixels, options: EdgeOptions): number[] {
  const { sigma, spacing, threshold, color, background } = options
  const blurred = blurOneWay(blurOneWay(premultiply(edgesOf), sigma, 1, 0), sigma, 0, 1)
  const out: number[] = []
  for (let y = 0; y < picture.height; y++) {
    for (let x = 0; x < picture.width; x++) {
      // Not a hard yes or no: around the threshold a line fades in, which smooths its sides.
      const line = smoothstep(threshold * 0.75, threshold * 1.25, edgeStrength(blurred, x, y, spacing))
      const [r, g, b, a] = at(picture, x, y)
      const under = background ?? [r, g, b]
      out.push(...under.map((v, c) => v + (color[c] - v) * line), a)
    }
  }
  return out
}
