// Compiling shaders and linking them into programs.
//
// A WebGL program is two small GPU programs:
//  - the vertex shader runs once per corner of the shape being drawn and says
//    where it lands on screen;
//  - the fragment shader runs once per pixel the shape covers and returns
//    that pixel's color. All our effects are fragment shaders.
// Each one is compiled separately, then the two are linked: the linker
// checks that what the vertex shader outputs matches what the fragment
// shader reads.

import { GLContextLostError } from './context'
import { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
import { effectFragmentShader } from './glsl/header'
import { parseShaderLog, type ShaderDiagnostic } from './shaderLog'

export type ShaderStage = 'vertex' | 'fragment'

/** A shader failed to compile, or a program failed to link. */
export class ShaderError extends Error {
  readonly stage: ShaderStage | 'link'
  readonly diagnostics: ShaderDiagnostic[]
  /** The raw compiler or linker log, for anything the parser missed. */
  readonly log: string
  /** The source that failed to compile, for showing the lines around an error. Not set for link errors. */
  readonly source?: string

  constructor(stage: ShaderStage | 'link', log: string, source?: string) {
    const diagnostics = parseShaderLog(log)
    super(`${STAGE_LABEL[stage]} failed: ${diagnostics[0]?.message ?? 'no details from the driver'}`)
    this.name = 'ShaderError'
    this.stage = stage
    this.diagnostics = diagnostics
    this.log = log
    this.source = source
  }
}

const STAGE_LABEL = {
  vertex: 'Vertex shader compile',
  fragment: 'Fragment shader compile',
  link: 'Program link',
} as const

export function compileShader(gl: WebGL2RenderingContext, stage: ShaderStage, source: string): WebGLShader {
  const shader = gl.createShader(stage === 'vertex' ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER)
  // createShader returns null when the GPU context has been lost.
  if (!shader) {
    if (gl.isContextLost()) throw new GLContextLostError()
    throw new Error('Could not create a shader.')
  }
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? ''
    gl.deleteShader(shader)
    // A lost context makes getShaderParameter return false/null with an empty
    // log; report that instead of a misleading compile error.
    if (gl.isContextLost()) throw new GLContextLostError()
    throw new ShaderError(stage, log, source)
  }
  return shader
}

/**
 * Compiles both shaders and links them. Throws a ShaderError on failure.
 * The caller owns the returned program and must `gl.deleteProgram` it when done.
 */
export function createProgram(
  gl: WebGL2RenderingContext,
  sources: { vertex: string; fragment: string },
): WebGLProgram {
  const vertex = compileShader(gl, 'vertex', sources.vertex)
  let fragment: WebGLShader
  try {
    fragment = compileShader(gl, 'fragment', sources.fragment)
  } catch (e) {
    gl.deleteShader(vertex)
    throw e
  }

  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    if (gl.isContextLost()) throw new GLContextLostError()
    throw new Error('Could not create a shader program.')
  }
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)

  // The linked program keeps its own copy of the compiled code, so the shader
  // objects aren't needed any more. Detaching first lets the GPU free them now
  // instead of when the program is deleted.
  gl.detachShader(program, vertex)
  gl.detachShader(program, fragment)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? ''
    gl.deleteProgram(program)
    if (gl.isContextLost()) throw new GLContextLostError()
    throw new ShaderError('link', log)
  }
  return program
}

/**
 * Builds the program for one effect pass from its code: just `void fragment()`
 * and whatever it needs, no header (see glsl/header.ts).
 */
export function createEffectProgram(gl: WebGL2RenderingContext, code: string): WebGLProgram {
  try {
    return createProgram(gl, { vertex: FULLSCREEN_VERTEX_SHADER, fragment: effectFragmentShader(code) })
  } catch (e) {
    // The line numbers in the log count from the start of `code`, so the error
    // has to carry `code` too, not the full source with the header in front.
    if (e instanceof ShaderError && e.stage === 'fragment') throw new ShaderError('fragment', e.log, code)
    throw e
  }
}
