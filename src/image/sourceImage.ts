// Turning a file into a decoded source image.

/** Formats Chrome can decode. GIFs open as their first frame only. */
export const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
] as const

export const ACCEPTED_FORMATS_LABEL = 'PNG, JPEG, WebP, GIF, AVIF or BMP'

/**
 * Longest side of the working copy, in pixels. Effects run on this copy while
 * editing, and the saved PNG has this size too. 2048 is the largest texture
 * every WebGL2 device must support (context.md → Caching and performance).
 */
export const MAX_WORKING_SIZE = 2048

export interface SourceImage {
  name: string
  /** The image's real size, as in the file. The preview's zoom % uses this. */
  width: number
  height: number
  /**
   * The working copy that goes to the GPU: the same picture, at most
   * MAX_WORKING_SIZE on its longest side. Its own width/height give the working size.
   */
  bitmap: ImageBitmap
}

/** The first file whose type we can open, or `undefined` if there is none. */
export function firstImageFile(files: readonly File[]): File | undefined {
  return files.find((f) => (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(f.type))
}

/** For the user, about a file that firstImageFile() skipped. */
export function unsupportedMessage(file: File): string {
  return `Can't open "${file.name}". Use a ${ACCEPTED_FORMATS_LABEL} image.`
}

/** Shrinks (never enlarges) a size so its longest side is at most `max`, keeping the aspect ratio. */
export function workingSize(width: number, height: number, max = MAX_WORKING_SIZE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export async function decodeImage(file: File): Promise<SourceImage> {
  // Frames use straight alpha (context.md → Pixel conventions), but shrinking
  // blends neighboring pixels, and that is only right on premultiplied colors,
  // where a pixel counts as much as it is visible. Blended straight, the hidden
  // color of transparent pixels leaks into the edges of a cut-out as a dark or
  // tinted fringe. The browser blends in whatever form the image was *decoded*
  // to, so it has to be decoded premultiplied; asking for it later is too late.
  //
  // JPEGs have no transparency, so they skip all this.
  const canBeTransparent = file.type !== 'image/jpeg'
  const alpha = canBeTransparent ? 'premultiply' : 'none'

  // The real size is only known after decoding, so shrinking is a second step.
  const full = await decode(file, alpha)
  const { width, height } = full
  const target = workingSize(width, height)
  if (target.width === width && target.height === height) {
    if (!canBeTransparent) return { name: file.name, width, height, bitmap: full }
    // No shrinking needed. Premultiplying rounds the colors of see-through
    // pixels, so decode again to get the file's exact ones. That's quick at this size.
    full.close()
    return { name: file.name, width, height, bitmap: await decode(file, 'none') }
  }

  let small: ImageBitmap
  try {
    small = await createImageBitmap(full, {
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: 'high',
      premultiplyAlpha: alpha,
    })
  } finally {
    // The full-size decode is only needed to make the smaller copy. A 6000 ×
    // 4000 photo is ~96 MB decoded, so free it now instead of waiting for GC.
    full.close()
  }
  if (!canBeTransparent) return { name: file.name, width, height, bitmap: small }

  try {
    // Back to straight alpha. Nearly invisible pixels lose some color precision here.
    const bitmap = await createImageBitmap(small, { premultiplyAlpha: 'none' })
    return { name: file.name, width, height, bitmap }
  } finally {
    small.close()
  }
}

async function decode(file: File, premultiplyAlpha: PremultiplyAlpha): Promise<ImageBitmap> {
  try {
    // from-image: apply the EXIF rotation, so phone photos aren't sideways.
    return await createImageBitmap(file, { premultiplyAlpha, imageOrientation: 'from-image' })
  } catch {
    throw new Error(`Couldn't read "${file.name}". The file may be damaged.`)
  }
}
