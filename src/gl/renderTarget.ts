// Textures that hold a frame's pixels, and drawing into them.
//
// Normally WebGL draws to the canvas. A framebuffer redirects that: it is a
// small object saying "drawing goes into this texture instead". That is what
// makes chaining effects possible, because the texture one effect was drawn
// into can be the next effect's PREV.
//
// The one rule: never read a texture while drawing into it. The GPU runs many
// pixels at once, so some would read old values and some new ones; WebGL
// refuses the draw. So every pass needs an output that isn't its input.

import { GLContextLostError } from './context'

/**
 * An empty texture with the format every frame uses (context.md → Pixel
 * conventions). Left bound, so the caller can upload into it right away. The
 * caller owns it and must `gl.deleteTexture` it when done.
 */
export function createFrameTexture(gl: WebGL2RenderingContext, width: number, height: number): WebGLTexture {
  const texture = gl.createTexture()
  if (!texture) throw gl.isContextLost() ? new GLContextLostError() : new Error('Could not create a texture.')
  gl.bindTexture(gl.TEXTURE_2D, texture)
  // texStorage2D reserves fixed-size storage once ("immutable" texture):
  // 1 level (no mipmaps, the smaller copies used when shrinking a texture;
  // we never shrink on the GPU), RGBA8 = 8-bit sRGB values. Not
  // SRGB8_ALPHA8, which would convert to linear when read.
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
  // NEAREST: never blend neighboring texels (straight alpha would get dark
  // fringes). CLAMP_TO_EDGE: reads past the border repeat the edge pixel.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

/** A frame texture that can be drawn into. */
export interface RenderTarget {
  readonly texture: WebGLTexture
  readonly framebuffer: WebGLFramebuffer
  readonly width: number
  readonly height: number
}

/** The caller owns the target and must `deleteRenderTarget` it when done. */
export function createRenderTarget(gl: WebGL2RenderingContext, width: number, height: number): RenderTarget {
  const texture = createFrameTexture(gl, width, height)
  const framebuffer = gl.createFramebuffer()
  if (!framebuffer) {
    gl.deleteTexture(texture)
    throw gl.isContextLost() ? new GLContextLostError() : new Error('Could not create a framebuffer.')
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  // A framebuffer can have several outputs; color 0 is where COLOR goes.
  // WebGL2 guarantees RGBA8 textures can be drawn into, so there is no need to
  // ask whether this combination is supported (checkFramebufferStatus).
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { texture, framebuffer, width, height }
}

export function deleteRenderTarget(gl: WebGL2RenderingContext, target: RenderTarget) {
  gl.deleteFramebuffer(target.framebuffer)
  gl.deleteTexture(target.texture)
}
