/**
 * Vertex shader for a full-screen pass: one triangle big enough to cover the
 * whole output. Every effect is drawn with it; only the fragment shader changes.
 *
 * No vertex buffer is needed. The three corners are computed from
 * gl_VertexID (0, 1, 2) with bit tricks:
 *     0 → (-1, -1)    1 → (3, -1)    2 → (-1, 3)
 * Clip space runs from -1 to 1, so this triangle covers that whole square
 * (and more, which the GPU simply cuts off). One triangle instead of two
 * avoids a diagonal seam where two triangles would meet.
 *
 * UV is the 0–1 position inside the image, for effects (see glsl/header.ts).
 * The corners get UVs from 0 to 2, and the GPU interpolates between them, so
 * the visible part runs exactly from 0 to 1. Clip space y = -1 is the output's
 * row 0. In a frame texture that is the image's top row, so (0, 0) is top-left.
 * On the canvas row 0 is at the bottom, which is why display shaders flip.
 *
 * Draw it with `gl.drawArrays(gl.TRIANGLES, 0, 3)` (see renderer.ts).
 */
export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
out vec2 UV;
void main() {
  vec2 p = vec2(float((gl_VertexID & 1) << 2), float((gl_VertexID & 2) << 1)) - 1.0;
  UV = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`
