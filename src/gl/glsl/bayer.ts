// The Bayer dither effect. Same steps as averageCell() and ditherPixel() in
// src/dither/bayerReference.ts, which is the tested copy; keep the two in step.
//
// Only the effect's own code: the built-ins (PREV, UV, COLOR, MAX_PALETTE,
// srgb_to_oklab) come from the shared header (header.ts).

/** Largest matrix the shader supports (8 × 8 = 64 thresholds). */
export const MAX_BAYER = 8

export const BAYER_EFFECT = /* glsl */ `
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
