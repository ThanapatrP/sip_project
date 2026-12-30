// The renderer owns one canvas's WebGL2 context and everything drawn with it.
// React creates it, calls setImage() / render() / setShowOriginal() when
// something changes, and calls dispose() on cleanup; it never touches GL itself.
//
// Getting a result on screen takes two stages:
//  1. The pipeline: every block draws into a texture of its own, which is the
//     next block's input (pipeline/chain.ts and blockRunner.ts).
//  2. The display pass draws one texture → canvas (glsl/display.ts): the last
//     block's output, or the image itself to show the original.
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

import type { Block } from '../pipeline/block'
import { BlockChain } from '../pipeline/chain'
import type { PaletteUse, Region, Size } from '../pipeline/frame'
import { BlockRunner, type GLFrame, sourceFrame } from './blockRunner'
import { createContext, GLContextLostError } from './context'
import { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
import { DISPLAY_FRAGMENT_SHADER } from './glsl/display'
import { createFrameTexture } from './renderTarget'
import { createProgram } from './shader'

/** What the UI needs to know about a finished render. */
export interface RenderResult extends Size {
  /** Which part of the opened image it shows. */
  readonly region: Region
  /** The ids of the blocks that were held back by the 2048 px limit. */
  readonly limitedBlocks: readonly string[]
  /** The palettes that blocks used, by block id. */
  readonly usedPalettes: Readonly<Record<string, PaletteUse>>
}

export interface RendererCallbacks {
  /** The browser reset the GPU context; the canvas can't draw until it comes back. */
  onContextLost?(): void
  /** The GPU context came back and is ready again; re-upload the image and render. */
  onContextRestored?(): void
  /** Setting up the restored context failed for a reason other than another loss. */
  onRestoreError?(error: unknown): void
}

export class Renderer {
  private readonly gl: WebGL2RenderingContext
  private readonly canvas: HTMLCanvasElement
  private readonly callbacks: RendererCallbacks
  private displayProgram: WebGLProgram | null = null
  private runner: BlockRunner | null = null
  private chain: BlockChain<GLFrame> | null = null
  private source: GLFrame | null = null
  /** The pipeline's last finished output. Belongs to `chain`, so never freed here. */
  private result: GLFrame | null = null
  /** The newest render() call, for toPng() to wait for. */
  private rendering: Promise<unknown> = Promise.resolve()
  private showOriginal = false
  private contextLost = false

  /** Throws GLUnavailableError or ShaderError if the GPU can't be set up. */
  constructor(canvas: HTMLCanvasElement, callbacks: RendererCallbacks = {}) {
    const gl = (this.gl = createContext(canvas))
    this.canvas = canvas
    this.callbacks = callbacks

    canvas.addEventListener('webglcontextlost', this.handleContextLost)
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored)

    if (gl.isContextLost()) {
      this.contextLost = true
      return
    }

    try {
      this.setupContext()
    } catch (e) {
      if (e instanceof GLContextLostError || gl.isContextLost()) {
        this.contextLost = true
        return
      }
      canvas.removeEventListener('webglcontextlost', this.handleContextLost)
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
      throw e
    }
  }

  /** Whether the GPU context is currently lost and waiting to be restored. */
  get isContextLost(): boolean {
    return this.contextLost || this.gl.isContextLost()
  }

  /** Uploads `bitmap` as the source image, replacing any previous one. Shows nothing until render(). */
  setImage(bitmap: ImageBitmap) {
    if (this.isContextLost || !this.chain) return
    const gl = this.gl
    const { width, height } = bitmap
    this.deleteImages()

    try {
      const texture = createFrameTexture(gl, width, height)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
      this.source = sourceFrame(texture, width, height)
    } catch (e) {
      if (e instanceof GLContextLostError || gl.isContextLost()) return
      throw e
    }
  }

  /**
   * Runs `blocks` on the image, shows the result and describes it. If
   * another render() starts before this one is done, this one's result is
   * dropped, and it returns null. Rejects, with a ShaderError if a shader
   * doesn't compile, and then the last good result stays on screen. Does
   * nothing before setImage(), or while the GPU context is lost.
   */
  render(blocks: readonly Block[]): Promise<RenderResult | null> {
    const rendering = this.run(blocks)
    this.rendering = rendering
    return rendering
  }

  private async run(blocks: readonly Block[]): Promise<RenderResult | null> {
    if (this.isContextLost || !this.source || !this.chain) return null
    const chain = this.chain
    try {
      const result = await chain.run(this.source, blocks)
      // Outdated run, or the context was lost/restored while a CPU step waited.
      if (!result || chain !== this.chain || this.isContextLost) return null
      this.result = result
      this.show()
      const { width, height, region, meta } = result
      return { width, height, region, limitedBlocks: meta.limitedBlocks ?? [], usedPalettes: meta.usedPalettes ?? {} }
    } catch (e) {
      // A context loss mid-render makes GL calls fail; wait for the restore event instead of showing a shader error.
      if (e instanceof GLContextLostError || this.gl.isContextLost()) return null
      throw e
    }
  }

  /** Switches between the pipeline's result and the image without any effects. */
  setShowOriginal(showOriginal: boolean) {
    this.showOriginal = showOriginal
    this.show()
  }

  private show() {
    if (this.isContextLost || !this.displayProgram) return
    const frame = this.showOriginal ? this.source : this.result
    if (frame) this.display(frame)
  }

  /** The display pass: draws `frame` to the canvas, one canvas pixel per texel. */
  private display({ texture, width, height }: GLFrame) {
    const gl = this.gl
    this.resize(width, height)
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
   * The pipeline's result as a PNG, at the size the last block left it:
   * exactly the pixels the preview shows (also while the original is shown).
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
  async toPng(): Promise<Blob> {
    // Saving right after an edit has to include that edit. A new render() can
    // start while we wait, so wait until there is no newer one.
    let latest
    do {
      latest = this.rendering
      await latest
    } while (latest !== this.rendering)

    // A lost context draws nothing, which would save an empty image.
    if (this.isContextLost || !this.displayProgram) {
      throw new Error("Couldn't save: the GPU was reset. Wait a moment for the preview to come back, or reload the page.")
    }
    if (!this.result) throw new Error("Couldn't save: there is no result yet.")

    this.display(this.result)
    const canvas = this.gl.canvas as HTMLCanvasElement
    const blob = new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Couldn't save: the browser failed to create the PNG."))),
        'image/png',
      )
    })
    this.show() // back to the original, if that was showing
    return blob
  }

  /**
   * Frees this renderer's GPU objects. Deliberately leaves the context alive:
   * the same canvas hands back the same context, so React's StrictMode
   * remount can build a new Renderer on it (see context.ts).
   */
  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
    this.teardownContext()
  }

  /** Builds the display program, upload state and pipeline runner on a live context. */
  private setupContext() {
    const gl = this.gl
    const displayProgram = createProgram(gl, {
      vertex: FULLSCREEN_VERTEX_SHADER,
      fragment: DISPLAY_FRAGMENT_SHADER,
    })
    gl.useProgram(displayProgram)
    gl.uniform1i(gl.getUniformLocation(displayProgram, 'u_image'), 0) // texture unit 0

    // Upload rules for our pixel conventions: no Y flip, no premultiplying.
    // ImageBitmaps ignore these two flags (their own createImageBitmap
    // options apply instead, see sourceImage.ts), but other sources, such as
    // ImageData from CPU steps later, follow them. Set explicitly so it never
    // depends on a default.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)

    this.displayProgram = displayProgram
    this.runner = new BlockRunner(gl)
    this.chain = new BlockChain(this.runner)
  }

  /** Drops every GPU object and cancels any in-flight run. Safe to call when the context is lost. */
  private teardownContext() {
    this.deleteImages()
    this.runner?.dispose()
    this.runner = null
    this.chain = null
    if (this.displayProgram) {
      this.gl.deleteProgram(this.displayProgram)
      this.displayProgram = null
    }
  }

  private readonly handleContextLost = (event: Event) => {
    // Calling preventDefault() tells the browser we can rebuild our GPU state
    // and want it to restore the context when possible.
    event.preventDefault()
    this.contextLost = true
    this.teardownContext()
    this.callbacks.onContextLost?.()
  }

  private readonly handleContextRestored = () => {
    // Start clean: every old texture, framebuffer and program belongs to the lost context.
    this.teardownContext()
    if (this.gl.isContextLost()) {
      this.contextLost = true
      return
    }
    try {
      this.setupContext()
    } catch (e) {
      if (e instanceof GLContextLostError || this.gl.isContextLost()) {
        this.contextLost = true
        return
      }
      this.callbacks.onRestoreError?.(e)
      return
    }
    this.contextLost = false
    this.callbacks.onContextRestored?.()
  }

  private deleteImages() {
    this.chain?.reset()
    this.result = null
    if (this.source) {
      this.gl.deleteTexture(this.source.texture)
      this.source = null
    }
  }

  /** Sets the canvas's real pixel size: what the GPU draws into. Its size on screen is separate (CSS). */
  private resize(width: number, height: number) {
    const canvas = this.gl.canvas
    // Assigning width/height clears the canvas, even to the same value, so only do it on a real change.
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }
}
