import { useCallback, useEffect, useRef, useState } from 'react'
import { exportName } from '../image/exportName'
import type { RenderResult } from '../gl'
import type { SourceImage } from '../image/sourceImage'
import { WHOLE_IMAGE } from '../pipeline/frame'
import { usePipeline } from '../pipeline/store'
import { ACCEPTED_FORMATS_LABEL } from '../image/sourceImage'
import { platform } from '../platform'
import { Button, HoldButton } from './Button'
import { ImageView, type ImageViewHandle } from './ImageView'
import { useIsSmallScreen } from './useIsSmallScreen'
import { usePanZoom } from './view/usePanZoom'

interface Props {
  image: SourceImage | null
  error: string | null
  isDragging: boolean
  onOpenClick(): void
}

/** Until the first render is done. */
const NO_RESULT: RenderResult = { width: 1, height: 1, region: WHOLE_IMAGE, limitedBlocks: [], usedPalettes: {} }

function isSame(a: RenderResult, b: RenderResult): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.region.x === b.region.x &&
    a.region.y === b.region.y &&
    a.region.width === b.region.width &&
    a.region.height === b.region.height &&
    a.limitedBlocks.join() === b.limitedBlocks.join() &&
    JSON.stringify(a.usedPalettes) === JSON.stringify(b.usedPalettes)
  )
}

// The canvas area: a slim bar with the file info and view controls, the image
// below it (drag to pan, scroll to zoom), or an empty state asking for an image.
export function PreviewArea({ image, error, isDragging, onOpenClick }: Props) {
  const isSmall = useIsSmallScreen()
  const viewportRef = useRef<HTMLDivElement>(null)
  const imageViewRef = useRef<ImageViewHandle>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  // Remembers which image it belongs to, so it disappears when another one is opened.
  const [saveError, setSaveError] = useState<{ image: SourceImage; message: string } | null>(null)
  const [result, setResult] = useState<RenderResult>(NO_RESULT)
  // Keeps the old object if nothing changed, so that dragging most sliders
  // doesn't re-render this component on every step.
  const updateResult = useCallback((next: RenderResult) => setResult((old) => (isSame(old, next) ? old : next)), [])
  // The settings panel shows these, so they go through the store.
  const setRenderInfo = usePipeline((s) => s.setRenderInfo)
  useEffect(() => setRenderInfo(result), [result, setRenderInfo])
  const { view, isPanning, fit, viewportHandlers } = usePanZoom(viewportRef, image, result.region)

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
  const alert = (
    <p role="alert" className="rounded-md bg-red-950/90 px-3 py-2 text-sm text-red-200">
      {message}
    </p>
  )

  return (
    <div className="flex h-full flex-col">
      {image && (
        <div className="flex items-center justify-between gap-4 border-b border-neutral-800 px-3 py-2 text-sm desktop:px-4">
          {/* No room for it on a phone. */}
          <span className="hidden truncate text-neutral-400 desktop:inline">
            {image.name} · {image.width} × {image.height} px
            {result !== NO_RESULT && (result.width !== image.width || result.height !== image.height) && (
              <span
                className="text-neutral-500"
                title="The size of the result, and of the saved PNG. It is at most 2048 px on the longest side."
              >
                {' '}
                → {result.width} × {result.height} px
              </span>
            )}
          </span>
          <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 desktop:w-auto desktop:flex-nowrap">
            {view && (
              <span className="hidden w-14 text-right desktop:inline text-neutral-400 tabular-nums">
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
            <Button onClick={onOpenClick}>{isSmall ? 'Open' : 'Open image…'}</Button>
            <Button onClick={save} title={`Save the result at ${result.width} × ${result.height} px`}>
              {isSmall ? 'Save' : 'Save PNG'}
            </Button>
          </div>
        </div>
      )}

      <div
        ref={viewportRef}
        // Not without an image: capturing the pointer would keep clicks from the button.
        {...(image && viewportHandlers)}
        // touch-none: fingers move and zoom the picture instead of the page.
        className={`relative min-h-0 flex-1 overflow-hidden ${image ? `touch-none select-none ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}` : ''}`}
      >
        {image ? (
          <ImageView
            ref={imageViewRef}
            image={image}
            view={view}
            showOriginal={showOriginal}
            result={result}
            onResult={updateResult}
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

        {!isSmall && message && <div className="absolute inset-x-4 bottom-4 cursor-auto select-text">{alert}</div>}
      </div>
      {/* On a phone nothing covers the picture, so there it goes below. */}
      {isSmall && message && <div className="p-2">{alert}</div>}
    </div>
  )
}
