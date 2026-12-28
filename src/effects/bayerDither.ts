// The Bayer dither effect: snaps every pixel to a small palette, mixing nearby
// palette colors in a fixed pattern where the image falls between two of them
// (dither/bayer.ts explains the idea).
//
// The shader takes the same steps as averageCell() and ditherPixel() in
// dither/bayerReference.ts, which is the tested copy; keep the two in step.

import { bayerThresholds } from '../dither/bayer'
import { defineEffect } from '../pipeline/effect'
import { FIND_PALETTE_PARAMS, findPalette, PALETTE_GLSL, PALETTE_PARAMS, paletteUniforms, paletteUse } from './palette'

/** Largest matrix the shader supports (8 × 8 = 64 thresholds). */
const MAX_BAYER = 8

/** One cell = 1 pixel at any working size, since that is at most 2048 px. */
const SMALLEST_CELL = 0.0005

const FRAGMENT = /* glsl */ `${PALETTE_GLSL}
#define MAX_BAYER ${MAX_BAYER}
#define MAX_SAMPLES 6  // a cell's color is the average of at most 6 x 6 pixels

// Thresholds (-0.5 … 0.5), row by row, computed in JS by bayerThresholds().
uniform float u_bayer[MAX_BAYER * MAX_BAYER];
uniform int u_bayerSize;
uniform float u_strength;  // nudge size, in OKLab lightness
uniform int u_cellPx;      // one matrix cell = this many image pixels

// The average color of the cell that begins at pixel start. Colors count as
// much as they are visible (premultiplied), so the hidden color of transparent
// pixels doesn't leak in. Small cells use every pixel, bigger ones a regular
// grid of 6 x 6, because this runs again for every pixel of the cell.
vec4 average_cell(ivec2 start) {
  ivec2 size = min(ivec2(u_cellPx), textureSize(PREV, 0) - start);  // the image's edge can cut a cell off
  ivec2 count = min(size, MAX_SAMPLES);
  vec4 sum = vec4(0.0);
  for (int y = 0; y < count.y; y++) {
    for (int x = 0; x < count.x; x++) {
      // The middle of each part, in whole numbers: (x + 0.5) * size / count, rounded down.
      ivec2 p = start + (2 * ivec2(x, y) + 1) * size / (2 * count);
      vec4 c = texelFetch(PREV, p, 0);
      sum += vec4(c.rgb * c.a, c.a);
    }
  }
  return vec4(sum.a > 0.0 ? sum.rgb / sum.a : vec3(0.0), sum.a / float(count.x * count.y));
}

void fragment() {
  // gl_FragCoord counts pixels from the image's top-left here, because we draw
  // into a texture. So the pattern is anchored to the image, and stays put no
  // matter how the image is shown.
  ivec2 cell = ivec2(gl_FragCoord.xy) / u_cellPx;

  // Color and threshold both belong to the cell, not the pixel, so all its
  // pixels get the same result: one solid block. With each pixel's own color,
  // noise and fine detail would break blocks up into single stray pixels.
  vec4 c = average_cell(cell * u_cellPx);
  ivec2 m = cell % u_bayerSize;
  float t = u_bayer[m.y * u_bayerSize + m.x] * u_strength;

  // Nudge lightness in OKLab, the same space "nearest" is judged in (see
  // src/dither/bayerReference.ts for why mixing spaces speckles pure black).
  vec3 lab = srgb_to_oklab(c.rgb);
  lab.x += t;
  COLOR = vec4(PALETTE[nearest_in_palette(lab)], c.a);
}
`

export const bayerDither = defineEffect({
  id: 'bayer-dither',
  name: 'Bayer dither',
  // 1: always PICO-8, and always the smallest cells.
  version: 2,
  upgrade: (params) => ({ ...params, paletteFrom: 'built-in', builtIn: 'pico-8', cell: SMALLEST_CELL }),
  params: {
    ...PALETTE_PARAMS,
    // How far the nudge reaches, in OKLab lightness; 0 = plain nearest color.
    // At 0.15 pure palette colors stay clean in PICO-8, except the two lightest
    // (#FFF1E8 and #FFCCAA), which speck into each other a little. All 16 stay
    // clean up to about 0.127.
    strength: { type: 'float', label: 'Strength', min: 0, max: 0.5, step: 0.01, default: 0.15 },
    matrix: { type: 'select', label: 'Matrix size', options: [2, 4, 8], default: 4 },
    // Of the image's shorter side, rounded to whole pixels.
    cell: { type: 'float', label: 'Cell size', unit: '%', min: SMALLEST_CELL, max: 0.02, step: 0.0005, default: SMALLEST_CELL },
  },
  analyze: findPalette,
  analyzeParams: FIND_PALETTE_PARAMS,
  palette: paletteUse,
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: FRAGMENT,
        uniforms: ({ params, analysis, width, height }) => ({
          ...paletteUniforms(analysis.colors),
          u_bayer: bayerThresholds(params.matrix),
          u_bayerSize: params.matrix,
          u_strength: params.strength,
          u_cellPx: Math.max(1, Math.round(params.cell * Math.min(width, height))),
        }),
      },
    },
  ],
})
