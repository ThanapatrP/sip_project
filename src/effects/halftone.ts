import { defineEffect } from '../pipeline/effect'

const SHAPES = ['circle', 'square', 'diamond', 'line'] as const

/** Below this, a cell has too few pixels to show a dot. Matters after a Downscale. */
const MIN_CELL_PX = 4

/**
 * Turns the image into a turned grid of dots, like an old newspaper or comic.
 *
 * halftone/halftoneReference.ts takes the same steps and explains them. It is
 * the tested copy; keep the two in step.
 */
const FRAGMENT = /* glsl */ `
#define POINTS 4       // every pixel is tested at 4 x 4 points, for smooth edges
#define MAX_SAMPLES 6  // a cell's color is the average of at most 6 x 6 points
#define PI 3.14159265

uniform int u_shape;   // the position in SHAPES
uniform float u_cellPx;
uniform vec2 u_axis;   // the direction of the grid's rows
uniform bool u_useInk; // false: every dot takes its color from the image
uniform vec3 u_ink;
uniform vec3 u_paper;

// The grid turns around the middle of the image, or a hair next to it. Exactly
// in the middle, points often fall right between two pixels or two cells, and
// then rounding decides which one it is, which differs per GPU.
vec2 center() {
  return RESOLUTION * 0.5 + vec2(0.0137, 0.0071);
}

// Image pixels to grid cells, and back.
vec2 to_grid(vec2 p) {
  p -= center();
  return vec2(dot(p, u_axis), p.y * u_axis.x - p.x * u_axis.y) / u_cellPx;
}
vec2 to_image(vec2 g) {
  return center() + (g.x * u_axis + g.y * vec2(-u_axis.y, u_axis.x)) * u_cellPx;
}

// How much of the cell is closer to its middle than p is, 0 to 1. Ink goes
// where this is less than the amount of ink the cell needs.
float threshold(vec2 p) {
  p = abs(p);
  if (u_shape == 1) {  // square
    float side = 2.0 * max(p.x, p.y);
    return side * side;
  }
  if (u_shape == 2) {  // diamond
    float d = p.x + p.y;
    return d < 0.5 ? 2.0 * d * d : 1.0 - 2.0 * (1.0 - d) * (1.0 - d);
  }
  if (u_shape == 3) return 2.0 * p.y;  // line
  float r2 = dot(p, p);  // circle
  float area = PI * r2;
  if (r2 <= 0.25) return area;
  return area - 4.0 * (r2 * acos(0.5 / sqrt(r2)) - 0.5 * sqrt(r2 - 0.25));
}

// The average color of the cell around this point, counting colors as much as
// they are visible. Only paper if the whole cell is transparent.
vec3 cell_color(vec2 middle) {
  int count = clamp(int(ceil(u_cellPx)), 1, MAX_SAMPLES);
  ivec2 last = textureSize(PREV, 0) - 1;
  vec4 sum = vec4(0.0);
  for (int y = 0; y < count; y++) {
    for (int x = 0; x < count; x++) {
      vec2 p = to_image(middle + (vec2(x, y) + 0.5) / float(count) - 0.5);
      vec4 c = texelFetch(PREV, clamp(ivec2(floor(p)), ivec2(0), last), 0);
      sum += vec4(c.rgb * c.a, c.a);
    }
  }
  return sum.a > 0.0 ? sum.rgb / sum.a : u_paper;
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// rgb = the dot's color, a = how much of the cell it covers.
vec4 dot_for(vec3 c) {
  if (u_useInk) return vec4(u_ink, luma(u_ink) > luma(u_paper) ? luma(c) : 1.0 - luma(c));
  // The smallest dot that still gives the right color together with the paper.
  vec3 furthest = mix(1.0 - u_paper, u_paper, vec3(lessThan(c, u_paper)));
  vec3 needed = abs(c - u_paper) / max(furthest, 1e-4);
  float amount = max(needed.r, max(needed.g, needed.b));
  return vec4(u_paper + (c - u_paper) / max(amount, 1e-4), amount);
}

void fragment() {
  float pixelX = to_grid(gl_FragCoord.xy).x;
  vec3 total = vec3(0.0);
  // Averaging a cell is the slow part, and nearly all pixels touch only one or
  // two cells. So the last two dots are kept: a is the one in use, b the other.
  vec2 middleA = vec2(1e9), middleB = vec2(1e9);
  vec4 dotA = vec4(0.0), dotB = vec4(0.0);
  for (int i = 0; i < POINTS * POINTS; i++) {
    vec2 offset = (vec2(i % POINTS, i / POINTS) + 0.5) / float(POINTS) - 0.5;
    vec2 p = to_grid(gl_FragCoord.xy + offset);
    vec2 middle = floor(p) + 0.5;
    // Lines have no cells along their length, so they change thickness gradually.
    if (u_shape == 3) middle.x = pixelX;
    if (middle != middleA) {
      vec2 m = middleA; middleA = middleB; middleB = m;
      vec4 d = dotA; dotA = dotB; dotB = d;
      if (middle != middleA) {
        dotA = dot_for(cell_color(middle));
        middleA = middle;
      }
    }
    total += threshold(p - middle) < dotA.a ? dotA.rgb : u_paper;
  }
  // The pixel keeps its own transparency, so a cut-out keeps its exact outline.
  COLOR = vec4(total / float(POINTS * POINTS), texelFetch(PREV, ivec2(gl_FragCoord.xy), 0).a);
}
`

export const halftone = defineEffect({
  id: 'halftone',
  name: 'Halftone',
  version: 1,
  params: {
    // Of the image's shorter side.
    cell: { type: 'float', label: 'Cell size', unit: '%', min: 0.002, max: 0.1, step: 0.001, default: 0.01 },
    angle: { type: 'int', label: 'Angle', unit: '°', min: 0, max: 180, default: 45 },
    shape: { type: 'select', label: 'Shape', options: SHAPES, default: 'circle' },
    // image: every dot gets the color that, mixed with the paper around it, gives the image's color.
    ink: { type: 'select', label: 'Dot color', options: ['image', 'color'], default: 'image' },
    inkColor: { type: 'color', label: 'Color', default: [0, 0, 0], showIf: { ink: 'color' } },
    paper: { type: 'color', label: 'Paper', default: [1, 1, 1] },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: FRAGMENT,
        uniforms({ params, width, height }) {
          const angle = (params.angle * Math.PI) / 180
          return {
            u_shape: SHAPES.indexOf(params.shape),
            u_cellPx: Math.max(params.cell * Math.min(width, height), MIN_CELL_PX),
            // Minus, so that it turns counterclockwise even though y points down.
            u_axis: [Math.cos(angle), -Math.sin(angle)],
            u_useInk: params.ink === 'color',
            u_ink: params.inkColor,
            u_paper: params.paper,
          }
        },
      },
    },
  ],
})
