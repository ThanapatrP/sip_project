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

export interface SourceImage {
  name: string
  bitmap: ImageBitmap
  width: number
  height: number
}

/** The first file whose type we can open, or `undefined` if there is none. */
export function firstImageFile(files: readonly File[]): File | undefined {
  return files.find((f) => (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(f.type))
}

export async function decodeImage(file: File): Promise<SourceImage> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, {
      // Frames use straight alpha (context.md → Pixel conventions), so ask
      // the browser not to multiply the colors by alpha while decoding.
      premultiplyAlpha: 'none',
      // Apply the EXIF rotation, so phone photos aren't sideways.
      imageOrientation: 'from-image',
    })
  } catch {
    throw new Error(`Couldn't read "${file.name}". The file may be damaged.`)
  }
  return { name: file.name, bitmap, width: bitmap.width, height: bitmap.height }
}
