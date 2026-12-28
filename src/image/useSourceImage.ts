import { useCallback, useEffect, useRef, useState } from 'react'
import { usePipeline } from '../pipeline/store'
import { decodeImage, firstImageFile, type SourceImage, unsupportedMessage } from './sourceImage'

/** Shown until the user opens an image, so the effects have something to work on right away. */
const PLACEHOLDER_URL = `${import.meta.env.BASE_URL}textures/texture.jpg`

async function loadPlaceholder(signal: AbortSignal): Promise<File> {
  const response = await fetch(PLACEHOLDER_URL, { signal })
  if (!response.ok) throw new Error(`Couldn't load the placeholder image (${response.status}).`)
  // The name is shown above the preview, and saved PNGs are named after it.
  return new File([await response.blob()], 'example.jpg', { type: 'image/jpeg' })
}

/** Holds the open image and opens new ones from files. Starts with the placeholder image. */
export function useSourceImage() {
  const [image, setImage] = useState<SourceImage | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Decoding is async. If a second file is opened before the first one has
  // decoded, the first result must not replace the second: each open gets a
  // number, and only the newest one may set the image.
  const latestOpen = useRef(0)

  const openFiles = useCallback(async (files: readonly File[]) => {
    if (files.length === 0) return
    const id = ++latestOpen.current
    const file = firstImageFile(files)
    if (!file) {
      setError(unsupportedMessage(files[0]))
      return
    }
    try {
      const next = await decodeImage(file)
      if (id !== latestOpen.current) {
        next.bitmap.close()
        return
      }
      setImage(next)
      usePipeline.getState().clearPoints()
      setError(null)
    } catch (e) {
      if (id === latestOpen.current) setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    const abort = new AbortController()
    loadPlaceholder(abort.signal).then(
      (file) => {
        // Not if the user was faster. If they open something while this is
        // still decoding, openFiles() already lets the newest one win.
        if (!abort.signal.aborted && latestOpen.current === 0) openFiles([file])
      },
      // Without it the app still works: the preview then asks for an image.
      () => {},
    )
    return () => abort.abort()
  }, [openFiles])

  // A decoded bitmap holds width × height × 4 bytes outside the JS heap,
  // so free the old one as soon as it is replaced (or the app unmounts).
  useEffect(() => () => image?.bitmap.close(), [image])

  return { image, error, openFiles }
}
