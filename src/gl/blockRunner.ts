// The GPU half of running a pipeline: draws one block into a new texture. For
// CPU steps it reads the pixels back, and uploads what the step returns.
// pipeline/chain.ts decides which blocks to run, and when to free the textures.

import type { Block } from '../pipeline/block'
import type { ChainHost } from '../pipeline/chain'
import { MAX_WORKING_SIZE, workingSize } from '../image/sourceImage'
import type { AnyEffect, CpuImage, CpuStep, ImageSample, ShaderPass } from '../pipeline/effect'
import { type Frame, regionOf, type Size, WHOLE_IMAGE } from '../pipeline/frame'
import { GLContextLostError } from './context'
import { EffectProgram } from './effectProgram'
import { SAMPLE_FRAGMENT, SAMPLE_SIZE } from './glsl/sample'
import { createRenderTarget, deleteRenderTarget, type RenderTarget } from './renderTarget'
import { TargetPool } from './targetPool'

/** A frame, plus what is needed to draw into it and free it. */
export interface GLFrame extends Frame {
  /** null for the source image, which is uploaded instead of drawn. */
  readonly target: RenderTarget | null
  /** What blocks reading this frame get as ORIGINAL. Always the same size as the frame. */
  readonly original: Original
}

/**
 * The source image after the size blocks so far, but without any other effect
 * (context.md → Size blocks). Only size steps make a new one; all frames after
 * that share it. So it counts its users, and is freed with the last of them.
 */
interface Original {
  readonly texture: WebGLTexture
  /** null while it is still the untouched source image, which the renderer owns. */
  readonly target: RenderTarget | null
  users: number
}

/** The first frame of a pipeline, from an uploaded texture. The caller keeps owning the texture. */
export function sourceFrame(texture: WebGLTexture, width: number, height: number): GLFrame {
  const original = { texture, target: null, users: 1 }
  return { texture, width, height, region: WHOLE_IMAGE, meta: {}, target: null, original }
}

/** Unused textures to keep for the next run: at most 16 MB each, since the working size is at most 2048 px. */
const MAX_FREE_TARGETS = 4

export class BlockRunner implements ChainHost<GLFrame> {
  private readonly gl: WebGL2RenderingContext
  private disposed = false
  /**
   * Compiled effect passes, by their GLSL code. Compiling can take many
   * milliseconds, so each pass is compiled once, when it is first drawn.
   */
  private readonly programs = new Map<string, EffectProgram>()
  private readonly pool: TargetPool<RenderTarget>
  /**
   * The last analysis of each image, so that a slider that has nothing to do
   * with it doesn't start it again. A WeakMap forgets an image's entry by
   * itself once nobody uses that image any more.
   */
  private readonly analyses = new WeakMap<GLFrame, { effect: AnyEffect; params: Block['params']; result: unknown }>()
  /** The same for CPU steps that list what they use. Up to 16 MB per image. */
  private readonly cpuResults = new WeakMap<
    GLFrame,
    { step: CpuStep<Block['params'], unknown>; params: Block['params']; data: Uint8ClampedArray }
  >()

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.pool = new TargetPool({
      create: (width, height) => createRenderTarget(gl, width, height),
      destroy: (target) => deleteRenderTarget(gl, target),
      maxFree: MAX_FREE_TARGETS,
    })
  }

  /**
   * Runs the block's steps in order. Within a block, PREV means the previous
   * *step's* output, and only the first step sees the block's own input. So a
   * blur can be two cheap steps (rows, then columns) instead of one slow one.
   *
   * Later steps can still get at the picture itself, as INPUT: the block's input
   * or, after a step that changed the size, what that step made of it. So INPUT
   * always has the same size as PREV.
   * Throws a ShaderError if a step doesn't compile.
   */
  async run(block: Block, input: GLFrame, isCurrent: () => boolean): Promise<GLFrame | null> {
    let analysis: unknown
    if (block.effect.analyze) {
      analysis = await this.analyze(block, input)
      // A newer run may have started while we waited, and may have freed `input`.
      if (!isCurrent()) return null
    }
    const output = await this.runSteps(block, input, analysis, isCurrent)
    if (!output) return null
    const palette = block.effect.palette?.({ params: block.params, analysis })
    if (!palette) return output
    const meta = {
      ...output.meta,
      usedPalettes: { ...output.meta.usedPalettes, [block.id]: palette },
      palette: palette.isLocked ? palette.colors : output.meta.palette,
    }
    return { ...output, meta }
  }

  /** Only waits for CPU steps. Returns null if a newer run started meanwhile. */
  private async runSteps(
    block: Block,
    input: GLFrame,
    analysis: unknown,
    isCurrent: () => boolean,
  ): Promise<GLFrame | null> {
    let prev = input
    let base = input // what steps get as INPUT
    let result: GLFrame | null = null
    try {
      for (const step of block.effect.steps) {
        let output: GLFrame
        if (step.kind === 'cpu') {
          if (step.isIdle?.(block.params)) continue
          const data = await this.runCpuStep(step, block, prev, prev === input, analysis)
          // `input` may have been freed while we waited.
          if (!isCurrent()) return null
          output = this.upload(data, prev, block.effect.name)
        } else {
          output = this.runPass(block, analysis, step.pass, prev, base, input)
        }
        const used = new Set([prev, base])
        prev = output
        if (step.kind === 'gpu' && step.pass.size) base = output
        for (const frame of used) if (frame !== base && frame !== input) this.release(frame)
      }
      result = prev
      return result
    } finally {
      // Nobody else sees the images between two steps. Free the last ones, also if a step fails.
      for (const frame of new Set([prev, base])) if (frame !== result && frame !== input) this.release(frame)
    }
  }

  /** The step's result, or the one from last time if nothing it depends on has changed. */
  private async runCpuStep(
    step: CpuStep<Block['params'], unknown>,
    { params }: Block,
    prev: GLFrame,
    isFirst: boolean,
    analysis: unknown,
  ): Promise<Uint8ClampedArray> {
    const { uses } = step
    const known = this.cpuResults.get(prev)
    if (uses && known?.step === step && uses.every((name) => known.params[name] === params[name])) return known.data
    const data = await step.run(this.readPixels(prev), { params, analysis, region: prev.region })
    // Only for the block's input: images between two steps are new every time.
    if (uses && isFirst) this.cpuResults.set(prev, { step, params, data })
    return data
  }

  /** All pixels of a frame, in normal memory. Waits until the GPU has finished everything so far. */
  private readPixels({ texture, width, height }: GLFrame): CpuImage {
    const { gl } = this
    // Reading needs a framebuffer, and the source image has none of its own.
    const framebuffer = gl.createFramebuffer()
    if (!framebuffer) {
      throw gl.isContextLost() ? new GLContextLostError() : new Error('Could not create a framebuffer.')
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    const data = new Uint8ClampedArray(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    gl.deleteFramebuffer(framebuffer)
    return { width, height, data }
  }

  /** The result of a CPU step as a frame: `input` with other pixels. */
  private upload(data: Uint8ClampedArray, input: GLFrame, name: string): GLFrame {
    const { gl } = this
    const { width, height } = input
    if (data.length !== width * height * 4) throw new Error(`"${name}" returned an image of the wrong size.`)
    const target = this.pool.acquire(width, height)
    gl.bindTexture(gl.TEXTURE_2D, target.texture)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    input.original.users++
    return { ...input, texture: target.texture, target }
  }

  private runPass(
    { id, effect, params }: Block,
    analysis: unknown,
    pass: ShaderPass<Block['params'], unknown>,
    input: GLFrame,
    base: GLFrame,
    blockInput: Size,
  ): GLFrame {
    const { gl } = this
    // Everything that can fail comes before taking an output from the pool, so
    // there is never a half-finished one to give back.
    const program = this.program(pass.fragment)
    const context = {
      params,
      analysis,
      input: { width: input.width, height: input.height },
      blockInput: { width: blockInput.width, height: blockInput.height },
    }
    const size = pass.size?.(context)
    const { width, height } = size ?? input
    if (!isAllowedSize(width) || !isAllowedSize(height)) {
      throw new Error(`"${effect.name}" asked for an output of ${width} × ${height} px.`)
    }
    const uniforms = pass.uniforms({ ...context, width, height })

    const draw = (prev: WebGLTexture, base: WebGLTexture): RenderTarget => {
      const target = this.pool.acquire(width, height)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
      // Wipes the pixels of its previous use. Normally the draw replaces them all,
      // but a shader can skip pixels with `discard`.
      gl.clear(gl.COLOR_BUFFER_BIT)
      program.draw({ prev, input: base, original: input.original.texture, width, height }, uniforms)
      return target
    }

    const target = draw(input.texture, base.texture)
    // A size step runs a second time, on ORIGINAL. That one is as big as the
    // input, so exactly the same thing happens to it, and the two still line up.
    let { original } = input
    if (size) {
      const resized = draw(original.texture, original.texture)
      original = { texture: resized.texture, target: resized, users: 0 }
    }
    original.users++
    const region = size?.start ? regionOf({ ...size.start, width, height }, input, input.region) : input.region
    const meta = size?.isLimited
      ? { ...input.meta, limitedBlocks: [...(input.meta.limitedBlocks ?? []), id] }
      : input.meta
    return { texture: target.texture, width, height, region, meta, target, original }
  }

  /** The effect's analysis of `input`, or the one from last time if nothing it depends on has changed. */
  private async analyze({ effect, params }: Block, input: GLFrame): Promise<unknown> {
    const known = this.analyses.get(input)
    const uses = effect.analyzeParams ?? Object.keys(params)
    if (known?.effect === effect && uses.every((name) => known.params[name] === params[name])) return known.result

    const result = await effect.analyze!(this.sample(input), params, input.meta)
    this.analyses.set(input, { effect, params, result })
    return result
  }

  /** A small copy of an image, in normal memory. */
  sample({ texture, width: fullWidth, height: fullHeight }: GLFrame): ImageSample {
    const { gl } = this
    const { width, height } = workingSize(fullWidth, fullHeight, SAMPLE_SIZE)
    const program = this.program(SAMPLE_FRAGMENT)
    const target = this.pool.acquire(width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    program.draw({ prev: texture, input: texture, original: texture, width, height }, {})
    // Waits until the GPU has finished everything so far. That is why the copy
    // is small, and why analyses are remembered.
    const data = new Uint8ClampedArray(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    this.pool.release(target)
    return { width, height, data }
  }

  release({ target, original }: GLFrame) {
    // An async CPU step can finish its `finally` block after a context loss
    // already tore this runner down; ignore it so dead handles aren't touched.
    if (this.disposed) return
    if (target) this.pool.release(target)
    if (--original.users === 0 && original.target) this.pool.release(original.target)
  }

  /** Every frame must have been released before this. */
  dispose() {
    this.disposed = true
    this.pool.clear()
    for (const program of this.programs.values()) program.dispose()
    this.programs.clear()
  }

  private program(fragment: string): EffectProgram {
    let program = this.programs.get(fragment)
    if (!program) {
      program = new EffectProgram(this.gl, fragment)
      this.programs.set(fragment, program)
    }
    return program
  }
}

/** A mistake in an effect should give a clear error, not a failed texture (context.md → Size blocks). */
function isAllowedSize(side: number): boolean {
  return Number.isInteger(side) && side >= 1 && side <= MAX_WORKING_SIZE
}
