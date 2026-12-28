// CPU copy of the posterize shader's math (src/effects/posterize.ts), used only
// by the tests. The app never calls it. Change the two together.

/**
 * Snaps one channel value (0–255) to one of `levels` evenly spaced values.
 *
 * Two steps: cut 0–255 into `levels` equally wide bins, then spread the bin
 * numbers over 0–255 again, so the first becomes black and the last white:
 *
 *   levels = 4:   0–63 → 0   64–127 → 85   128–191 → 170   192–255 → 255
 *
 * Rounding to the nearest level instead would change each color less, but
 * then black and white only get bins half as wide as the others. Equal bins
 * give more contrast, which suits a poster.
 */
export function posterizeValue(value: number, levels: number): number {
  const bin = Math.floor((value * levels) / 256)
  return Math.round((bin * 255) / (levels - 1))
}
