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
 * editing; export (task 2.16) renders the original size. 2048 is the largest
 * texture every WebGL2 device must support (context.md → Caching and performance).
 */
export const MAX_WORKING_SIZE = 2048

export interface SourceImage {
  name: string
  /** The image's real size, as in the file. The preview's zoom % and (later) export use this. */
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

/** Shrinks (never enlarges) a size so its longest side is at most `max`, keeping the aspect ratio. */
export function workingSize(width: number, height: number, max = MAX_WORKING_SIZE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export async function decodeImage(file: File): Promise<SourceImage> {
  let full: ImageBitmap
  try {
    full = await createImageBitmap(file, {
      // Frames use straight alpha (context.md → Pixel conventions), so ask
      // the browser not to multiply the colors by alpha while decoding.
      premultiplyAlpha: 'none',
      // Apply the EXIF rotation, so phone photos aren't sideways.
      imageOrientation: 'from-image',
    })
  } catch {
    throw new Error(`Couldn't read "${file.name}". The file may be damaged.`)
  }

  // The real size is only known after decoding, so shrinking is a second step.
  const { width, height } = full
  const target = workingSize(width, height)
  if (target.width === width && target.height === height) {
    return { name: file.name, width, height, bitmap: full }
  }

  try {
    const bitmap = await createImageBitmap(full, {
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: 'high',
      premultiplyAlpha: 'none',
    })
    return { name: file.name, width, height, bitmap }
  } finally {
    // The full-size decode is only needed to make the smaller copy. A 6000 ×
    // 4000 photo is ~96 MB decoded, so free it now instead of waiting for GC.
    full.close()
  }
}
