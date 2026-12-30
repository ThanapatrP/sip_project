import { describe, expect, it, vi } from 'vitest'
import { createBlock } from '../pipeline/block'
import { defineEffect } from '../pipeline/effect'
import { ShaderError } from './shader'
import { Renderer } from './renderer'

interface Handle {
  readonly kind: 'shader' | 'program' | 'texture' | 'framebuffer'
  readonly generation: number
  deleted: boolean
}

const GPU_EFFECT = defineEffect({
  id: 'test-gpu',
  name: 'Test GPU',
  version: 1,
  params: {},
  steps: [{ kind: 'gpu', pass: { fragment: 'void fragment() { COLOR = texture(PREV, UV); }', uniforms: () => ({}) } }],
})

/** A fake canvas + WebGL2 context that tracks handle generations across context losses. */
function createFakeCanvas(options: { startLost?: boolean; failCompileOnGeneration?: number } = {}) {
  let lost = options.startLost ?? false
  let generation = 1
  let activeProgram: Handle | null = null
  let activeTexture: Handle | null = null
  let activeFramebuffer: Handle | null = null
  const pixelStoreCalls: { generation: number; pname: number; param: boolean }[] = []
  const listeners = new Map<string, Set<(event: Event) => void>>()
  let draws = 0

  const assertLive = (handle: Handle | null, op: string) => {
    if (!handle || lost) return
    if (handle.generation !== generation) {
      throw new Error(`${op} used a stale ${handle.kind} from generation ${handle.generation} on generation ${generation}`)
    }
    if (handle.deleted) {
      throw new Error(`${op} used a deleted ${handle.kind}`)
    }
  }

  const make = (kind: Handle['kind']): Handle | null => (lost ? null : { kind, generation, deleted: false })

  const canvas = {
    width: 0,
    height: 0,
    getContext(id: string) {
      return id === 'webgl2' ? gl : null
    },
    addEventListener(type: string, fn: (event: Event) => void) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn)
    },
    removeEventListener(type: string, fn: (event: Event) => void) {
      listeners.get(type)?.delete(fn)
    },
    toBlob(callback: (blob: Blob | null) => void) {
      callback(new Blob(['png'], { type: 'image/png' }))
    },
  }

  const gl = {
    canvas,
    get drawingBufferWidth() {
      return canvas.width
    },
    get drawingBufferHeight() {
      return canvas.height
    },
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ACTIVE_UNIFORMS: 0x8b86,
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600,
    CLAMP_TO_EDGE: 0x812f,
    RGBA: 0x1908,
    RGBA8: 0x8058,
    UNSIGNED_BYTE: 0x1401,
    FRAMEBUFFER: 0x8d40,
    COLOR_ATTACHMENT0: 0x8ce0,
    COLOR_BUFFER_BIT: 0x4000,
    TRIANGLES: 0x0004,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,

    isContextLost: () => lost,
    createShader: () => make('shader'),
    shaderSource() {},
    compileShader() {},
    getShaderParameter(shader: Handle, pname: number) {
      if (lost || pname !== gl.COMPILE_STATUS) return false
      assertLive(shader, 'getShaderParameter')
      return options.failCompileOnGeneration !== generation
    },
    getShaderInfoLog: () => (options.failCompileOnGeneration === generation ? 'ERROR: 0:1: forced failure' : ''),
    deleteShader(shader: Handle | null) {
      if (shader && !lost) shader.deleted = true
    },

    createProgram: () => make('program'),
    attachShader(program: Handle, shader: Handle) {
      assertLive(program, 'attachShader')
      assertLive(shader, 'attachShader')
    },
    detachShader() {},
    linkProgram(program: Handle) {
      assertLive(program, 'linkProgram')
    },
    getProgramParameter(program: Handle, pname: number) {
      if (lost) return pname === gl.LINK_STATUS ? false : 0
      assertLive(program, 'getProgramParameter')
      if (pname === gl.LINK_STATUS) return true
      if (pname === gl.ACTIVE_UNIFORMS) return 0
      return 0
    },
    getProgramInfoLog: () => '',
    deleteProgram(program: Handle | null) {
      if (program && !lost) program.deleted = true
    },
    useProgram(program: Handle | null) {
      assertLive(program, 'useProgram')
      activeProgram = program
    },
    getUniformLocation(program: Handle, name: string) {
      if (lost) return null
      assertLive(program, 'getUniformLocation')
      return { name, generation }
    },
    uniform1i() {},

    createTexture: () => make('texture'),
    bindTexture(_target: number, texture: Handle | null) {
      assertLive(texture, 'bindTexture')
      activeTexture = texture
    },
    texStorage2D() {},
    texParameteri() {},
    texSubImage2D() {},
    deleteTexture(texture: Handle | null) {
      if (texture && !lost) texture.deleted = true
    },
    activeTexture() {},

    createFramebuffer: () => make('framebuffer'),
    bindFramebuffer(_target: number, framebuffer: Handle | null) {
      assertLive(framebuffer, 'bindFramebuffer')
      activeFramebuffer = framebuffer
    },
    framebufferTexture2D(_t: number, _a: number, _tt: number, texture: Handle | null) {
      assertLive(texture, 'framebufferTexture2D')
    },
    deleteFramebuffer(framebuffer: Handle | null) {
      if (framebuffer && !lost) framebuffer.deleted = true
    },

    pixelStorei(pname: number, param: boolean) {
      if (!lost) pixelStoreCalls.push({ generation, pname, param })
    },
    viewport() {},
    clear() {},
    readPixels() {},
    drawArrays() {
      assertLive(activeProgram, 'drawArrays(program)')
      assertLive(activeTexture, 'drawArrays(texture)')
      assertLive(activeFramebuffer, 'drawArrays(framebuffer)')
      if (!lost) draws++
    },
  }

  const dispatch = (type: string) => {
    let defaultPrevented = false
    const event = {
      type,
      preventDefault() {
        defaultPrevented = true
      },
    } as Event
    for (const fn of [...(listeners.get(type) ?? [])]) fn(event)
    return { defaultPrevented }
  }

  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    gl,
    get draws() {
      return draws
    },
    get listenerCount() {
      return (listeners.get('webglcontextlost')?.size ?? 0) + (listeners.get('webglcontextrestored')?.size ?? 0)
    },
    pixelStoreCalls,
    /** Marks the context lost without firing the event yet (browsers can set isContextLost before the event task). */
    dropContext() {
      lost = true
      activeProgram = null
      activeTexture = null
      activeFramebuffer = null
    },
    loseContext() {
      this.dropContext()
      return dispatch('webglcontextlost')
    },
    restoreContext() {
      lost = false
      generation++
      dispatch('webglcontextrestored')
    },
  }
}

const fakeBitmap = (width = 64, height = 48) => ({ width, height }) as ImageBitmap

describe('Renderer context loss recovery', () => {
  it('prevents default on webglcontextlost, rebuilds all GPU state on restore, and never reuses stale handles', async () => {
    const fake = createFakeCanvas()
    const onContextLost = vi.fn()
    const onContextRestored = vi.fn()
    const renderer = new Renderer(fake.canvas, { onContextLost, onContextRestored })

    const block = createBlock(GPU_EFFECT)
    renderer.setImage(fakeBitmap(64, 48))
    const before = await renderer.render([block])
    expect(before).toMatchObject({ width: 64, height: 48 })

    const { defaultPrevented } = fake.loseContext()
    expect(defaultPrevented).toBe(true)
    expect(renderer.isContextLost).toBe(true)
    expect(onContextLost).toHaveBeenCalledTimes(1)

    // Calls while lost are safely ignored instead of throwing shader errors.
    renderer.setImage(fakeBitmap(32, 32))
    expect(await renderer.render([block])).toBeNull()
    renderer.setShowOriginal(true)
    await expect(renderer.toPng()).rejects.toThrow(/GPU was reset/)

    fake.restoreContext()
    expect(renderer.isContextLost).toBe(false)
    expect(onContextRestored).toHaveBeenCalledTimes(1)
    // Upload conventions are re-applied on the restored context (generation 2).
    expect(fake.pixelStoreCalls.filter((c) => c.generation === 2)).toEqual([
      { generation: 2, pname: fake.gl.UNPACK_FLIP_Y_WEBGL, param: false },
      { generation: 2, pname: fake.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, param: false },
    ])

    // Re-uploading and re-rendering on the restored context must only touch generation 2 handles.
    renderer.setShowOriginal(false)
    renderer.setImage(fakeBitmap(32, 32))
    const after = await renderer.render([block])
    expect(after).toMatchObject({ width: 32, height: 32 })
    await expect(renderer.toPng()).resolves.toBeInstanceOf(Blob)

    renderer.dispose()
  })

  it('discards an in-flight CPU step that resolves after context loss and restore without polluting the new pool', async () => {
    const fake = createFakeCanvas()
    const renderer = new Renderer(fake.canvas)

    let resolveCpu!: (data: Uint8ClampedArray<ArrayBuffer>) => void
    const slowEffect = defineEffect({
      id: 'slow-cpu',
      name: 'Slow CPU',
      version: 1,
      params: {},
      steps: [
        // Step 1 allocates an intermediate GPU render target on generation 1.
        { kind: 'gpu', pass: { fragment: 'void fragment() { COLOR = texture(PREV, UV); }', uniforms: () => ({}) } },
        // Step 2 pauses across the context loss and restore.
        {
          kind: 'cpu',
          run: () => new Promise<Uint8ClampedArray<ArrayBuffer>>((resolve) => (resolveCpu = resolve)),
        },
      ],
    })

    const slowBlock = createBlock(slowEffect)
    const fastBlock = createBlock(GPU_EFFECT)

    renderer.setImage(fakeBitmap(16, 16))
    const pending = renderer.render([slowBlock])

    // Lose and restore while the CPU step is still running.
    fake.loseContext()
    fake.restoreContext()

    // Now the stale CPU step finishes and its finally block runs; it must not push gen-1 targets into gen-2's pool.
    resolveCpu(new Uint8ClampedArray(16 * 16 * 4))
    expect(await pending).toBeNull()

    // A new render on the restored context allocates fresh targets of the same size and draws cleanly.
    renderer.setImage(fakeBitmap(16, 16))
    const restored = await renderer.render([fastBlock])
    expect(restored).toMatchObject({ width: 16, height: 16 })

    renderer.dispose()
  })

  it('returns null instead of a ShaderError if the context drops before webglcontextlost fires', async () => {
    const fake = createFakeCanvas()
    const renderer = new Renderer(fake.canvas)
    renderer.setImage(fakeBitmap(16, 16))

    // Drop the context silently before rendering a new shader that has never been compiled.
    fake.dropContext()
    await expect(renderer.render([createBlock(GPU_EFFECT)])).resolves.toBeNull()

    renderer.dispose()
  })

  it('handles a canvas whose context is already lost on construction and recovers on restore', async () => {
    const fake = createFakeCanvas({ startLost: true })
    const onContextRestored = vi.fn()
    const renderer = new Renderer(fake.canvas, { onContextRestored })
    expect(renderer.isContextLost).toBe(true)

    fake.restoreContext()
    expect(renderer.isContextLost).toBe(false)
    expect(onContextRestored).toHaveBeenCalledTimes(1)

    renderer.setImage(fakeBitmap(20, 20))
    const result = await renderer.render([createBlock(GPU_EFFECT)])
    expect(result).toMatchObject({ width: 20, height: 20 })

    renderer.dispose()
  })

  it('reports onRestoreError if setting up the restored context fails with a real shader error', () => {
    const fake = createFakeCanvas({ failCompileOnGeneration: 2 })
    const onRestoreError = vi.fn()
    const onContextRestored = vi.fn()
    const renderer = new Renderer(fake.canvas, { onRestoreError, onContextRestored })

    fake.loseContext()
    fake.restoreContext()

    expect(onContextRestored).not.toHaveBeenCalled()
    expect(onRestoreError).toHaveBeenCalledTimes(1)
    expect(onRestoreError.mock.calls[0][0]).toBeInstanceOf(ShaderError)

    renderer.dispose()
  })

  it('removes context event listeners on dispose', () => {
    const fake = createFakeCanvas()
    const onContextLost = vi.fn()
    const renderer = new Renderer(fake.canvas, { onContextLost })
    expect(fake.listenerCount).toBe(2)

    renderer.dispose()
    expect(fake.listenerCount).toBe(0)
    fake.loseContext()
    expect(onContextLost).not.toHaveBeenCalled()
  })
})
