import { hexToRgb, type RGB } from './rgb'

/**
 * Fixed array size for palettes on the GPU (the MAX_PALETTE built-in in
 * context.md). Shaders loop up to this and stop at the real size.
 */
export const MAX_PALETTE = 32

/** sRGB colors, at most MAX_PALETTE. */
export type Palette = readonly RGB[]

/** The 16 colors of the PICO-8 palette. */
export const PICO8: Palette = [
  '#000000', '#1D2B53', '#7E2553', '#008751',
  '#AB5236', '#5F574F', '#C2C3C7', '#FFF1E8',
  '#FF004D', '#FFA300', '#FFEC27', '#00E436',
  '#29ADFF', '#83769C', '#FF77A8', '#FFCCAA',
].map(hexToRgb)

/** The palettes that come with the app, by the id presets store. */
export const BUILT_IN_PALETTES = { 'pico-8': PICO8 } as const satisfies Record<string, Palette>
