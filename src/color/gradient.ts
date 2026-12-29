// Gradients: a few colors at places from 0 to 1, and every color in between.

import { oklabToSrgb, srgbToOklab } from './oklab'
import { type RGB, rgbToHex } from './rgb'

export interface GradientStop {
  /** Where on the gradient, 0 to 1. */
  readonly at: number
  readonly color: RGB
}

/**
 * MIN_STOPS to MAX_STOPS colors, sorted by `at`. Two at the same place give a
 * hard edge. Before the first and after the last, the color stays the same.
 */
export type Gradient = readonly GradientStop[]

export const MIN_STOPS = 2
/** Also the fixed array size in the shaders (effects/gradientGlsl.ts). */
export const MAX_STOPS = 8

/**
 * The gradient's color at `t`: finds the stops on either side, and mixes them by
 * how far `t` is between them. The shaders do the same (effects/gradientGlsl.ts);
 * keep the two in step.
 *
 * It mixes in OKLab, because equal steps look equally big there. In sRGB, the
 * middle between two vivid colors is often too dark or grey.
 */
export function colorAt(gradient: Gradient, t: number): RGB {
  let lab = srgbToOklab(gradient[0].color)
  for (let i = 1; i < gradient.length && t > gradient[i - 1].at; i++) {
    const from = gradient[i - 1]
    const to = gradient[i]
    const width = to.at - from.at
    const share = width > 0 ? Math.min((t - from.at) / width, 1) : 1
    const a = srgbToOklab(from.color)
    const b = srgbToOklab(to.color)
    const mix = (k: 0 | 1 | 2) => a[k] + (b[k] - a[k]) * share
    lab = [mix(0), mix(1), mix(2)]
  }
  return oklabToSrgb(lab)
}

/** Puts a stop in its place. `index` is where it ended up. */
export function insertStop(gradient: Gradient, stop: GradientStop): { gradient: Gradient; index: number } {
  const after = gradient.findIndex(({ at }) => at > stop.at)
  const index = after < 0 ? gradient.length : after
  return { gradient: gradient.toSpliced(index, 0, stop), index }
}

/** How many pieces the CSS version has between two stops. */
const CSS_PIECES = 8

/**
 * The gradient as a CSS background, from left to right. CSS mixes in sRGB, and
 * only newer browsers can do OKLab. So this lists extra colors in between, which
 * are close enough together for that not to matter.
 */
export function gradientToCss(gradient: Gradient): string {
  const list = gradient.flatMap(({ at, color }, i) => {
    const next = gradient[i + 1]
    const own = `${rgbToHex(color)} ${percent(at)}`
    if (!next || next.at === at) return [own]
    const between = Array.from({ length: CSS_PIECES - 1 }, (_, k) => {
      const t = at + ((next.at - at) * (k + 1)) / CSS_PIECES
      return `${rgbToHex(colorAt(gradient, t))} ${percent(t)}`
    })
    return [own, ...between]
  })
  return `linear-gradient(to right, ${list.join(', ')})`
}

const percent = (t: number) => `${Number((t * 100).toFixed(2))}%`
