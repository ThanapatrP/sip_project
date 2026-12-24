/** An sRGB color, each channel 0–1 (the same values an image file stores). */
export type RGB = readonly [r: number, g: number, b: number]

/** '#FF004D' or 'FF004D' → [1, 0, 0.30…]. */
export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) throw new Error(`Not a hex color: "${hex}"`)
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255]
}
