// One effect pass, compiled and ready to draw. It knows nothing about any
// particular effect: the linked program itself can list its uniforms and their
// types, so an effect only has to give values by name.

import type { Uniforms } from '../pipeline/effect'
import { createEffectProgram } from './shader'

// The texture units the built-in samplers read from. A sampler uniform holds
// a unit number, not a texture: the shader reads whatever is bound to that
// unit at draw time.
const PREV_UNIT = 0
const ORIGINAL_UNIT = 1
const INPUT_UNIT = 2

export interface Builtins {
  prev: WebGLTexture
  original: WebGLTexture
  /** For effects that declare `uniform sampler2D INPUT` (pipeline/effect.ts). */
  input: WebGLTexture
  /** Output size in pixels. */
  width: number
  height: number
}

interface UniformSlot {
  /** Looked up once: the lookup is a string search, too slow to repeat on every draw. */
  location: WebGLUniformLocation
  /** A GL type constant, e.g. gl.FLOAT_VEC3. */
  type: number
}

export class EffectProgram {
  private readonly gl: WebGL2RenderingContext
  private readonly program: WebGLProgram
  private readonly slots = new Map<string, UniformSlot>()

  /** Throws a ShaderError if `fragment` doesn't compile. */
  constructor(gl: WebGL2RenderingContext, fragment: string) {
    this.gl = gl
    this.program = createEffectProgram(gl, fragment)

    const count = gl.getProgramParameter(this.program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(this.program, i)
      const location = info && gl.getUniformLocation(this.program, info.name)
      // An array is listed under the name of its first element: "u_palette[0]".
      if (info && location) this.slots.set(info.name.replace(/\[0\]$/, ''), { location, type: info.type })
    }

    gl.useProgram(this.program)
    this.set('PREV', PREV_UNIT)
    this.set('ORIGINAL', ORIGINAL_UNIT)
    this.set('INPUT', INPUT_UNIT)
  }

  /** Draws this pass into whatever framebuffer is bound. */
  draw({ prev, original, input, width, height }: Builtins, uniforms: Uniforms) {
    const gl = this.gl
    gl.useProgram(this.program)
    // The effect's own values go first, so they can never replace a built-in.
    for (const [name, value] of Object.entries(uniforms)) this.set(name, value)
    this.set('RESOLUTION', [width, height])
    this.set('PIXEL_SIZE', [1 / width, 1 / height])
    // TIME is never set, so it stays 0: right for still images.

    gl.activeTexture(gl.TEXTURE0 + INPUT_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, input)
    gl.activeTexture(gl.TEXTURE0 + ORIGINAL_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, original)
    gl.activeTexture(gl.TEXTURE0 + PREV_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, prev)
    // The viewport maps clip space (-1…1) onto the output's pixels. It isn't
    // part of the framebuffer, so every pass sets its own.
    gl.viewport(0, 0, width, height)
    // Three vertices, no vertex buffer: the vertex shader computes the corners from gl_VertexID.
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose() {
    this.gl.deleteProgram(this.program)
  }

  private set(name: string, value: Uniforms[string]) {
    const slot = this.slots.get(name)
    // Not an error: the compiler removes uniforms the shader never uses.
    // Misspelled names are caught by effects/registry.test.ts.
    if (!slot) return
    const { gl } = this
    const { location, type } = slot
    // The …v functions take a flat list and fill as many elements as it has, so
    // a palette of 16 colors can go into an array of 32.
    const list = typeof value === 'object' ? value : [Number(value)]
    switch (type) {
      case gl.FLOAT:
        return gl.uniform1fv(location, list)
      case gl.FLOAT_VEC2:
        return gl.uniform2fv(location, list)
      case gl.FLOAT_VEC3:
        return gl.uniform3fv(location, list)
      case gl.FLOAT_VEC4:
        return gl.uniform4fv(location, list)
      case gl.INT:
      case gl.BOOL:
      case gl.SAMPLER_2D:
        return gl.uniform1iv(location, Array.from(list))
      case gl.INT_VEC2:
        return gl.uniform2iv(location, Array.from(list))
      case gl.INT_VEC3:
        return gl.uniform3iv(location, Array.from(list))
      case gl.INT_VEC4:
        return gl.uniform4iv(location, Array.from(list))
      default:
        // Matrices and unsigned ints: nothing needs them yet.
        throw new Error(`Uniform "${name}" has a type the engine can't set yet.`)
    }
  }
}
