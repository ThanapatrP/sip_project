import { useCallback, useEffect, useRef, useState } from 'react'
import { decodeImage, firstImageFile, type SourceImage, unsupportedMessage } from './sourceImage'

/** Holds the open image and opens new ones from files. */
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
      setError(null)
    } catch (e) {
      if (id === latestOpen.current) setError((e as Error).message)
    }
  }, [])

  // A decoded bitmap holds width × height × 4 bytes outside the JS heap,
  // so free the old one as soon as it is replaced (or the app unmounts).
  useEffect(() => () => image?.bitmap.close(), [image])

  return { image, error, openFiles }
}
