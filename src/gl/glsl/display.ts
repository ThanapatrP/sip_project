// The display shader: copies a frame's texture to the canvas, unchanged apart
// from the two conversions below. It is the last pass for everything shown, the
// effect's result as well as the original image.

export const DISPLAY_FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D u_image;
out vec4 color;

void main() {
  // The Y flip and the premultiply, see renderer.ts.
  int height = textureSize(u_image, 0).y;
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(u_image, ivec2(p.x, height - 1 - p.y), 0);
  color = vec4(c.rgb * c.a, c.a);
}
`
