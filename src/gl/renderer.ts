// The renderer owns one canvas's WebGL2 context and the GPU objects drawn
// with it. React creates it, calls draw() when something changes, and calls
// dispose() on cleanup; it never touches GL itself.
//
// For now (task 1.4) it only fills the canvas with one color, to check that
// the whole drawing path works: compile → program → uniform → draw → pixels.
// 1.5 swaps the shader for one that shows the image.

import { createContext } from './context'
import { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
import { createProgram } from './shader'

/** Straight-alpha sRGB color, each channel 0–1. */
export type RGBA = readonly [r: number, g: number, b: number, a: number]

// The canvas expects premultiplied colors (context.md → Pixel conventions),
// so this display shader multiplies rgb by alpha on the way out. For an
// opaque color that changes nothing; it matters once colors are see-through.
const SOLID_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_color;
out vec4 color;

void main() {
  color = vec4(u_color.rgb * u_color.a, u_color.a);
}
`

export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly program: WebGLProgram
  // Where u_color lives inside the linked program. Looked up once: the
  // lookup is a string search, too slow to repeat on every draw.
  // null if the uniform doesn't exist (e.g. the compiler removed it as unused).
  private readonly colorLocation: WebGLUniformLocation | null

  /** Throws GLUnavailableError or ShaderError if the GPU can't be set up. */
  constructor(canvas: HTMLCanvasElement) {
    this.gl = createContext(canvas)
    this.program = createProgram(this.gl, { vertex: FULLSCREEN_VERTEX_SHADER, fragment: SOLID_FRAGMENT_SHADER })
    this.colorLocation = this.gl.getUniformLocation(this.program, 'u_color')
  }

  /**
   * Sets the canvas's real pixel size: what the GPU draws into. Its size on
   * screen is separate (CSS), which is why zooming never changes this.
   */
  resize(width: number, height: number) {
    const canvas = this.gl.canvas
    // Assigning width/height clears the canvas, even to the same value, so only do it on a real change.
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }

  draw(color: RGBA) {
    const gl = this.gl
    // Map clip space (-1…1) onto the whole canvas. drawingBuffer* rather
    // than canvas.width/height: if the canvas is bigger than the GPU allows,
    // the browser silently makes the real buffer smaller, and these report
    // the size it actually got.
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.useProgram(this.program)
    gl.uniform4f(this.colorLocation, color[0], color[1], color[2], color[3])
    // Three vertices, no vertex buffer: the vertex shader computes the corners from gl_VertexID.
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /**
   * Frees this renderer's GPU objects. Deliberately leaves the context alive:
   * the same canvas hands back the same context, so React's StrictMode
   * remount can build a new Renderer on it (see context.ts).
   */
  dispose() {
    this.gl.deleteProgram(this.program)
  }
}
