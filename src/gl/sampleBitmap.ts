import type { ImageSample } from '../pipeline/effect'
import { BlockRunner, sourceFrame } from './blockRunner'
import { createContext } from './context'
import { createFrameTexture } from './renderTarget'

/**
 * The small copy of an image that analyze() would get, for an image that isn't
 * in the pipeline. The same code makes it, so the same image gives the same
 * colors in both places.
 *
 * Reading the pixels through a 2D canvas would be simpler, but Brave adds noise
 * to those reads (see toPng() in renderer.ts), which turned an image with 4
 * colors into one with 16. Reading from a texture is exact.
 */
export function sampleBitmap(bitmap: ImageBitmap): ImageSample {
  const { width, height } = bitmap
  const gl = createContext(document.createElement('canvas'))
  try {
    const texture = createFrameTexture(gl, width, height)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    return new BlockRunner(gl).sample(sourceFrame(texture, width, height))
  } finally {
    // Browsers allow only a few contexts at once, and drop the oldest one after
    // that: the preview's. So this one goes right away, with all it holds. That
    // is safe here, because nothing else ever gets this canvas (see context.ts).
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
