import { useCallback, useRef, useState } from 'react'
import { exportName } from '../image/exportName'
import type { SourceImage } from '../image/sourceImage'
import type { Size } from '../pipeline/frame'
import { ACCEPTED_FORMATS_LABEL } from '../image/sourceImage'
import { platform } from '../platform'
import { Button, HoldButton } from './Button'
import { ImageView, type ImageViewHandle } from './ImageView'
import { usePanZoom } from './view/usePanZoom'

interface Props {
  image: SourceImage | null
  error: string | null
  isDragging: boolean
  onOpenClick(): void
}

// The canvas area: a slim bar with the file info and view controls, the image
// below it (drag to pan, scroll to zoom), or an empty state asking for an image.
export function PreviewArea({ image, error, isDragging, onOpenClick }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const imageViewRef = useRef<ImageViewHandle>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  // Remembers which image it belongs to, so it disappears when another one is opened.
  const [saveError, setSaveError] = useState<{ image: SourceImage; message: string } | null>(null)
  // null until the first render is done; until then the result is as big as the working copy.
  const [lastSize, setLastSize] = useState<Size | null>(null)
  const resultSize = lastSize ?? image?.bitmap ?? null
  // Keeps the old object if the size is the same, so that dragging a slider
  // doesn't re-render this component on every step.
  const updateSize = useCallback(
    (size: Size) => setLastSize((old) => (old?.width === size.width && old.height === size.height ? old : size)),
    [],
  )
  const { view, isPanning, fit, imageHandlers } = usePanZoom(viewportRef, image)

  const save = async () => {
    if (!image || !imageViewRef.current) return
    setSaveError(null)
    try {
      await platform.saveFile(await imageViewRef.current.toPng(), exportName(image.name))
    } catch (e) {
      setSaveError({ image, message: (e as Error).message })
    }
  }

  const message = error ?? (saveError?.image === image ? saveError?.message : null)

  return (
    <div className="flex h-full flex-col">
      {image && resultSize && (
        <div className="flex items-center justify-between gap-4 border-b border-neutral-800 px-4 py-2 text-sm">
          <span className="truncate text-neutral-400">
            {image.name} · {image.width} × {image.height} px
            {(resultSize.width !== image.width || resultSize.height !== image.height) && (
              <span
                className="text-neutral-500"
                title="The size of the result, and of the saved PNG. It is at most 2048 px on the longest side."
              >
                {' '}
                → {resultSize.width} × {resultSize.height} px
              </span>
            )}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {view && (
              <span className="w-14 text-right text-neutral-400 tabular-nums">
                {Math.round(view.scale * 100)}%
              </span>
            )}
            <HoldButton
              isHeld={showOriginal}
              onHeldChange={setShowOriginal}
              title="Hold to see the image without the effects"
            >
              Hold for original
            </HoldButton>
            <Button onClick={fit} title="Center the image and fit it to the preview">
              Fit
            </Button>
            <Button onClick={onOpenClick}>Open image…</Button>
            <Button onClick={save} title={`Save the result at ${resultSize.width} × ${resultSize.height} px`}>
              Save PNG
            </Button>
          </div>
        </div>
      )}

      <div ref={viewportRef} className="relative min-h-0 flex-1 overflow-hidden">
        {image && resultSize ? (
          <ImageView
            ref={imageViewRef}
            image={image}
            view={view}
            showOriginal={showOriginal}
            resultSize={resultSize}
            onResultSize={updateSize}
            isPanning={isPanning}
            handlers={imageHandlers}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-sm text-neutral-400">Drop an image here, or</p>
            <Button onClick={onOpenClick}>Open image…</Button>
            <p className="text-xs text-neutral-600">{ACCEPTED_FORMATS_LABEL}</p>
          </div>
        )}

        {isDragging && (
          <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-lg border-2 border-dashed border-neutral-500 bg-neutral-900/80">
            <p className="text-sm text-neutral-200">Drop to open</p>
          </div>
        )}

        {message && (
          <p
            role="alert"
            className="absolute inset-x-4 bottom-4 rounded-md bg-red-950/90 px-3 py-2 text-sm text-red-200"
          >
            {message}
          </p>
        )}
      </div>
    </div>
  )
}
