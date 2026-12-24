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
 * Draw it with `gl.drawArrays(gl.TRIANGLES, 0, 3)`. The draw itself comes in task 1.4.
 */
export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID & 1) << 2), float((gl_VertexID & 2) << 1)) - 1.0;
  gl_Position = vec4(p, 0.0, 1.0);
}
`
