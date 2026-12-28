import { describe, expect, it } from 'vitest'
import { MAX_SCALE, MIN_SCALE, fitView, panBy, pinch, union, wheelZoomFactor, zoomAt, type View } from './viewTransform'

// Where image point (u, v) lands on screen for a given view.
const toScreen = (view: View, u: number, v: number) => [view.x + u * view.scale, view.y + v * view.scale]

describe('fitView', () => {
  it('shrinks a big image to fit and centers it', () => {
    const view = fitView({ x: 0, y: 0, width: 4000, height: 2000 }, { width: 1032, height: 1032 })
    expect(view.scale).toBeCloseTo(0.25) // (1032 - 2 × 16 padding) / 4000
    expect(toScreen(view, 2000, 1000)).toEqual([516, 516]) // image center = viewport center
  })

  it('does not enlarge a small image', () => {
    const view = fitView({ x: 0, y: 0, width: 100, height: 50 }, { width: 1000, height: 800 })
    expect(view).toEqual({ scale: 1, x: 450, y: 375 })
  })

  it('centers an area that is only a part of the image', () => {
    const view = fitView({ x: 1000, y: 200, width: 2000, height: 1000 }, { width: 1032, height: 1032 })
    expect(view.scale).toBeCloseTo(0.5)
    expect(toScreen(view, 2000, 700)).toEqual([516, 516]) // the area's center
  })
})

describe('union', () => {
  it('covers both areas', () => {
    const image = { x: 0, y: 0, width: 100, height: 50 }
    expect(union(image, { x: 20, y: 10, width: 30, height: 30 })).toEqual(image)
    expect(union(image, { x: -10, y: 5, width: 200, height: 10 })).toEqual({ x: -10, y: 0, width: 200, height: 50 })
  })
})

describe('zoomAt', () => {
  it('keeps the image point under the cursor in place', () => {
    const before: View = { scale: 0.5, x: 100, y: 40 }
    const after = zoomAt(before, 3, 300, 200)
    expect(after.scale).toBe(1.5)
    // The image point that was under (300, 200) before...
    const u = (300 - before.x) / before.scale
    const v = (200 - before.y) / before.scale
    // ...is still under (300, 200) after.
    const [sx, sy] = toScreen(after, u, v)
    expect(sx).toBeCloseTo(300)
    expect(sy).toBeCloseTo(200)
  })

  it('stops at the max zoom and still keeps the cursor point in place', () => {
    const after = zoomAt({ scale: 50, x: 0, y: 0 }, 10, 100, 100)
    expect(after.scale).toBe(MAX_SCALE)
    expect(after.x).toBeCloseTo(100 - 100 * (MAX_SCALE / 50))
  })
})

describe('panBy', () => {
  it('moves without zooming', () => {
    expect(panBy({ scale: 2, x: 10, y: 20 }, 5, -5)).toEqual({ scale: 2, x: 15, y: 15 })
  })
})

describe('pinch', () => {
  const view: View = { scale: 0.5, x: 100, y: 40 }
  const p = (x: number, y: number) => ({ x, y })
  /** The image point under a spot on the screen. */
  const under = (v: View, { x, y }: { x: number; y: number }) => [(x - v.x) / v.scale, (y - v.y) / v.scale]

  it('keeps the same image points under both fingers', () => {
    const before = [p(100, 100), p(200, 100)] as const
    const after = [p(60, 150), p(300, 150)] as const // apart, and down
    const next = pinch(view, before, after)
    expect(next.scale).toBeCloseTo(0.5 * 2.4)
    for (const i of [0, 1]) {
      const [u, v] = under(view, before[i])
      expect(under(next, after[i])[0]).toBeCloseTo(u)
      expect(under(next, after[i])[1]).toBeCloseTo(v)
    }
  })

  it('only moves the image if the fingers keep their distance', () => {
    expect(pinch(view, [p(0, 0), p(0, 50)], [p(10, 5), p(10, 55)])).toEqual({ scale: 0.5, x: 110, y: 45 })
  })

  it('stays within the zoom limits, also with both fingers on one spot', () => {
    expect(pinch(view, [p(0, 0), p(1000, 0)], [p(5, 5), p(5, 5)]).scale).toBe(MIN_SCALE)
    expect(pinch(view, [p(5, 5), p(5, 5)], [p(0, 0), p(1000, 0)]).scale).toBe(MAX_SCALE)
  })
})

describe('wheelZoomFactor', () => {
  const wheel = (deltaY: number, deltaMode = 0, ctrlKey = false) => ({ deltaY, deltaMode, ctrlKey })

  it('zooms in on scroll up and out on scroll down', () => {
    expect(wheelZoomFactor(wheel(-100))).toBeGreaterThan(1)
    expect(wheelZoomFactor(wheel(100))).toBeLessThan(1)
  })

  it('returns to the same zoom after scrolling up and down by the same amount', () => {
    expect(wheelZoomFactor(wheel(-60)) * wheelZoomFactor(wheel(60))).toBeCloseTo(1)
  })

  it('treats line-based deltas like pixels', () => {
    expect(wheelZoomFactor(wheel(3, 1))).toBeCloseTo(wheelZoomFactor(wheel(48)))
  })

  it('caps very large deltas', () => {
    expect(wheelZoomFactor(wheel(-10_000))).toBeCloseTo(Math.exp(0.25))
  })
})
