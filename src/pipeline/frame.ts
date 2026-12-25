import type { Palette } from '../color/palettes'

/** In pixels. */
export interface Size {
  readonly width: number
  readonly height: number
}

/**
 * What blocks hand to each other: an image on the GPU, its size, and facts
 * about it. A block never changes the frame it receives; it returns a new one,
 * so earlier results can be cached (context.md → Pipeline architecture). The
 * size can differ from the previous frame's, e.g. after a downscale.
 */
export interface Frame extends Size {
  /** sRGB, straight alpha, top row first (context.md → Pixel conventions). */
  readonly texture: WebGLTexture
  readonly meta: FrameMeta
}

/**
 * Facts about the pixels that a shader can't pass along, because it can only
 * output pixels. Nothing is filled in unless a block publishes it on purpose.
 */
export interface FrameMeta {
  /** A locked palette, for later blocks to reuse (task 3.9). */
  readonly palette?: Palette
}
