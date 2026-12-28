// The preview's "camera": where the image sits in the viewport and how big.
//
// A point (u, v) in image pixels appears on screen at
//   (x + u * scale,  y + v * scale)
// in CSS pixels, measured from the viewport's top-left corner.
// scale = 1 means one image pixel per CSS pixel ("100%").
//
// This only changes how the result is *displayed*. It never touches the
// image or the pipeline, so panning and zooming never re-run any effect.

export interface View {
  scale: number
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** A rectangle in image pixels. It can stick out of the image. */
export interface Area extends Size {
  x: number
  y: number
}

export const MIN_SCALE = 0.02
export const MAX_SCALE = 64
const FIT_PADDING = 16

export const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))

/** Puts `area` in the center, shrunk to fit if needed. Small areas stay at 100% instead of being enlarged. */
export function fitView(area: Area, viewport: Size): View {
  const availW = Math.max(1, viewport.width - 2 * FIT_PADDING)
  const availH = Math.max(1, viewport.height - 2 * FIT_PADDING)
  const scale = clampScale(Math.min(1, availW / area.width, availH / area.height))
  return {
    scale,
    // The view says where the image's corner (0, 0) goes, and the area starts at (x, y).
    x: (viewport.width - area.width * scale) / 2 - area.x * scale,
    y: (viewport.height - area.height * scale) / 2 - area.y * scale,
  }
}

/** The smallest area that contains both. */
export function union(a: Area, b: Area): Area {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  }
}

/**
 * Zooms by `factor`, keeping the image point under (px, py) in place, so the
 * image grows or shrinks around the cursor instead of around its corner.
 */
export function zoomAt(view: View, factor: number, px: number, py: number): View {
  const scale = clampScale(view.scale * factor)
  // The factor actually applied, after clamping at MIN/MAX_SCALE.
  const k = scale / view.scale
  // The cursor is (px - x) screen pixels from the image's left edge. After
  // zooming that distance is k times longer; moving the image's left edge to
  // px - (px - x) * k keeps the same image point under the cursor.
  return { scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k }
}

export function panBy(view: View, dx: number, dy: number): View {
  return { ...view, x: view.x + dx, y: view.y + dy }
}

/** A position in the viewport, in CSS pixels from its top-left corner. */
export interface Point {
  readonly x: number
  readonly y: number
}

type Fingers = readonly [Point, Point]

/**
 * Follows two fingers from one position to the next. The point halfway between
 * them moves the image, and the change in their distance zooms it around that
 * point. So the image sticks to the fingers. (It doesn't turn with them.)
 */
export function pinch(view: View, before: Fingers, after: Fingers): View {
  const middle = ([a, b]: Fingers) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  // At least 1 px, so that fingers on the same spot can't divide by zero.
  const distance = ([a, b]: Fingers) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  const from = middle(before)
  const to = middle(after)
  return zoomAt(panBy(view, to.x - from.x, to.y - from.y), distance(after) / distance(before), to.x, to.y)
}

/**
 * Turns one wheel event into a zoom factor (> 1 zooms in).
 *
 * Exponential on purpose: scrolling up by some amount and back down by the
 * same amount returns exactly to the starting zoom, and each step feels the
 * same size at 10% and at 1000%.
 */
export function wheelZoomFactor(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  // deltaY can be in pixels (0), lines (1) or pages (2), depending on the device and OS.
  const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 800 : e.deltaY
  // Trackpad pinches arrive as wheel events with ctrlKey set and much smaller
  // deltas, so they get a higher speed. Speeds are a first guess: tune them by feel.
  const speed = e.ctrlKey ? 0.01 : 0.002
  // Cap one event's step (×1.28 at most) so a fast mouse wheel can't jump wildly.
  const step = Math.max(-0.25, Math.min(0.25, px * speed))
  return Math.exp(-step)
}
