// The plain display shader: copies the texture to the canvas unchanged. Used to
// show the original image (task 1.10). Phase 2 also uses it to show the last
// block's output, so effects no longer need the two conversions below.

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
