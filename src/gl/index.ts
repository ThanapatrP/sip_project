// The GL module's public surface. Everything else in the app imports from here.
export { createContext, GLContextLostError, GLUnavailableError } from './context'
export { compileShader, createEffectProgram, createProgram, ShaderError, type ShaderStage } from './shader'
export type { ShaderDiagnostic } from './shaderLog'
export { FULLSCREEN_VERTEX_SHADER } from './fullscreen'
export { Renderer, type RendererCallbacks, type RenderResult } from './renderer'
export { sampleBitmap } from './sampleBitmap'
