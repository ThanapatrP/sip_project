// Replaces the area around chosen points, like the bucket tool of a paint
// program. Used by the Replace colors effect.
//
// A shader can't do this: whether a pixel belongs to the area depends on
// whether there is a path of similar pixels from the point to it, so every
// pixel depends on its neighbors. That is also what makes it more careful than
// Chroma key: a green reflection on a shirt has the color of the green screen,
// but no such path leads to it.
//
//  1. Fill: start at the point, and keep stepping to neighbors (left, right, up,
//     down) whose color is close enough to the color *at the point*. Comparing
//     with the neighbor instead would let it creep along any smooth shading.
//  2. Soft edges: the pixels right along the area are a mix of background and
//     subject. Work out how much of each, and take only the background out.

import { srgbToLinear } from '../color/oklab'
import type { RGB } from '../color/rgb'
import type { ImageSample } from '../pipeline/effect'

export interface FillOptions {
  /** Whole pixels. Points outside the image are skipped. */
  points: readonly { readonly x: number; readonly y: number }[]
  /** OKLab distance (black to white is 1) up to which a color counts as the same. */
  tolerance: number
  /** How many pixels along the area can be a mix. 0: hard edges. */
  edge: number
  /** What to put there. null: nothing, so it becomes transparent. */
  color: RGB | null
}

/** Returns a new image, sRGB with straight alpha like the input. */
export function floodFill({ width, height, data }: ImageSample, options: FillOptions): Uint8ClampedArray<ArrayBuffer> {
  const output = new Uint8ClampedArray(data)
  const filled = fillArea(width, height, data, options)
  if (!filled) return output

  const { color, edge } = options
  const [r, g, b, a] = color ? [...color.map((v) => v * 255), 255] : [0, 0, 0, 0]
  for (let i = 0; i < filled.length; i++) {
    if (!filled[i]) continue
    output[i * 4] = r
    output[i * 4 + 1] = g
    output[i * 4 + 2] = b
    output[i * 4 + 3] = a
  }
  if (edge > 0) softenEdges(width, height, data, filled, edge, color, output)
  return output
}

/** 1 for every pixel to replace. null if there are none. */
function fillArea(width: number, height: number, data: Uint8ClampedArray, { points, tolerance }: FillOptions) {
  const filled = new Uint8Array(width * height)
  // The number of the last point that looked at this pixel, so that none looks twice.
  const seen = new Uint16Array(width * height)
  // Pixels whose neighbors still have to be looked at. Each gets in at most once per point.
  const todo = new Int32Array(width * height)
  let isEmpty = true

  points.forEach(({ x, y }, index) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const mark = index + 1
    const start = y * width + x
    const isSimilar = similarTo(data, start, tolerance)
    let count = 0
    const visit = (i: number) => {
      if (seen[i] === mark) return
      seen[i] = mark
      if (!isSimilar(i)) return
      filled[i] = 1
      todo[count++] = i
    }
    visit(start)
    isEmpty = false
    while (count > 0) {
      const i = todo[--count]
      const column = i % width
      if (column > 0) visit(i - 1)
      if (column < width - 1) visit(i + 1)
      if (i >= width) visit(i - width)
      if (i < filled.length - width) visit(i + width)
    }
  })
  return isEmpty ? null : filled
}

/** srgbToLinear() for each of the 256 values a channel can have. The power in it is slow. */
const LINEAR = Float64Array.from({ length: 256 }, (_, v) => srgbToLinear(v / 255))

const CACHE_BITS = 16
const CACHE_SIZE = 1 << CACHE_BITS

/** A test for whether a pixel looks like pixel `start`: srgbToOklab() and a distance, without making arrays. */
function similarTo(data: Uint8ClampedArray, start: number, tolerance: number): (i: number) => boolean {
  let L = 0
  let A = 0
  let B = 0
  const toOklab = (o: number) => {
    const r = LINEAR[data[o]]
    const g = LINEAR[data[o + 1]]
    const b = LINEAR[data[o + 2]]
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
    A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  }
  toOklab(start * 4)
  const [startL, startA, startB, startAlpha] = [L, A, B, data[start * 4 + 3]]
  const limit = tolerance * tolerance

  // Backgrounds repeat the same few thousand colors, so remembering the answers
  // is much faster than working them out for millions of pixels. Every color has
  // one fixed place here, and a newer color with the same place replaces it.
  const known = new Uint32Array(CACHE_SIZE) // the color and alpha, 0 for none yet
  const answers = new Uint8Array(CACHE_SIZE)

  return (i) => {
    const o = i * 4
    const alpha = data[o + 3]
    // Transparent pixels have a color too, but nobody can see it.
    if (alpha === 0) return startAlpha === 0 || startAlpha / 255 <= tolerance
    const color = ((data[o] << 24) | (data[o + 1] << 16) | (data[o + 2] << 8) | alpha) >>> 0
    const place = Math.imul(color, 0x9e3779b1) >>> (32 - CACHE_BITS)
    if (known[place] !== color) {
      toOklab(o)
      const dAlpha = (alpha - startAlpha) / 255
      const distance = (L - startL) ** 2 + (A - startA) ** 2 + (B - startB) ** 2 + dAlpha * dAlpha
      known[place] = color
      answers[place] = distance <= limit ? 1 : 0
    }
    return answers[place] === 1
  }
}

/**
 * Finds the pixels up to `edge` steps from the area, and how much of each is
 * subject. If K is the background's color next to it, and F the subject's a bit
 * further in, a mix lies on the straight line from K to F, and how far along it
 * lies is the share of the subject.
 */
function softenEdges(
  width: number,
  height: number,
  data: Uint8ClampedArray,
  filled: Uint8Array,
  edge: number,
  color: RGB | null,
  output: Uint8ClampedArray,
) {
  // Walk away from the area, one step at a time. Each pixel remembers the filled pixel it was reached from.
  const depth = new Uint8Array(filled.length) // 0: not reached
  const band: number[] = []
  const origins: number[] = []
  const reach = (i: number, origin: number, step: number) => {
    if (filled[i] || depth[i]) return
    depth[i] = step
    band.push(i)
    origins.push(origin)
  }
  const reachNeighbors = (i: number, origin: number, step: number) => {
    const column = i % width
    if (column > 0) reach(i - 1, origin, step)
    if (column < width - 1) reach(i + 1, origin, step)
    if (i >= width) reach(i - width, origin, step)
    if (i < filled.length - width) reach(i + width, origin, step)
  }
  for (let i = 0; i < filled.length; i++) if (filled[i]) reachNeighbors(i, i, 1)
  for (let n = 0; n < band.length; n++) if (depth[band[n]] < edge) reachNeighbors(band[n], origins[n], depth[band[n]] + 1)

  for (let n = 0; n < band.length; n++) {
    const p = band[n] * 4
    const k = origins[n] * 4
    const f = subjectNear(width, height, data, filled, depth, band[n], origins[n], edge) * 4

    let along = 0
    let length = 0
    for (let c = 0; c < 3; c++) {
      along += (data[p + c] - data[k + c]) * (data[f + c] - data[k + c])
      length += (data[f + c] - data[k + c]) ** 2
    }
    if (length === 0) continue
    const share = Math.min(Math.max(along / length, 0), 1)
    // Far off the line it is no mix but a color of its own, like a dark outline. Keep those.
    let off = 0
    for (let c = 0; c < 3; c++) off += (data[p + c] - data[k + c] - share * (data[f + c] - data[k + c])) ** 2
    const kept = share + (1 - share) * Math.min(1, (4 * off) / length)
    if (kept >= 1) continue

    const alpha = (data[p + 3] / 255) * kept
    const newAlpha = color ? alpha + 1 - kept : alpha
    for (let c = 0; c < 3; c++) {
      const subject = kept > 0 ? Math.min(Math.max((data[p + c] - (1 - kept) * data[k + c]) / kept, 0), 255) : 0
      output[p + c] = color ? (subject * alpha + color[c] * 255 * (1 - kept)) / newAlpha : subject
    }
    output[p + 3] = newAlpha * 255
  }
}

/**
 * A pixel close to `i` that is all subject: the nearest one beyond the edge. In
 * thin parts such as hair there is none, so there it is the one that differs
 * most from the background.
 */
function subjectNear(
  width: number,
  height: number,
  data: Uint8ClampedArray,
  filled: Uint8Array,
  depth: Uint8Array,
  i: number,
  background: number,
  edge: number,
): number {
  const x = i % width
  const y = (i - x) / width
  const size = edge + 1
  let nearest = -1
  let nearestDistance = Infinity
  let farthest = i
  let farthestDifference = -1
  for (let v = Math.max(0, y - size); v <= Math.min(height - 1, y + size); v++) {
    for (let u = Math.max(0, x - size); u <= Math.min(width - 1, x + size); u++) {
      const j = v * width + u
      if (filled[j]) continue
      if (depth[j] === 0) {
        const distance = (u - x) ** 2 + (v - y) ** 2
        if (distance < nearestDistance) [nearest, nearestDistance] = [j, distance]
      } else if (nearest < 0) {
        let difference = 0
        for (let c = 0; c < 3; c++) difference += (data[j * 4 + c] - data[background * 4 + c]) ** 2
        if (difference > farthestDifference) [farthest, farthestDifference] = [j, difference]
      }
    }
  }
  return nearest >= 0 ? nearest : farthest
}
