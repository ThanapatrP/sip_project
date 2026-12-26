// Finds the main colors of an image with k-means.
//
// Every pixel is a point in a space where colors that look alike lie close
// together (OKLab). k-means looks for the middles of the groups in there:
//
//   1. Put a center on some of the colors.
//   2. Every color joins its nearest center.
//   3. Every center moves to the average of the colors that joined it.
//   4. Repeat 2 and 3 until no color changes sides.
//
// Each round makes the total distance between colors and centers smaller, so it
// always comes to rest. But it can rest in a spot that isn't the best one,
// depending on where it started (see startingCenters).

import type { ImageSample } from '../pipeline/effect'
import { oklabToSrgb, srgbToOklab } from './oklab'
import type { Palette } from './palettes'
import type { RGB } from './rgb'

/** Enough for the centers to come to rest, or to move so little that nobody sees it. */
const MAX_ROUNDS = 30

/** Images with more different colors than this get theirs grouped: 32 steps per channel instead of 256. */
const MAX_EXACT_COLORS = 1024

/** How many colors to try for every starting point. */
const CANDIDATES = 12

/** The different colors of an image: where each one is in OKLab, and how many pixels have it. */
interface ColorCounts {
  /** L, a, b of the first color, then of the second, and so on. */
  readonly lab: Float64Array
  /** Half-transparent pixels count half. */
  readonly weight: Float64Array
}

/**
 * The `count` main colors of an image, from dark to light. Fewer if the image
 * doesn't have that many; those are then exactly the colors it has.
 *
 * The same image always gives the same colors: nothing in here is random.
 */
export function mainColors(image: ImageSample, count: number): Palette {
  const colors = countColors(image)
  // Nothing visible at all. A palette needs at least one color.
  if (colors.weight.length === 0) return [[0, 0, 0]]

  const centers = startingCenters(colors, count)
  const nearest = new Int32Array(colors.weight.length).fill(-1)
  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (!joinNearest(colors, centers, nearest)) break
    moveToAverage(colors, centers, nearest)
  }

  return centers
    .sort((a, b) => a[0] - b[0])
    .map((lab) => oklabToSrgb(lab as unknown as RGB))
    // Whole 8-bit values, the same as in the texture the palette is drawn into.
    .map((rgb) => rgb.map((v) => Math.round(v * 255) / 255) as unknown as RGB)
}

function countColors({ data }: ImageSample): ColorCounts {
  // One number per color as the key: 0xRRGGBB.
  const weights = new Map<number, number>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
    weights.set(key, (weights.get(key) ?? 0) + data[i + 3] / 255)
  }

  // A photo has thousands of colors that differ by almost nothing. Grouping
  // those makes the rest about 4 times faster, and hardly changes the result.
  // Each group counts as the average of its colors.
  const groupOf = weights.size > MAX_EXACT_COLORS ? (key: number) => key & 0xf8f8f8 : (key: number) => key
  const groups = new Map<number, [L: number, a: number, b: number, weight: number]>()
  for (const [key, weight] of weights) {
    const [L, a, b] = srgbToOklab([(key >> 16) / 255, ((key >> 8) & 255) / 255, (key & 255) / 255])
    const sum = groups.get(groupOf(key)) ?? [0, 0, 0, 0]
    groups.set(groupOf(key), [sum[0] + L * weight, sum[1] + a * weight, sum[2] + b * weight, sum[3] + weight])
  }
  const sums = [...groups.values()]
  return {
    lab: Float64Array.from(sums.flatMap(([L, a, b, weight]) => [L / weight, a / weight, b / weight])),
    weight: Float64Array.from(sums, ([, , , weight]) => weight),
  }
}

/** The squared distance from color `i` to a center. Same order as the distance, without the square root. */
function squaredDistance(lab: Float64Array, i: number, center: readonly number[]): number {
  const dL = lab[i * 3] - center[0]
  const da = lab[i * 3 + 1] - center[1]
  const db = lab[i * 3 + 2] - center[2]
  return dL * dL + da * da + db * db
}

/**
 * Starts on the most common color, then keeps adding the one that helps most.
 *
 * With random starting points, two of them could land in the same group while
 * another group gets none, and k-means can't always repair that. Always adding
 * the color that is furthest away isn't good either: that is often one odd
 * pixel. So this tries several colors, and keeps the one that leaves the whole
 * image closest to a center.
 *
 * The candidates come from the parts of the image that are served worst so far:
 * line up all colors, each as wide as its weight × squared distance, and take
 * the ones at regular steps along that line. (The usual k-means++ throws darts
 * at the same line. Regular steps do the same job without the luck.)
 */
function startingCenters({ lab, weight }: ColorCounts, count: number): number[][] {
  const at = (i: number) => [lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]]
  const centers = [at(weight.indexOf(weight.reduce((a, b) => Math.max(a, b))))]
  let distance = Float64Array.from(weight, (_, i) => squaredDistance(lab, i, centers[0]))
  while (centers.length < count) {
    const total = distance.reduce((sum, d, i) => sum + d * weight[i], 0)
    if (total === 0) break // every color is a center already

    let best = { center: centers[0], distance, total: Infinity }
    let position = 0
    let candidate = 0
    for (let i = 0; i < weight.length && candidate < CANDIDATES; i++) {
      position += distance[i] * weight[i]
      if (position < ((candidate + 0.5) / CANDIDATES) * total) continue
      // One wide color can cover several steps. It is only one candidate.
      while (candidate < CANDIDATES && position >= ((candidate + 0.5) / CANDIDATES) * total) candidate++
      const center = at(i)
      const next = distance.map((d, n) => Math.min(d, squaredDistance(lab, n, center)))
      const nextTotal = next.reduce((sum, d, n) => sum + d * weight[n], 0)
      if (nextTotal < best.total) best = { center, distance: next, total: nextTotal }
    }
    centers.push(best.center)
    distance = best.distance
  }
  return centers
}

/** Step 2. Returns whether any color changed sides. */
function joinNearest({ lab, weight }: ColorCounts, centers: readonly number[][], nearest: Int32Array): boolean {
  let hasChanged = false
  for (let i = 0; i < weight.length; i++) {
    let best = 0
    let bestDistance = Infinity
    for (let c = 0; c < centers.length; c++) {
      const d = squaredDistance(lab, i, centers[c])
      if (d < bestDistance) {
        bestDistance = d
        best = c
      }
    }
    if (nearest[i] !== best) hasChanged = true
    nearest[i] = best
  }
  return hasChanged
}

/** Step 3. A center that no color joined stays where it is. */
function moveToAverage({ lab, weight }: ColorCounts, centers: number[][], nearest: Int32Array) {
  const sums = centers.map(() => [0, 0, 0, 0])
  for (let i = 0; i < weight.length; i++) {
    const sum = sums[nearest[i]]
    for (let k = 0; k < 3; k++) sum[k] += lab[i * 3 + k] * weight[i]
    sum[3] += weight[i]
  }
  sums.forEach((sum, c) => {
    if (sum[3] > 0) centers[c] = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]]
  })
}
