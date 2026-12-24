import { describe, expect, it } from 'vitest'
import { MAX_SCALE, fitView, panBy, wheelZoomFactor, zoomAt, type View } from './viewTransform'

// Where image point (u, v) lands on screen for a given view.
const toScreen = (view: View, u: number, v: number) => [view.x + u * view.scale, view.y + v * view.scale]

describe('fitView', () => {
  it('shrinks a big image to fit and centers it', () => {
    const view = fitView({ width: 4000, height: 2000 }, { width: 1032, height: 1032 })
    expect(view.scale).toBeCloseTo(0.25) // (1032 - 2 × 16 padding) / 4000
    expect(toScreen(view, 2000, 1000)).toEqual([516, 516]) // image center = viewport center
  })

  it('does not enlarge a small image', () => {
    const view = fitView({ width: 100, height: 50 }, { width: 1000, height: 800 })
    expect(view).toEqual({ scale: 1, x: 450, y: 375 })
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
