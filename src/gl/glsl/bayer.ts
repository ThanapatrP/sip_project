// The Bayer dither effect. Same steps as ditherPixel() in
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
uniform float u_cellPx;    // one matrix cell = this many image pixels

void fragment() {
  vec4 c = texture(PREV, UV);

  // gl_FragCoord counts pixels from the image's top-left here, because we draw
  // into a texture. So the pattern is anchored to the image, and stays put no
  // matter how the image is shown (and matches the export later).
  ivec2 cell = ivec2(floor(gl_FragCoord.xy / u_cellPx)) % u_bayerSize;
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

  // Alpha is kept as it was; only the color is replaced.
  COLOR = vec4(u_palette[best], c.a);
}
`
