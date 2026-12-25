// The GPU half of running a pipeline: draws one block into a new texture.
// pipeline/chain.ts decides which blocks to run, and when to free the textures.

import type { Block } from '../pipeline/block'
import type { ChainHost } from '../pipeline/chain'
import type { Frame } from '../pipeline/frame'
import { EffectProgram } from './effectProgram'
import { createRenderTarget, deleteRenderTarget, type RenderTarget } from './renderTarget'

/** A frame, plus what is needed to draw into it and free it. */
export interface GLFrame extends Frame {
  /** null for the source image, which is uploaded instead of drawn. */
  readonly target: RenderTarget | null
}

export class BlockRunner implements ChainHost<GLFrame> {
  private readonly gl: WebGL2RenderingContext
  /**
   * Compiled effect passes, by their GLSL code. Compiling can take many
   * milliseconds, so each pass is compiled once, when it is first drawn.
   */
  private readonly programs = new Map<string, EffectProgram>()
  private original: WebGLTexture | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
  }

  /** Sets the texture blocks see as ORIGINAL. The caller keeps owning it. */
  setOriginal(texture: WebGLTexture | null) {
    this.original = texture
  }

  /** Runs only the block's first step, until task 2.5. Throws a ShaderError if it doesn't compile. */
  async run({ effect, params }: Block, input: GLFrame): Promise<GLFrame> {
    const { gl } = this
    const { width, height } = input
    const [step] = effect.steps
    // No effect needs these yet (context.md → CPU steps, and task 3.5).
    if (step.kind !== 'gpu' || effect.analyze) throw new Error(`The engine can't run "${effect.name}" yet.`)

    // Everything that can fail comes before creating the output, so there is
    // never a half-finished texture to clean up.
    const program = this.program(step.pass.fragment)
    const uniforms = step.pass.uniforms({ params, analysis: undefined, width, height })

    const target = createRenderTarget(gl, width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    program.draw({ prev: input.texture, original: this.original ?? input.texture, width, height }, uniforms)
    return { texture: target.texture, width, height, meta: input.meta, target }
  }

  release({ target }: GLFrame) {
    if (target) deleteRenderTarget(this.gl, target)
  }

  dispose() {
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
