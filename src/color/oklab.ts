// sRGB → OKLab, the JavaScript side. The GLSL side (src/gl/glsl/color.ts)
// does the same math; keep the two in step.
//
// OKLab (Björn Ottosson, 2020) is a color space built so that distances match
// how different two colors *look*. "Nearest palette color" measured in OKLab
// picks what your eye would pick; measured in raw RGB it often doesn't
// (e.g. RGB treats a step in blue as big as the same step in green, though
// our eyes are far less sensitive to blue).
//   L = lightness (0 black … 1 white), a = green ↔ red, b = blue ↔ yellow.

import type { RGB } from './rgb'

/**
 * Undo the sRGB gamma curve. File values are stored "gamma encoded" (more
 * precision for dark tones, where eyes are sensitive); light adds up
 * physically only in linear values.
 */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function srgbToOklab([r, g, b]: RGB): RGB {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)

  // Linear RGB → LMS: roughly the responses of the eye's three cone types.
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb

  // Cube root: perceived brightness grows roughly with the cube root of light.
  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)

  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ]
}

/** OKLab → linear RGB. Colors a screen can't show get values below 0 or above 1. */
export function oklabToLinear([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** The way back: OKLab → sRGB. Colors a screen can't show are cut off at 0 and 1. */
export function oklabToSrgb(lab: RGB): RGB {
  const [r, g, b] = oklabToLinear(lab)
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)]
}

/** Redo the sRGB gamma curve. */
export function linearToSrgb(c: number): number {
  const v = Math.min(Math.max(c, 0), 1)
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}
