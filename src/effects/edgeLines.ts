import { defineEffect } from '../pipeline/effect'

// These shaders take the same steps as outline/edgeReference.ts, which explains
// them and is the tested copy; keep the two in step.

const BLUR = /* glsl */ `
uniform float u_sigma;  // how far the blur reaches, in pixels

// One direction of a Gaussian blur. The colors must be premultiplied.
vec4 blur(sampler2D image, ivec2 direction, bool premultiply) {
  ivec2 here = ivec2(gl_FragCoord.xy);
  ivec2 last = textureSize(image, 0) - 1;
  int reach = int(ceil(u_sigma * 2.5));
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -reach; i <= reach; i++) {
    float weight = exp(-0.5 * float(i * i) / max(u_sigma * u_sigma, 1e-6));
    vec4 c = texelFetch(image, clamp(here + i * direction, ivec2(0), last), 0);
    if (premultiply) c.rgb *= c.a;
    sum += c * weight;
    total += weight;
  }
  return sum / total;
}
`

const BLUR_ROWS = /* glsl */ `${BLUR}
uniform bool u_fromOriginal;

void fragment() {
  COLOR = u_fromOriginal ? blur(ORIGINAL, ivec2(1, 0), true) : blur(PREV, ivec2(1, 0), true);
}
`

const BLUR_COLUMNS = /* glsl */ `${BLUR}
void fragment() {
  COLOR = blur(PREV, ivec2(0, 1), false);  // the first step has premultiplied already
}
`

const DRAW_LINES = /* glsl */ `
uniform sampler2D INPUT;
uniform int u_spacing;
uniform float u_threshold;
uniform vec3 u_color;
uniform bool u_onPicture;
uniform vec3 u_background;

vec4 at(int x, int y) {
  ivec2 p = ivec2(gl_FragCoord.xy) + ivec2(x, y) * u_spacing;
  return texelFetch(PREV, clamp(p, ivec2(0), textureSize(PREV, 0) - 1), 0);
}

void fragment() {
  // Sobel: how quickly the image changes from left to right, and from top to bottom.
  vec4 topLeft = at(-1, -1), topRight = at(1, -1), bottomLeft = at(-1, 1), bottomRight = at(1, 1);
  vec4 gx = (topRight + 2.0 * at(1, 0) + bottomRight - topLeft - 2.0 * at(-1, 0) - bottomLeft) / 4.0;
  vec4 gy = (bottomLeft + 2.0 * at(0, 1) + bottomRight - topLeft - 2.0 * at(0, -1) - topRight) / 4.0;
  vec4 squared = gx * gx + gy * gy;
  float strength = sqrt(max(max(squared.r, squared.g), max(squared.b, squared.a)));

  // Around the threshold a line fades in, which smooths its sides.
  float line = smoothstep(u_threshold * 0.75, u_threshold * 1.25, strength);
  vec4 picture = texelFetch(INPUT, ivec2(gl_FragCoord.xy), 0);
  COLOR = vec4(mix(u_onPicture ? picture.rgb : u_background, u_color, line), picture.a);
}
`

/** Draws lines along the edges inside the picture, like the ink of a comic. */
export const edgeLines = defineEffect({
  id: 'edge-lines',
  name: 'Edge lines',
  version: 1,
  params: {
    // original: clean lines from the photo, even if the picture is dithered or halftoned by now.
    source: { type: 'select', label: 'Find edges in', options: ['previous', 'original'], default: 'previous' },
    threshold: { type: 'float', label: 'Threshold', min: 0.02, max: 1, step: 0.01, default: 0.2 },
    // Both of the image's shorter side.
    thickness: { type: 'float', label: 'Thickness', unit: '%', min: 0.001, max: 0.02, step: 0.001, default: 0.003 },
    smoothing: { type: 'float', label: 'Smoothing', unit: '%', min: 0, max: 0.01, step: 0.0005, default: 0.001 },
    color: { type: 'color', label: 'Line color', default: [0, 0, 0] },
    background: { type: 'select', label: 'Draw on', options: ['picture', 'color'], default: 'picture' },
    backgroundColor: { type: 'color', label: 'Color', default: [1, 1, 1], showIf: { background: 'color' } },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: BLUR_ROWS,
        uniforms: ({ params, width, height }) => ({
          u_sigma: params.smoothing * Math.min(width, height),
          u_fromOriginal: params.source === 'original',
        }),
      },
    },
    {
      kind: 'gpu',
      pass: {
        fragment: BLUR_COLUMNS,
        uniforms: ({ params, width, height }) => ({ u_sigma: params.smoothing * Math.min(width, height) }),
      },
    },
    {
      kind: 'gpu',
      pass: {
        fragment: DRAW_LINES,
        uniforms: ({ params, width, height }) => ({
          // A line reaches this far to both sides of the edge, so it is twice as wide.
          u_spacing: Math.max(1, Math.round((params.thickness * Math.min(width, height)) / 2)),
          u_threshold: params.threshold,
          u_color: params.color,
          u_onPicture: params.background === 'picture',
          u_background: params.backgroundColor,
        }),
      },
    },
  ],
})
