// The GPU half of running a pipeline: draws one block into a new texture.
// pipeline/chain.ts decides which blocks to run, and when to free the textures.

import type { Block } from '../pipeline/block'
import type { ChainHost } from '../pipeline/chain'
import { MAX_WORKING_SIZE } from '../image/sourceImage'
import type { AnyEffect } from '../pipeline/effect'
import { type Frame, regionOf } from '../pipeline/frame'
import { EffectProgram } from './effectProgram'
import { createRenderTarget, deleteRenderTarget, type RenderTarget } from './renderTarget'
import { TargetPool } from './targetPool'

/** A frame, plus what is needed to draw into it and free it. */
export interface GLFrame extends Frame {
  /** null for the source image, which is uploaded instead of drawn. */
  readonly target: RenderTarget | null
}

/** Unused textures to keep for the next run: at most 16 MB each, since the working size is at most 2048 px. */
const MAX_FREE_TARGETS = 4

export class BlockRunner implements ChainHost<GLFrame> {
  private readonly gl: WebGL2RenderingContext
  /**
   * Compiled effect passes, by their GLSL code. Compiling can take many
   * milliseconds, so each pass is compiled once, when it is first drawn.
   */
  private readonly programs = new Map<string, EffectProgram>()
  private readonly pool: TargetPool<RenderTarget>
  private original: WebGLTexture | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.pool = new TargetPool({
      create: (width, height) => createRenderTarget(gl, width, height),
      destroy: (target) => deleteRenderTarget(gl, target),
      maxFree: MAX_FREE_TARGETS,
    })
  }

  /** Sets the texture blocks see as ORIGINAL. The caller keeps owning it. */
  setOriginal(texture: WebGLTexture | null) {
    this.original = texture
  }

  /**
   * Runs the block's steps in order. Within a block, PREV means the previous
   * *step's* output, and only the first step sees the block's own input. So a
   * blur can be two cheap steps (rows, then columns) instead of one slow one.
   * Throws a ShaderError if a step doesn't compile.
   */
  async run(block: Block, input: GLFrame): Promise<GLFrame> {
    const { effect } = block
    // No effect needs this yet (task 3.5).
    if (effect.analyze) throw new Error(`"${effect.name}" needs analyze(), which the engine can't run yet.`)

    let frame = input
    for (const step of effect.steps) {
      const prev = frame
      try {
        frame = this.runStep(block, step, prev)
      } finally {
        // Nobody else sees the images between two steps. Free them even if a step fails.
        if (prev !== input) this.release(prev)
      }
    }
    return frame
  }

  private runStep({ effect, params }: Block, step: AnyEffect['steps'][number], input: GLFrame): GLFrame {
    const { gl } = this
    // No effect needs this yet (context.md → CPU steps).
    if (step.kind === 'cpu') throw new Error(`"${effect.name}" has a CPU step, which the engine can't run yet.`)

    // Everything that can fail comes before taking an output from the pool, so
    // there is never a half-finished one to give back.
    const program = this.program(step.pass.fragment)
    const context = { params, analysis: undefined, input: { width: input.width, height: input.height } }
    const size = step.pass.size?.(context)
    const { width, height } = size ?? input
    if (!isAllowedSize(width) || !isAllowedSize(height)) {
      throw new Error(`"${effect.name}" asked for an output of ${width} × ${height} px.`)
    }
    const uniforms = step.pass.uniforms({ ...context, width, height })

    const target = this.pool.acquire(width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    // Wipes the pixels of its previous use. Normally the draw replaces them all,
    // but a shader can skip pixels with `discard`.
    gl.clear(gl.COLOR_BUFFER_BIT)
    program.draw({ prev: input.texture, original: this.original ?? input.texture, width, height }, uniforms)
    const region = size?.start ? regionOf({ ...size.start, width, height }, input, input.region) : input.region
    return { texture: target.texture, width, height, region, meta: input.meta, target }
  }

  release({ target }: GLFrame) {
    if (target) this.pool.release(target)
  }

  /** Every frame must have been released before this. */
  dispose() {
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
