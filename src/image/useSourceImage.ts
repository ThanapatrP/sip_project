import { useCallback, useEffect, useRef, useState } from 'react'
import { onEdit, usePipeline } from '../pipeline/store'
import { decodeImage, firstImageFile, type SourceImage, unsupportedMessage } from './sourceImage'

/** Shown until the user opens an image, so the effects have something to work on right away. */
const PLACEHOLDER_URL = `${import.meta.env.BASE_URL}textures/texture.jpg`

/** What is being opened now: the example image at the start, or the user's own file. */
export type Opening = 'example' | 'file' | null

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
  const [opening, setOpening] = useState<Opening>('example')

  const clearError = useCallback(() => setError(null), [])
  useEffect(() => onEdit(clearError), [clearError])

  // Decoding is async. If a second file is opened before the first one has
  // decoded, the first result must not replace the second: each open gets a
  // number, and only the newest one may set the image.
  const latestOpen = useRef(0)

  const open = useCallback(async (file: File) => {
    const id = ++latestOpen.current
    try {
      const next = await decodeImage(file)
      if (id !== latestOpen.current) {
        next.bitmap.close()
        return
      }
      setImage(next)
      usePipeline.getState().clearPoints()
    } catch (e) {
      if (id === latestOpen.current) setError((e as Error).message)
    } finally {
      if (id === latestOpen.current) setOpening(null)
    }
  }, [])

  const openFiles = useCallback(
    async (files: readonly File[]) => {
      if (files.length === 0) return
      const file = firstImageFile(files)
      if (!file) {
        // Doesn't count as opening something, so an image that is still on its way still arrives.
        setError(unsupportedMessage(files[0]))
        return
      }
      setError(null)
      setOpening('file')
      await open(file)
    },
    [open],
  )

  useEffect(() => {
    const abort = new AbortController()
    // Not if the user was faster. If they open something while this is still
    // decoding, open() already lets the newest one win.
    const isNeeded = () => !abort.signal.aborted && latestOpen.current === 0
    loadPlaceholder(abort.signal).then(
      (file) => {
        if (isNeeded()) open(file)
      },
      // Without it the app still works: the preview then asks for an image.
      () => {
        if (isNeeded()) setOpening(null)
      },
    )
    return () => abort.abort()
  }, [open])

  // A decoded bitmap holds width × height × 4 bytes outside the JS heap,
  // so free the old one as soon as it is replaced (or the app unmounts).
  useEffect(() => () => image?.bitmap.close(), [image])

  return { image, error, clearError, opening, openFiles }
}
