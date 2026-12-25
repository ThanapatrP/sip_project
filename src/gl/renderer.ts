// The renderer owns one canvas's WebGL2 context and the GPU objects drawn
// with it. React creates it, calls setImage()/draw() when something changes,
// and calls dispose() on cleanup; it never touches GL itself.
//
// Showing a result takes two passes:
//  1. The effect pass draws image → output, a texture of the same size. For now
//     that is one hardcoded effect, Bayer dithering (glsl/bayer.ts); tasks 2.8
//     and 2.4 replace it with a list of blocks, each drawing into its own texture.
//  2. The display pass draws a texture → canvas (glsl/display.ts). Showing the
//     original is this pass alone, on the image itself.
//
// Two conversions belong to the display pass, and happen only there:
//  1. The Y flip. gl_FragCoord counts canvas rows from the *bottom*; our
//     textures store the image's *top* row first (context.md → Pixel
//     conventions). So canvas row y reads texture row (height - 1 - y).
//     If images ever show upside down, that is the place to look.
//  2. Premultiplying. Our pixels are straight alpha; the canvas expects
//     premultiplied, so rgb is multiplied by alpha on the way out.
// It reads pixels with texelFetch (one exact texel, no blending of
// neighbors), which works because the canvas is exactly the texture's size;
// CSS does all the on-screen scaling.

import { srgbToOklab } from '../color/oklab'
import { MAX_PALETTE } from '../color/palettes'
import type { RGB } from '../color/rgb'
import { bayerThresholds } from '../dither/bayer'
import { createContext } from './context'
import { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
import { BAYER_EFFECT, MAX_BAYER } from './glsl/bayer'
import { DISPLAY_FRAGMENT_SHADER } from './glsl/display'
import { createFrameTexture, createRenderTarget, deleteRenderTarget, type RenderTarget } from './renderTarget'
import { createEffectProgram, createProgram } from './shader'

export interface DitherSettings {
  /** Up to MAX_PALETTE sRGB colors. */
  palette: readonly RGB[]
  /** Bayer matrix size: 2, 4 or 8. */
  matrixSize: number
  /** Nudge size in OKLab lightness (0–1). 0 = plain nearest color, no dithering. */
  strength: number
  /**
   * One matrix cell, as a fraction of the image's shorter side (sizes are
   * relative, context.md → Presets → Rules). Rounded to whole pixels, at least 1.
   */
  cellSize: number
}

// The dither pass's uniforms. PREV is the only built-in it uses that has to be
// set; the engine will set the others once effects need them (task 2.8).
const UNIFORMS = [
  'PREV',
  'u_palette',
  'u_paletteOklab',
  'u_paletteSize',
  'u_bayer',
  'u_bayerSize',
  'u_strength',
  'u_cellPx',
] as const
type UniformName = (typeof UNIFORMS)[number]

export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly ditherProgram: WebGLProgram
  private readonly displayProgram: WebGLProgram
  // Where each uniform lives in the linked dither program. Looked up once: the
  // lookup is a string search, too slow to repeat on every draw.
  private readonly uniforms: Record<UniformName, WebGLUniformLocation | null>
  private image: WebGLTexture | null = null
  /** The effect's result, the same size as the image. */
  private output: RenderTarget | null = null

  // Reused upload buffers: GLSL arrays have a fixed size, so these always
  // hold the full MAX_* length, with only the first entries in use.
  private readonly paletteData = new Float32Array(MAX_PALETTE * 3)
  private readonly paletteOklabData = new Float32Array(MAX_PALETTE * 3)
  private readonly bayerData = new Float32Array(MAX_BAYER * MAX_BAYER)

  /** Throws GLUnavailableError or ShaderError if the GPU can't be set up. */
  constructor(canvas: HTMLCanvasElement) {
    const gl = (this.gl = createContext(canvas))
    this.ditherProgram = createEffectProgram(gl, BAYER_EFFECT)
    this.displayProgram = createProgram(gl, { vertex: FULLSCREEN_VERTEX_SHADER, fragment: DISPLAY_FRAGMENT_SHADER })
    this.uniforms = Object.fromEntries(
      UNIFORMS.map((name) => [name, gl.getUniformLocation(this.ditherProgram, name)]),
    ) as Record<UniformName, WebGLUniformLocation | null>

    // A sampler uniform holds a texture *unit* number, not a texture: the
    // shader reads whatever texture is bound to that unit at draw time. We
    // only use unit 0, so this is set once per program.
    gl.useProgram(this.ditherProgram)
    gl.uniform1i(this.uniforms.PREV, 0)
    gl.useProgram(this.displayProgram)
    gl.uniform1i(gl.getUniformLocation(this.displayProgram, 'u_image'), 0)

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
    const { width, height } = bitmap
    this.deleteTextures()

    this.image = createFrameTexture(gl, width, height)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    this.output = createRenderTarget(gl, width, height)
    this.resize(width, height)
  }

  /** Draws the current image, dithered, to the canvas. Does nothing before setImage(). */
  draw(settings: DitherSettings) {
    if (!this.image || !this.output) return
    this.runDither(this.image, this.output, settings)
    this.display(this.output.texture)
  }

  /** Draws the current image unchanged. Does nothing before setImage(). */
  drawOriginal() {
    if (!this.image) return
    this.display(this.image)
  }

  /** The effect pass: draws `input`, dithered, into `output`. */
  private runDither(input: WebGLTexture, output: RenderTarget, settings: DitherSettings) {
    const gl = this.gl
    gl.useProgram(this.ditherProgram)
    this.setDitherUniforms(settings, output)
    gl.bindFramebuffer(gl.FRAMEBUFFER, output.framebuffer)
    // The viewport maps clip space (-1…1) onto the output's pixels. It isn't
    // part of the framebuffer, so every pass sets its own.
    gl.viewport(0, 0, output.width, output.height)
    this.drawFullscreen(input)
  }

  /** The display pass: draws `texture` to the canvas. */
  private display(texture: WebGLTexture) {
    const gl = this.gl
    gl.useProgram(this.displayProgram)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null) // null = the canvas
    // drawingBuffer* rather than canvas.width/height: if the canvas is bigger
    // than the GPU allows, the browser silently makes the real buffer smaller,
    // and these report the size it actually got.
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    this.drawFullscreen(texture)
  }

  /** Runs the current program once for every output pixel, with `input` on texture unit 0. */
  private drawFullscreen(input: WebGLTexture) {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, input)
    // Three vertices, no vertex buffer: the vertex shader computes the corners from gl_VertexID.
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /**
   * Draws the current image and returns the result as a PNG, at the working
   * size (task 2.16 adds full-size export).
   *
   * It has to draw first. After the browser has shown a frame it may clear the
   * canvas's buffer (`preserveDrawingBuffer` is off, which is faster), so
   * reading the canvas later could give an empty image. toBlob() copies the
   * pixels right away and only encodes them later, so drawing and calling it
   * without an `await` in between is enough.
   *
   * The canvas is premultiplied and PNG is straight alpha, so the browser
   * divides by alpha here. Opaque pixels are exact; see-through ones can be
   * slightly off, more so the more transparent they are.
   *
   * In Brave, a few hundred pixels per image come out 1 step (of 255) off. That
   * is its fingerprinting protection adding noise to canvas reads, not a bug here.
   */
  toPng(settings: DitherSettings): Promise<Blob> {
    const canvas = this.gl.canvas as HTMLCanvasElement
    return new Promise((resolve, reject) => {
      // A lost context draws nothing, which would save an empty image.
      if (this.gl.isContextLost()) {
        reject(new Error("Couldn't save: the GPU was reset. Reload the page and try again."))
        return
      }
      this.draw(settings)
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Couldn't save: the browser failed to create the PNG."))),
        'image/png',
      )
    })
  }

  /**
   * Frees this renderer's GPU objects. Deliberately leaves the context alive:
   * the same canvas hands back the same context, so React's StrictMode
   * remount can build a new Renderer on it (see context.ts).
   */
  dispose() {
    this.deleteTextures()
    this.gl.deleteProgram(this.ditherProgram)
    this.gl.deleteProgram(this.displayProgram)
  }

  private deleteTextures() {
    if (this.image) this.gl.deleteTexture(this.image)
    if (this.output) deleteRenderTarget(this.gl, this.output)
    this.image = null
    this.output = null
  }

  private setDitherUniforms({ palette, matrixSize, strength, cellSize }: DitherSettings, output: RenderTarget) {
    const gl = this.gl
    const u = this.uniforms

    const colors = palette.slice(0, MAX_PALETTE)
    colors.forEach((rgb, i) => {
      this.paletteData.set(rgb, i * 3)
      // Converted here, once per draw (a few dozen colors), instead of in
      // the shader, where it would run again for every pixel.
      this.paletteOklabData.set(srgbToOklab(rgb), i * 3)
    })
    gl.uniform3fv(u.u_palette, this.paletteData)
    gl.uniform3fv(u.u_paletteOklab, this.paletteOklabData)
    gl.uniform1i(u.u_paletteSize, colors.length)

    const size = Math.min(matrixSize, MAX_BAYER)
    this.bayerData.set(bayerThresholds(size))
    gl.uniform1fv(u.u_bayer, this.bayerData)
    gl.uniform1i(u.u_bayerSize, size)

    gl.uniform1f(u.u_strength, strength)
    const shorterSide = Math.min(output.width, output.height)
    gl.uniform1i(u.u_cellPx, Math.max(1, Math.round(cellSize * shorterSide)))
  }

  /** Sets the canvas's real pixel size: what the GPU draws into. Its size on screen is separate (CSS). */
  private resize(width: number, height: number) {
    const canvas = this.gl.canvas
    // Assigning width/height clears the canvas, even to the same value, so only do it on a real change.
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }
}
