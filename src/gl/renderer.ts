// The renderer owns one canvas's WebGL2 context and the GPU objects drawn
// with it. React creates it, calls setImage()/draw() when something changes,
// and calls dispose() on cleanup; it never touches GL itself.
//
// For now (task 1.5) it uploads the image as a texture and draws it
// unchanged. Effects come next: 1.7 swaps in the Bayer shader.

import { createContext } from './context'
import { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
import { createProgram } from './shader'

// The display pass: copies the texture to the canvas, one texel per canvas
// pixel. Two conversions happen here, and only here:
//
// 1. The Y flip. gl_FragCoord counts canvas rows from the *bottom*; our
//    textures store the image's *top* row first (context.md → Pixel
//    conventions). So canvas row y reads texture row (height - 1 - y).
//    If images ever show upside down, this line is the place to look.
//
// 2. Premultiplying. Our pixels are straight alpha; the canvas expects
//    premultiplied, so rgb is multiplied by alpha on the way out.
//
// texelFetch reads one exact texel by integer position: no filtering, so no
// blending of neighbors. That works because the canvas is exactly the
// texture's size (see setImage); CSS does all the on-screen scaling.
const DISPLAY_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_image;
out vec4 color;

void main() {
  ivec2 size = textureSize(u_image, 0);
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(u_image, ivec2(p.x, size.y - 1 - p.y), 0);
  color = vec4(c.rgb * c.a, c.a);
}
`

export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly program: WebGLProgram
  private texture: WebGLTexture | null = null

  /** Throws GLUnavailableError or ShaderError if the GPU can't be set up. */
  constructor(canvas: HTMLCanvasElement) {
    const gl = (this.gl = createContext(canvas))
    this.program = createProgram(gl, { vertex: FULLSCREEN_VERTEX_SHADER, fragment: DISPLAY_FRAGMENT_SHADER })

    // A sampler uniform holds a texture *unit* number, not a texture: the
    // shader reads whatever texture is bound to that unit at draw time. We
    // only use unit 0, so this is set once. (Uniform locations are a string
    // lookup, so we never repeat them per draw.)
    gl.useProgram(this.program)
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_image'), 0)

    // Upload rules for our pixel conventions: no Y flip, no premultiplying.
    // ImageBitmaps ignore these two flags (their own createImageBitmap
    // options apply instead, see sourceImage.ts), but other sources, such as
    // ImageData from CPU steps later, follow them. Set explicitly so it never
    // depends on a default.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }

  /**
   * Uploads `bitmap` as the image texture (replacing any previous one) and
   * sizes the canvas to match it, one canvas pixel per texel.
   */
  setImage(bitmap: ImageBitmap) {
    const gl = this.gl
    if (this.texture) gl.deleteTexture(this.texture)

    const texture = (this.texture = gl.createTexture())
    gl.bindTexture(gl.TEXTURE_2D, texture)
    // texStorage2D reserves fixed-size storage once ("immutable" texture):
    // 1 level (no mipmaps, the smaller copies used when shrinking a texture;
    // we never shrink on the GPU), RGBA8 = 8-bit sRGB values. Not
    // SRGB8_ALPHA8, which would convert to linear when read.
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, bitmap.width, bitmap.height)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    // NEAREST: never blend neighboring texels (straight alpha would get dark
    // fringes). CLAMP_TO_EDGE: reads past the border repeat the edge pixel.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    this.resize(bitmap.width, bitmap.height)
  }

  /** Draws the current image to the canvas. Does nothing before setImage(). */
  draw() {
    const gl = this.gl
    if (!this.texture) return
    // Map clip space (-1…1) onto the whole canvas. drawingBuffer* rather
    // than canvas.width/height: if the canvas is bigger than the GPU allows,
    // the browser silently makes the real buffer smaller, and these report
    // the size it actually got.
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.useProgram(this.program)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    // Three vertices, no vertex buffer: the vertex shader computes the corners from gl_VertexID.
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /**
   * Frees this renderer's GPU objects. Deliberately leaves the context alive:
   * the same canvas hands back the same context, so React's StrictMode
   * remount can build a new Renderer on it (see context.ts).
   */
  dispose() {
    const gl = this.gl
    if (this.texture) gl.deleteTexture(this.texture)
    this.texture = null
    gl.deleteProgram(this.program)
  }

  /** Sets the canvas's real pixel size: what the GPU draws into. Its size on screen is separate (CSS). */
  private resize(width: number, height: number) {
    const canvas = this.gl.canvas
    // Assigning width/height clears the canvas, even to the same value, so only do it on a real change.
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }
}
