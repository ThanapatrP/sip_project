// What effects that reduce the image to a few colors have in common: where the
// colors come from, the settings for that, and the GLSL to use them.

import { mainColors } from '../color/mainColors'
import { srgbToOklab } from '../color/oklab'
import { BUILT_IN_PALETTES, type BuiltInPalette, MAX_PALETTE, type Palette, PICO8 } from '../color/palettes'
import type { ImageSample, Uniforms } from '../pipeline/effect'
import type { FrameMeta, PaletteUse } from '../pipeline/frame'
import type { ParamSchema, ParamValues } from '../pipeline/params'

export const PALETTE_PARAMS = {
  paletteFrom: {
    type: 'select',
    label: 'Palette',
    options: ['extract', 'built-in', 'custom'],
    optionLabels: { extract: 'Image Extract', 'built-in': 'Built-in Palette', custom: 'Custom Palette' },
    default: 'extract',
  },
  // One of these three shows, depending on the choice above.
  colors: { type: 'int', label: 'Colors to extract', min: 2, max: MAX_PALETTE, default: 8, showIf: { paletteFrom: 'extract' } },
  builtIn: {
    type: 'select',
    label: 'Palette name',
    options: Object.keys(BUILT_IN_PALETTES) as BuiltInPalette[],
    optionLabels: Object.fromEntries(Object.entries(BUILT_IN_PALETTES).map(([id, { name }]) => [id, name])),
    default: 'pico-8',
    showIf: { paletteFrom: 'built-in' },
  },
  palette: { type: 'palette', label: 'Colors', default: PICO8, showIf: { paletteFrom: 'custom' } },
  // Later blocks that extract their colors from the image use this block's instead (context.md → Metadata rules).
  lock: { type: 'bool', label: 'Lock palette for later blocks', default: false },
} as const satisfies ParamSchema

type PaletteParams = ParamValues<typeof PALETTE_PARAMS>

/** An effect's analyze(): the colors to use. */
export function findPalette(input: ImageSample, params: Omit<PaletteParams, 'lock'>, meta: FrameMeta) {
  // A palette the user chose stays, also after a lock.
  if (params.paletteFrom === 'built-in') return { colors: BUILT_IN_PALETTES[params.builtIn].colors, isReused: false }
  if (params.paletteFrom === 'custom') return { colors: params.palette, isReused: false }
  if (meta.palette) return { colors: meta.palette, isReused: true }
  return { colors: mainColors(input, params.colors), isReused: false }
}

/** The params findPalette() looks at. */
export const FIND_PALETTE_PARAMS = ['paletteFrom', 'colors', 'builtIn', 'palette'] as const

export type FoundPalette = ReturnType<typeof findPalette>

/** An effect's palette(): tells the engine which colors were used, and whether to lock them. */
export function paletteUse({ params, analysis }: { params: PaletteParams; analysis: FoundPalette }): PaletteUse {
  return { ...analysis, isLocked: params.lock }
}

/** Goes in front of a shader that uses the palette. The names are the ones custom shaders will get (context.md). */
export const PALETTE_GLSL = /* glsl */ `
// The palette in sRGB, for output, and in OKLab, to compare with. Arrays have a
// fixed size in GLSL, so loops run to MAX_PALETTE and stop at PALETTE_SIZE.
uniform vec3 PALETTE[MAX_PALETTE];
uniform vec3 PALETTE_OKLAB[MAX_PALETTE];
uniform int PALETTE_SIZE;

// The position of the palette color that looks most like this OKLab color.
int nearest_in_palette(vec3 lab) {
  int best = 0;
  float bestDist = 1e9;
  for (int i = 0; i < MAX_PALETTE; i++) {
    if (i >= PALETTE_SIZE) break;
    vec3 d = lab - PALETTE_OKLAB[i];
    float dist = dot(d, d);  // squared distance: same order as distance, no sqrt
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}
`

export function paletteUniforms(colors: Palette): Uniforms {
  return { PALETTE: colors.flat(), PALETTE_OKLAB: colors.flatMap(srgbToOklab), PALETTE_SIZE: colors.length }
}
