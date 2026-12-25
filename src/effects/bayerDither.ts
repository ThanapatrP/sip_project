// The Bayer dither effect: snaps every pixel to a small palette, mixing nearby
// palette colors in a fixed pattern where the image falls between two of them
// (dither/bayer.ts explains the idea).
//
// The shader takes the same steps as averageCell() and ditherPixel() in
// dither/bayerReference.ts, which is the tested copy; keep the two in step.

import { srgbToOklab } from '../color/oklab'
import { PICO8 } from '../color/palettes'
import { bayerThresholds } from '../dither/bayer'
import { defineEffect } from '../pipeline/effect'

/** Largest matrix the shader supports (8 × 8 = 64 thresholds). */
const MAX_BAYER = 8

// Hardcoded until task 3.8, which takes the colors from the image instead.
const PALETTE = PICO8.flat()
const PALETTE_OKLAB = PICO8.flatMap(srgbToOklab)

/**
 * One matrix cell, as a fraction of the image's shorter side. Small enough to
 * always round to 1 working pixel, since the working copy is at most 2048 px.
 * Becomes a setting in task 3.8.
 */
const CELL_SIZE = 0.0005

const FRAGMENT = /* glsl */ `
#define MAX_BAYER ${MAX_BAYER}

// Palette: sRGB colors to output, the same colors in OKLab to compare
// against, and how many entries are real. Arrays have a fixed size in GLSL,
// so loops run to MAX_PALETTE and stop at u_paletteSize.
uniform vec3 u_palette[MAX_PALETTE];
uniform vec3 u_paletteOklab[MAX_PALETTE];
uniform int u_paletteSize;

// Thresholds (-0.5 … 0.5), row by row, computed in JS by bayerThresholds().
uniform float u_bayer[MAX_BAYER * MAX_BAYER];
uniform int u_bayerSize;
uniform float u_strength;  // nudge size, in OKLab lightness
uniform int u_cellPx;      // one matrix cell = this many image pixels

// The average color of the cell that begins at pixel start. Colors count as
// much as they are visible (premultiplied), so the hidden color of transparent
// pixels doesn't leak in. Reads every pixel of the cell, for every pixel: fine
// for the 2 or 3 px cells we have now, slow for big ones.
vec4 average_cell(ivec2 start) {
  ivec2 end = min(start + u_cellPx, textureSize(PREV, 0));  // cells at the right and bottom edge can be cut off
  vec4 sum = vec4(0.0);
  for (int y = start.y; y < end.y; y++) {
    for (int x = start.x; x < end.x; x++) {
      vec4 c = texelFetch(PREV, ivec2(x, y), 0);
      sum += vec4(c.rgb * c.a, c.a);
    }
  }
  ivec2 size = end - start;
  return vec4(sum.a > 0.0 ? sum.rgb / sum.a : vec3(0.0), sum.a / float(size.x * size.y));
}

void fragment() {
  // gl_FragCoord counts pixels from the image's top-left here, because we draw
  // into a texture. So the pattern is anchored to the image, and stays put no
  // matter how the image is shown (and matches the export later).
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

  int best = 0;
  float bestDist = 1e9;
  for (int i = 0; i < MAX_PALETTE; i++) {
    if (i >= u_paletteSize) break;
    vec3 d = lab - u_paletteOklab[i];
    float dist = dot(d, d);  // squared distance: same order as distance, no sqrt
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }

  COLOR = vec4(u_palette[best], c.a);
}
`

export const bayerDither = defineEffect({
  id: 'bayer-dither',
  name: 'Bayer dither',
  version: 1,
  params: {
    // How far the nudge reaches, in OKLab lightness; 0 = plain nearest color.
    // At 0.15 pure palette colors stay clean, except PICO-8's two lightest
    // (#FFF1E8 and #FFCCAA), which speck into each other a little. All 16 stay
    // clean up to about 0.127.
    strength: { type: 'float', label: 'Strength', min: 0, max: 0.5, step: 0.01, default: 0.15 },
    matrix: { type: 'select', label: 'Matrix size', options: [2, 4, 8], default: 4 },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: FRAGMENT,
        uniforms: ({ params, width, height }) => ({
          u_palette: PALETTE,
          u_paletteOklab: PALETTE_OKLAB,
          u_paletteSize: PICO8.length,
          u_bayer: bayerThresholds(params.matrix),
          u_bayerSize: params.matrix,
          u_strength: params.strength,
          u_cellPx: Math.max(1, Math.round(CELL_SIZE * Math.min(width, height))),
        }),
      },
    },
  ],
})
