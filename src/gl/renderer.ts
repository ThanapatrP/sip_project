// The renderer owns one canvas's WebGL2 context and the GPU objects drawn
// with it. React creates it, calls setImage()/draw() when something changes,
// and calls dispose() on cleanup; it never touches GL itself.
//
// Showing a result takes two passes:
//  1. The effect pass draws image → output, a texture of the same size. For now
//     that is a single effect; task 2.4 makes it a list of blocks.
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

import type { AnyEffect } from '../pipeline/effect'
import type { ParamSchema, ParamValues } from '../pipeline/params'
import { createContext } from './context'
import { EffectProgram } from './effectProgram'
import { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
import { DISPLAY_FRAGMENT_SHADER } from './glsl/display'
import { createFrameTexture, createRenderTarget, deleteRenderTarget, type RenderTarget } from './renderTarget'
import { createProgram } from './shader'

export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly displayProgram: WebGLProgram
  /**
   * Compiled effect passes, by their GLSL code. Compiling can take many
   * milliseconds, so each pass is compiled once, when it is first drawn.
   */
  private readonly programs = new Map<string, EffectProgram>()
  private image: WebGLTexture | null = null
  /** The effect's result, the same size as the image. */
  private output: RenderTarget | null = null

  /** Throws GLUnavailableError or ShaderError if the GPU can't be set up. */
  constructor(canvas: HTMLCanvasElement) {
    const gl = (this.gl = createContext(canvas))
    this.displayProgram = createProgram(gl, { vertex: FULLSCREEN_VERTEX_SHADER, fragment: DISPLAY_FRAGMENT_SHADER })
    gl.useProgram(this.displayProgram)
    gl.uniform1i(gl.getUniformLocation(this.displayProgram, 'u_image'), 0) // texture unit 0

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

  /**
   * Draws the current image with `effect` applied to the canvas. Does nothing
   * before setImage(). Throws a ShaderError if the effect doesn't compile.
   */
  draw(effect: AnyEffect, params: ParamValues<ParamSchema>) {
    if (!this.image || !this.output) return
    this.runEffect(this.image, this.output, effect, params)
    this.display(this.output.texture)
  }

  /** Draws the current image unchanged. Does nothing before setImage(). */
  drawOriginal() {
    if (!this.image) return
    this.display(this.image)
  }

  /** The effect pass: draws `input` with `effect` applied into `output`. Only its first step, until task 2.5. */
  private runEffect(input: WebGLTexture, output: RenderTarget, effect: AnyEffect, params: ParamValues<ParamSchema>) {
    const { gl } = this
    const { width, height } = output
    const [step] = effect.steps
    // No effect needs these yet (context.md → CPU steps, and task 3.5).
    if (step.kind !== 'gpu' || effect.analyze) throw new Error(`The engine can't run "${effect.name}" yet.`)
    const uniforms = step.pass.uniforms({ params, analysis: undefined, width, height })
    const program = this.program(step.pass.fragment)
    gl.bindFramebuffer(gl.FRAMEBUFFER, output.framebuffer)
    program.draw({ prev: input, original: input, width, height }, uniforms)
  }

  private program(fragment: string): EffectProgram {
    let program = this.programs.get(fragment)
    if (!program) {
      program = new EffectProgram(this.gl, fragment)
      this.programs.set(fragment, program)
    }
    return program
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
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /**
   * Draws the current image and returns the result as a PNG, at the working
   * size: exactly the pixels the preview shows.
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
  toPng(effect: AnyEffect, params: ParamValues<ParamSchema>): Promise<Blob> {
    const canvas = this.gl.canvas as HTMLCanvasElement
    return new Promise((resolve, reject) => {
      // A lost context draws nothing, which would save an empty image.
      if (this.gl.isContextLost()) {
        reject(new Error("Couldn't save: the GPU was reset. Reload the page and try again."))
        return
      }
      this.draw(effect, params)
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
    for (const program of this.programs.values()) program.dispose()
    this.programs.clear()
    this.gl.deleteProgram(this.displayProgram)
  }

  private deleteTextures() {
    if (this.image) this.gl.deleteTexture(this.image)
    if (this.output) deleteRenderTarget(this.gl, this.output)
    this.image = null
    this.output = null
  }

  /** Sets the canvas's real pixel size: what the GPU draws into. Its size on screen is separate (CSS). */
  private resize(width: number, height: number) {
    const canvas = this.gl.canvas
    // Assigning width/height clears the canvas, even to the same value, so only do it on a real change.
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }
}
