// CPU copy of the Gradient shader (src/effects/gradient.ts), used only by the
// tests. Change the two together.

import { keyDistance } from '../chroma/chromaKeyReference'
import type { BlendMode, GradientShape } from '../effects/gradient'
import { colorAt, type Gradient } from './gradient'
import type { RGB } from './rgb'

const clamp = (v: number) => Math.min(Math.max(v, 0), 1)

/**
 * Where on the gradient a pixel lies, 0 to 1. `x` and `y` are in pixels.
 *
 * linear: how far along the arrow that points in the direction of the angle. The
 * arrow is just long enough that the picture's outermost corners are at 0 and 1.
 * radial: how far from the middle, with the corners at 1.
 */
export function placeOf(x: number, y: number, width: number, height: number, shape: GradientShape, angle: number): number {
  const dx = x - width / 2
  const dy = y - height / 2
  if (shape === 'radial') return clamp(Math.hypot(dx, dy) / (Math.hypot(width, height) / 2))
  const cos = Math.cos((angle * Math.PI) / 180)
  const sin = -Math.sin((angle * Math.PI) / 180) // y points down
  return clamp(0.5 + (dx * cos + dy * sin) / (Math.abs(width * cos) + Math.abs(height * sin)))
}

/** The usual blend modes, per channel: `c` is the picture and `g` the gradient. */
export function blendChannel(c: number, g: number, mode: BlendMode): number {
  switch (mode) {
    case 'normal':
      return g
    case 'multiply': // only darker
      return c * g
    case 'screen': // only lighter
      return 1 - (1 - c) * (1 - g)
    case 'overlay': // darkens the dark parts and lightens the bright ones
      return c <= 0.5 ? 2 * c * g : 1 - 2 * (1 - c) * (1 - g)
  }
}

export interface GradientOptions {
  gradient: Gradient
  blend: BlendMode
  strength: number
}

/**
 * Colors `share` of a pixel. On the edge of a picked area, a pixel is a mix of
 * the area and what is next to it, and `area` is the area's own part of that mix.
 * Everywhere else it is just the pixel's color.
 */
export function colorPixel(rgb: RGB, area: RGB, share: number, t: number, { gradient, blend, strength }: GradientOptions): RGB {
  const g = colorAt(gradient, t)
  const channel = (i: 0 | 1 | 2) => clamp(rgb[i] + share * strength * (blendChannel(area[i], g[i], blend) - area[i]))
  return [channel(0), channel(1), channel(2)]
}

/** How much a pixel looks like the chosen color: 1 up to `tolerance`, then fading out over `softness`. */
export function colorShare(rgb: RGB, key: RGB, tolerance: number, softness: number, shades: number): number {
  return 1 - clamp((keyDistance(rgb, key, shades) - tolerance) / Math.max(softness, 1e-4))
}

/** The gradient behind a pixel, which shows as far as the pixel is transparent. Straight alpha. */
export function behindPixel([r, g, b, a]: readonly number[], t: number, gradient: Gradient, strength: number): number[] {
  const back = colorAt(gradient, t)
  const backShare = strength * (1 - a)
  const alpha = a + backShare
  if (alpha === 0) return [0, 0, 0, 0]
  return [...[r, g, b].map((v, i) => (v * a + back[i] * backShare) / alpha), alpha]
}
