// The Bayer threshold table. Computed here on the CPU once per draw and sent
// to the shader (src/effects/bayerDither.ts) as a uniform; the per-pixel dithering
// happens on the GPU. bayerReference.ts is a CPU copy of that part, for tests.
//
// The idea: reducing an image to a few colors makes smooth areas snap into
// flat bands. Dithering trades those bands for a *pattern* of palette colors
// that the eye averages back into the in-between tone. Ordered dithering
// decides the pattern with a fixed grid of thresholds: each pixel nudges its
// lightness up or down by its grid value, and only then snaps to the nearest
// palette color. Neighbors get very different nudges, so a tone halfway
// between two palette colors becomes an even mix of both.

/**
 * The n × n Bayer matrix (n = 1, 2, 4, 8, …), row by row: values 0 … n²−1.
 *
 * Built recursively, each size from the one half its size:
 *     M(2n) = | 4·M     4·M + 2 |
 *             | 4·M + 3 4·M + 1 |
 * Starting from M(1) = [0] that gives M(2) = [0 2; 3 1]. The recursion
 * places each new threshold as far as possible from the earlier ones, so at
 * any tone the "on" pixels are spread out evenly instead of clumping.
 */
export function bayerMatrix(n: number): number[] {
  if (n < 1 || (n & (n - 1)) !== 0) throw new Error(`Bayer size must be a power of 2, got ${n}`)
  let m = [0]
  for (let size = 1; size < n; size *= 2) {
    const next = new Array<number>(4 * size * size)
    const big = size * 2
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = 4 * m[y * size + x]
        next[y * big + x] = v // top left
        next[y * big + x + size] = v + 2 // top right
        next[(y + size) * big + x] = v + 3 // bottom left
        next[(y + size) * big + x + size] = v + 1 // bottom right
      }
    }
    m = next
  }
  return m
}

/**
 * The matrix as nudges between −0.5 and +0.5, centered on 0 so the image
 * doesn't get lighter or darker on average: (value + 0.5) / n² − 0.5.
 */
export function bayerThresholds(n: number): number[] {
  return bayerMatrix(n).map((v) => (v + 0.5) / (n * n) - 0.5)
}
