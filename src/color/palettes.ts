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

const DAWNBRINGER_32: Palette = [
  '#000000', '#222034', '#45283C', '#663931', '#8F563B', '#DF7126', '#D9A066', '#EEC39A',
  '#FBF236', '#99E550', '#6ABE30', '#37946E', '#4B692F', '#524B24', '#323C39', '#3F3F74',
  '#306082', '#5B6EE1', '#639BFF', '#5FCDE4', '#CBDBFC', '#FFFFFF', '#9BADB7', '#847E87',
  '#696A6A', '#595652', '#76428A', '#AC3232', '#D95763', '#D77BBA', '#8F974A', '#8A6F30',
].map(hexToRgb)

const GAMEBOY_BGB: Palette = ['#081820', '#346856', '#88C070', '#E0F8D0'].map(hexToRgb)

const BORKFEST: Palette = [
  '#DFD785', '#EBC275', '#F39949', '#FF7831', '#CA5A2E', '#963C3C', '#3A2802', '#202215',
].map(hexToRgb)

/**
 * The palettes that come with the app, by the id presets store. The dropdown
 * shows them in this order. To add one: list it here, and credit its author in
 * the README.
 */
export const BUILT_IN_PALETTES = {
  'pico-8': { name: 'PICO-8', colors: PICO8 },
  'dawnbringer-32': { name: 'DawnBringer 32', colors: DAWNBRINGER_32 },
  'gameboy-bgb': { name: 'Nintendo Gameboy (BGB)', colors: GAMEBOY_BGB },
  borkfest: { name: 'Borkfest', colors: BORKFEST },
} as const satisfies Record<string, { name: string; colors: Palette }>

export type BuiltInPalette = keyof typeof BUILT_IN_PALETTES
