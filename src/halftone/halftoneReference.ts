// CPU copy of the halftone shader (src/effects/halftone.ts), used only by the
// tests. The app never calls it. Change the two together.
//
// The idea: a printer has one ink and can't print grey. It prints a grid of
// dots instead, big ones for dark areas and small ones for light areas, and
// from a distance your eye mixes ink and paper into grey.
//
// It is close to Bayer dithering. There, each pixel of a small matrix has a
// threshold, and gets ink if the image is darker than that. Here the
// thresholds are a formula instead of a matrix: low in the middle of a cell,
// higher towards its corners. So the darker the cell, the further the ink
// reaches from the middle.

import type { RGB } from '../color/rgb'
import type { Size } from '../pipeline/frame'

export type DotShape = 'circle' | 'square' | 'diamond' | 'line'

export interface HalftoneOptions {
  /** Width of one grid cell, in pixels. */
  cellPx: number
  /** How far the grid is turned, counterclockwise. */
  degrees: number
  shape: DotShape
  /** null = every dot takes its color from the image. */
  ink: RGB | null
  paper: RGB
}

interface Pixels extends Size {
  /** Straight-alpha RGBA, like ImageData. */
  readonly data: ArrayLike<number>
}

type Point = readonly [number, number]

/** Every pixel is tested at 4 × 4 points, so the edges of the dots come out smooth. */
const POINTS = 4
/** A cell's color is the average of at most 6 × 6 points. */
const MAX_SAMPLES = 6

/**
 * The threshold at a point of the cell, with (0, 0) in the middle and the sides
 * at ±0.5: how much of the cell is closer to the middle than this point, 0–1.
 *
 * "How much" and not "how far" is what makes the greys right: comparing it with
 * an amount of 0.3 always inks 30% of the cell, for every shape. What "closer"
 * means is what gives each shape its form.
 */
export function threshold(shape: DotShape, [px, py]: Point): number {
  const x = Math.abs(px)
  const y = Math.abs(py)
  switch (shape) {
    case 'square': {
      const side = 2 * Math.max(x, y)
      return side * side
    }
    case 'diamond': {
      // At 0.5 the diamond touches all four sides and covers half the cell.
      // After that it is easier to subtract the four corners that are left.
      const d = x + y
      return d < 0.5 ? 2 * d * d : 1 - 2 * (1 - d) * (1 - d)
    }
    case 'line':
      return 2 * y
    case 'circle': {
      const r2 = x * x + y * y
      const area = Math.PI * r2
      if (r2 <= 0.25) return area
      // Wider than the cell: subtract the four slices that stick out.
      return area - 4 * (r2 * Math.acos(0.5 / Math.sqrt(r2)) - 0.5 * Math.sqrt(r2 - 0.25))
    }
  }
}

/** How much of a cell to ink (0–1) and with which color, for a cell of color `c`. */
export function dotFor(c: RGB, ink: RGB | null, paper: RGB): { amount: number; color: RGB } {
  if (ink) {
    // The darker the image, the more ink. Light ink on dark paper is the other
    // way around: there the ink is what makes it light.
    const amount = luma(ink) > luma(paper) ? luma(c) : 1 - luma(c)
    return { amount, color: ink }
  }
  // The smallest dot that still gives the right color together with the paper
  // around it. For each channel: how far it is from the paper's value, compared
  // to the furthest any ink could take it. The channel that needs the most ink
  // decides. The dot's color is then what is needed to end up at `c`:
  //   amount × dot + (1 − amount) × paper = c
  const amount = Math.max(
    ...c.map((v, i) => {
      const furthest = v < paper[i] ? paper[i] : 1 - paper[i]
      return Math.abs(v - paper[i]) / Math.max(furthest, 1e-4)
    }),
  )
  const color = c.map((v, i) => paper[i] + (v - paper[i]) / Math.max(amount, 1e-4))
  return { amount, color: color as unknown as RGB }
}

/** How light a color looks, 0–1. Eyes are most sensitive to green, least to blue. */
function luma([r, g, b]: RGB): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The output color of pixel (x, y), as RGBA from 0 to 1. */
export function halftonePixel(image: Pixels, x: number, y: number, options: HalftoneOptions) {
  const { cellPx, degrees, shape, ink, paper } = options
  const angle = (degrees * Math.PI) / 180
  // The direction of the grid's rows. Minus, because y points down.
  const [ax, ay] = [Math.cos(angle), -Math.sin(angle)]
  // The grid turns around the middle of the image, or a hair next to it. Exactly
  // in the middle, points often fall right between two pixels or two cells, and
  // then rounding decides which one it is.
  const [midX, midY] = [image.width / 2 + 0.0137, image.height / 2 + 0.0071]
  const toGrid = (ix: number, iy: number): Point => {
    const [dx, dy] = [ix - midX, iy - midY]
    return [(dx * ax + dy * ay) / cellPx, (dy * ax - dx * ay) / cellPx]
  }
  const toImage = ([gx, gy]: Point): Point => [
    midX + (gx * ax - gy * ay) * cellPx,
    midY + (gx * ay + gy * ax) * cellPx,
  ]

  /** The average color of the cell around `middle`, or null if it is fully transparent. */
  const cellColor = (middle: Point): RGB | null => {
    const count = Math.min(Math.max(Math.ceil(cellPx), 1), MAX_SAMPLES)
    const sum = [0, 0, 0, 0]
    for (let sy = 0; sy < count; sy++) {
      for (let sx = 0; sx < count; sx++) {
        const p = toImage([middle[0] + (sx + 0.5) / count - 0.5, middle[1] + (sy + 0.5) / count - 0.5])
        const px = Math.min(Math.max(Math.floor(p[0]), 0), image.width - 1)
        const py = Math.min(Math.max(Math.floor(p[1]), 0), image.height - 1)
        const i = (py * image.width + px) * 4
        const alpha = image.data[i + 3] / 255
        for (let c = 0; c < 3; c++) sum[c] += (image.data[i + c] / 255) * alpha
        sum[3] += alpha
      }
    }
    return sum[3] > 0 ? [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]] : null
  }

  const [pixelX] = toGrid(x + 0.5, y + 0.5)
  const total = [0, 0, 0]
  for (let i = 0; i < POINTS * POINTS; i++) {
    const p = toGrid(x + ((i % POINTS) + 0.5) / POINTS, y + (Math.floor(i / POINTS) + 0.5) / POINTS)
    // A line has no cells along its length: there, the "cell" moves along with
    // the pixel. So a line gets thicker and thinner gradually, not in steps.
    const middle: Point = [shape === 'line' ? pixelX : Math.floor(p[0]) + 0.5, Math.floor(p[1]) + 0.5]
    const cell = cellColor(middle) ?? paper
    const dot = dotFor(cell, ink, paper)
    const isInked = threshold(shape, [p[0] - middle[0], p[1] - middle[1]]) < dot.amount
    for (let c = 0; c < 3; c++) total[c] += (isInked ? dot.color[c] : paper[c]) / (POINTS * POINTS)
  }
  // The pixel keeps its own transparency, so a cut-out keeps its exact outline.
  return [...total, image.data[(y * image.width + x) * 4 + 3] / 255]
}
