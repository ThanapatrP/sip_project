// The shared header: the code put in front of every effect's shader, so
// effects can use the built-in names without declaring them. The names and
// their meaning are specified in context.md → SIP shading language, and they
// are a permanent promise: shared presets will depend on them.
//
// An effect only writes `void fragment()`, which reads PREV and sets COLOR.
// Custom shaders (phase 5) end up as the same thing after transpiling.

import { MAX_PALETTE } from '../../color/palettes'
import { COLOR_GLSL } from './color'

// - #version must be the very first line of a shader.
// - GLSL has no default float precision in fragment shaders, and its defaults
//   for int and sampler2D are low. Desktop GPUs use full precision anyway, but
//   phones really do use less, so ask for highp everywhere.
// - UV comes from the vertex shader (fullscreen.ts). The rest are uniforms the
//   engine sets before each draw. A uniform nobody sets is 0, which is what
//   TIME should be for still images.
// - The PALETTE built-ins are missing on purpose: only effects that use a
//   palette add them (effects/palette.ts), and later custom shaders that ask
//   for one (task 5.3).
const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

#define MAX_PALETTE ${MAX_PALETTE}

uniform sampler2D PREV;
uniform sampler2D ORIGINAL;
uniform float TIME;
uniform vec2 RESOLUTION;
uniform vec2 PIXEL_SIZE;

in vec2 UV;
out vec4 COLOR;
${COLOR_GLSL}`

/**
 * Turns an effect's code into a complete fragment shader.
 *
 * `#line 1` restarts the compiler's line count, so an error on line 3 of
 * `code` is reported as line 3, not as line 3 plus the length of the header.
 */
export function effectFragmentShader(code: string): string {
  return `${HEADER}
#line 1
${code}
void main() { fragment(); }
`
}
