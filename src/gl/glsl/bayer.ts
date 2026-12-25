// The Bayer dither display shader (task 1.7). Same steps as ditherPixel() in
// src/dither/bayerReference.ts, which is the tested copy; keep the two in step.
//
// For now this is the display pass itself: it reads the image, dithers it
// and draws to the canvas in one go. Phase 2 splits it into an effect pass
// (into a texture) and a separate display pass.

import { MAX_PALETTE } from '../../color/palettes'
import { COLOR_GLSL } from './color'

/** Largest matrix the shader supports (8 × 8 = 64 thresholds). */
export const MAX_BAYER = 8

export const BAYER_FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

#define MAX_PALETTE ${MAX_PALETTE}
#define MAX_BAYER ${MAX_BAYER}

uniform sampler2D u_image;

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
uniform float u_cellPx;    // one matrix cell = this many image pixels

out vec4 color;
${COLOR_GLSL}
void main() {
  ivec2 size = textureSize(u_image, 0);
  // Image pixel for this canvas pixel: the one Y flip (see renderer.ts).
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 img = ivec2(p.x, size.y - 1 - p.y);
  vec4 c = texelFetch(u_image, img, 0);

  // The pattern is anchored to the image's top-left, not the canvas, so it
  // stays put no matter how the image is shown (and matches the export later).
  ivec2 cell = ivec2(floor(vec2(img) / u_cellPx)) % u_bayerSize;
  float t = u_bayer[cell.y * u_bayerSize + cell.x] * u_strength;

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

  // Alpha is kept as it was; only the color is replaced. Premultiply for the canvas.
  vec3 rgb = u_palette[best];
  color = vec4(rgb * c.a, c.a);
}
`
