// The small copy of an image that analyze() gets (pipeline/effect.ts).
//
// It picks pixels instead of averaging them. Averaging would invent colors: a
// black and white dither would turn into greys that aren't in the image.
//
// Lay the small image's grid over the big one. Every small pixel stands for a
// square of big ones and takes one of them, at a scrambled place. Always taking
// the middle one would go wrong for images with a regular pattern: with one
// sample every 16 px, a 4 × 4 dither pattern would show the same one of its 16
// positions every time. The scrambling is a fixed formula, so the same image
// always gives the same copy.

/** Longest side of the copy. At most 16 384 pixels: plenty to find the main colors, and quick to read back. */
export const SAMPLE_SIZE = 128

export const SAMPLE_FRAGMENT = /* glsl */ `
// Turns a position into two numbers that look random. This is "pcg2d", from
// Jarzynski and Olano, "Hash Functions for GPU Rendering" (2020).
uvec2 scramble(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v ^= v >> 16u;
  return v;
}

void fragment() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 big = textureSize(PREV, 0);
  ivec2 small = ivec2(RESOLUTION);
  ivec2 start = p * big / small;
  ivec2 end = (p + 1) * big / small;
  ivec2 offset = ivec2(scramble(uvec2(p)) % uvec2(end - start));
  COLOR = texelFetch(PREV, start + offset, 0);
}
`
