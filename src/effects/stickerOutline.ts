import { defineEffect } from '../pipeline/effect'
import type { Size } from '../pipeline/frame'
import { cropArea } from '../resize/crop'

// These shaders take the same steps as outline/stickerReference.ts, which
// explains them and is the tested copy; keep the two in step.

/** Always measured on what the block received, so "Make room" doesn't change it. */
function thicknessPx(thickness: number, { width, height }: Size): number {
  return Math.max(1, thickness * Math.min(width, height))
}

/** How far to look for the shape: half a pixel more, for where its edge is in the pixel. */
function reachPx(thickness: number): number {
  return Math.ceil(thickness + 0.5)
}

function areaWithRoom(input: Size, params: { thickness: number; makeRoom: boolean }) {
  const room = params.makeRoom ? Math.ceil(thicknessPx(params.thickness, input)) : 0
  return cropArea(input, { left: room, right: room, top: room, bottom: room })
}

const MAKE_ROOM = /* glsl */ `
uniform ivec2 u_start;  // where the output's top-left pixel lies on the input

void fragment() {
  ivec2 p = ivec2(gl_FragCoord.xy) + u_start;
  bool isInside = all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, textureSize(PREV, 0)));
  COLOR = isInside ? texelFetch(PREV, p, 0) : vec4(0.0);
}
`

const FIND_IN_ROW = /* glsl */ `
uniform int u_reach;

float alpha_at(ivec2 p) {
  bool isInside = all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, textureSize(PREV, 0)));
  return isInside ? texelFetch(PREV, p, 0).a : 0.0;
}

// How far the shape reaches past the middle of a pixel that is at least half
// visible: 0.5 for a hard edge, and for a soft one, where alpha passes 0.5.
// Below 0 for other pixels.
float edge_position(ivec2 p) {
  float here = alpha_at(p);
  if (here < 0.5) return -1.0;
  float emptiest = min(
    min(alpha_at(p - ivec2(1, 0)), alpha_at(p + ivec2(1, 0))),
    min(alpha_at(p - ivec2(0, 1)), alpha_at(p + ivec2(0, 1))));
  return emptiest < 0.5 ? (here - 0.5) / (here - emptiest) : 1.0;
}

// The alpha of a pixel that is less than half visible. 0 if it is more than that, or can't be seen.
float faint_alpha(ivec2 p) {
  float a = alpha_at(p);
  return a >= 0.05 && a < 0.5 ? a : 0.0;
}

// Finds the nearest pixel in this row that is at least half visible, and writes
// its distance to r and its edge position to g. The same for the nearest faint
// pixel: distance in b, alpha in a. An 8-bit texture holds distances up to
// 254 px; 255 means "nothing found".
void fragment() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec2 faint = vec2(1.0, 0.0);
  for (int d = 0; d <= u_reach; d++) {
    float alpha = max(faint_alpha(here - ivec2(d, 0)), faint_alpha(here + ivec2(d, 0)));
    if (faint.x == 1.0 && alpha > 0.0) faint = vec2(float(d) / 255.0, alpha);
    float position = max(edge_position(here - ivec2(d, 0)), edge_position(here + ivec2(d, 0)));
    if (position >= 0.0) {
      COLOR = vec4(float(d) / 255.0, position, faint);
      return;
    }
  }
  COLOR = vec4(1.0, 0.0, faint);
}
`

const DRAW_BORDER = /* glsl */ `
uniform sampler2D INPUT;
uniform int u_reach;
uniform float u_thickness;
uniform float u_sharpness;
uniform vec3 u_color;

// The distance to the shape, going through the row at height y.
float distance_through(int y, int dy) {
  if (y < 0 || y >= textureSize(PREV, 0).y) return 1e9;
  vec4 found = texelFetch(PREV, ivec2(int(gl_FragCoord.x), y), 0);
  vec2 dx = round(found.rb * 255.0);
  float solid = dx.x == 255.0 ? 1e9 : length(vec2(dx.x, dy)) + 0.5 - found.g;
  float faint = dx.y == 255.0 ? 1e9 : length(vec2(dx.y, dy)) + 1.0 - found.a;
  return min(solid, faint);
}

// Pushes "partly there" towards 0 or 1. 0 = leave it as it is, 1 = only 0 and 1.
float sharpen(float coverage) {
  if (u_sharpness == 1.0) return step(0.5, coverage);
  return clamp((coverage - 0.5) / (1.0 - u_sharpness) + 0.5, 0.0, 1.0);
}

void fragment() {
  int y = int(gl_FragCoord.y);
  float best = 1e9;
  for (int dy = 0; dy <= u_reach && float(dy) - 0.5 < best; dy++) {
    best = min(best, min(distance_through(y - dy, dy), distance_through(y + dy, dy)));
  }

  float border = sharpen(clamp(u_thickness + 1.0 - best, 0.0, 1.0));
  vec4 picture = texelFetch(INPUT, ivec2(gl_FragCoord.xy), 0);
  picture.a = sharpen(picture.a);
  float behind = border * (1.0 - picture.a);  // the picture lies on top
  float alpha = picture.a + behind;
  COLOR = vec4(alpha > 0.0 ? (picture.rgb * picture.a + u_color * behind) / alpha : vec3(0.0), alpha);
}
`

/** A border around the visible shape, like the white edge of a die-cut sticker. For images with transparency. */
export const stickerOutline = defineEffect({
  id: 'sticker-outline',
  name: 'Sticker outline',
  version: 1,
  params: {
    // Of the image's shorter side. The largest is 205 px, which fits in the 8 bits FIND_IN_ROW has.
    thickness: { type: 'float', label: 'Thickness', unit: '%', min: 0.002, max: 0.1, step: 0.001, default: 0.02 },
    color: { type: 'color', label: 'Color', default: [1, 1, 1] },
    // 0: smooth sides, for photos. 1: hard pixels, for pixel art, where Upscale
    // would turn every soft pixel into a big one. Also for the picture's own edge.
    sharpness: { type: 'float', label: 'Sharpness', unit: '%', min: 0, max: 1, step: 0.01, default: 0 },
    // Adds space on all sides, so the border isn't cut off where the shape touches the side of the image.
    makeRoom: { type: 'bool', label: 'Make room', default: true },
  },
  steps: [
    {
      kind: 'gpu',
      pass: {
        fragment: MAKE_ROOM,
        size({ params, input }) {
          const { x, y, width, height, isLimited } = areaWithRoom(input, params)
          return { width, height, start: { x, y }, isLimited }
        },
        uniforms({ params, input }) {
          const { x, y } = areaWithRoom(input, params)
          return { u_start: [x, y] }
        },
      },
    },
    {
      kind: 'gpu',
      pass: {
        fragment: FIND_IN_ROW,
        uniforms: ({ params, blockInput }) => ({ u_reach: reachPx(thicknessPx(params.thickness, blockInput)) }),
      },
    },
    {
      kind: 'gpu',
      pass: {
        fragment: DRAW_BORDER,
        uniforms({ params, blockInput }) {
          const thickness = thicknessPx(params.thickness, blockInput)
          return {
            u_reach: reachPx(thickness),
            u_thickness: thickness,
            u_sharpness: params.sharpness,
            u_color: params.color,
          }
        },
      },
    },
  ],
})
