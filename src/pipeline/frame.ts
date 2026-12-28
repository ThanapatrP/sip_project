import type { Palette } from '../color/palettes'

/** In pixels. */
export interface Size {
  readonly width: number
  readonly height: number
}

/**
 * Which part of the opened image a frame shows, as fractions of that image: the
 * whole image is { x: 0, y: 0, width: 1, height: 1 }. Crops make it smaller, and
 * extends let it stick out. The preview uses it to keep the picture in place.
 */
export interface Region extends Size {
  readonly x: number
  readonly y: number
}

export const WHOLE_IMAGE: Region = { x: 0, y: 0, width: 1, height: 1 }

/** A place on the opened image, as fractions of it, like a region: { x: 0, y: 0 } is its top-left corner. */
export interface ImagePoint {
  readonly x: number
  readonly y: number
}

/** The pixel at `point`, in a frame of size `size` that shows `region`. Outside the frame if the point isn't in the region. */
export function toPixel(point: ImagePoint, region: Region, size: Size): ImagePoint {
  return {
    x: Math.floor(((point.x - region.x) / region.width) * size.width),
    y: Math.floor(((point.y - region.y) / region.height) * size.height),
  }
}

/** The region after cutting `area` (in pixels) out of a frame of size `input` that showed `region`. */
export function regionOf(area: Region, input: Size, region: Region): Region {
  const scaleX = region.width / input.width
  const scaleY = region.height / input.height
  return {
    x: region.x + area.x * scaleX,
    y: region.y + area.y * scaleY,
    width: area.width * scaleX,
    height: area.height * scaleY,
  }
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
  readonly region: Region
  readonly meta: FrameMeta
}

/** The palette a block used. */
export interface PaletteUse {
  readonly colors: Palette
  /** Whether it is the locked palette of an earlier block. */
  readonly isReused: boolean
  /** Whether later blocks should use it too, instead of finding their own (context.md → Metadata rules). */
  readonly isLocked: boolean
}

/**
 * Facts about the pixels that a shader can't pass along, because it can only
 * output pixels. Nothing is filled in unless a block publishes it on purpose.
 */
export interface FrameMeta {
  /** The ids of the blocks so far that were held back by the 2048 px limit. */
  readonly limitedBlocks?: readonly string[]
  /** A locked palette, for later blocks to reuse instead of finding their own. */
  readonly palette?: Palette
  /** The palettes that the blocks so far used, by block id. For the settings panel. */
  readonly usedPalettes?: Readonly<Record<string, PaletteUse>>
}
