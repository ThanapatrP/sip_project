import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { exportName } from '../image/exportName'
import type { RenderResult } from '../gl'
import type { SourceImage } from '../image/sourceImage'
import { type ImagePoint, WHOLE_IMAGE } from '../pipeline/frame'
import { onEdit, usePipeline } from '../pipeline/store'
import { ACCEPTED_FORMATS_LABEL } from '../image/sourceImage'
import type { Opening } from '../image/useSourceImage'
import { platform } from '../platform'
import { Button, HoldButton } from './Button'
import { ImageView, type ImageViewHandle } from './ImageView'
import { BusyMessage, ErrorMessage } from './Message'
import { PointMarkers } from './PointMarkers'
import { RenderError } from './RenderError'
import { useIsSmallScreen } from './useIsSmallScreen'
import { usePanZoom } from './view/usePanZoom'
import type { Point } from './view/viewTransform'

interface Props {
  image: SourceImage | null
  error: string | null
  onClearError(): void
  opening: Opening
  isDragging: boolean
  onOpenClick(): void
}

/** Until the first render is done. */
const NO_RESULT: RenderResult = { width: 1, height: 1, region: WHOLE_IMAGE, limitedBlocks: [], usedPalettes: {} }

/** A click this close to a point's dot removes it, in CSS pixels. */
const MARKER_REACH = 12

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
export function PreviewArea({ image, error, onClearError, opening, isDragging, onOpenClick }: Props) {
  const isSmall = useIsSmallScreen()
  const viewportRef = useRef<HTMLDivElement>(null)
  const imageViewRef = useRef<ImageViewHandle>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  // Remembers which image it belongs to, so it disappears when another one is opened.
  const [saveError, setSaveError] = useState<{ image: SourceImage; message: string } | null>(null)
  const clearErrors = () => {
    setSaveError(null)
    onClearError()
  }
  useEffect(() => onEdit(() => setSaveError(null)), [])
  // Doesn't go away by itself: the browser would have to change.
  const [setupError, setSetupError] = useState<unknown>(null)
  // Temporary while the browser resets the GPU; clears when webglcontextrestored fires.
  const [isContextLost, setIsContextLost] = useState(false)
  const handleContextLostChange = useCallback((lost: boolean) => {
    setIsContextLost(lost)
    if (lost) setShowOriginal(false)
  }, [])
  const isWorking = image !== null && setupError === null && !isContextLost
  const [result, setResult] = useState<RenderResult>(NO_RESULT)
  // Keeps the old object if nothing changed, so that dragging most sliders
  // doesn't re-render this component on every step.
  const updateResult = useCallback((next: RenderResult) => setResult((old) => (isSame(old, next) ? old : next)), [])
  // The settings panel shows these, so they go through the store.
  const setRenderInfo = usePipeline((s) => s.setRenderInfo)
  useEffect(() => setRenderInfo(result), [result, setRenderInfo])

  const block = usePipeline((s) => (s.isPicking ? s.blocks.find((b) => b.id === s.selectedId) : undefined))
  const setParam = usePipeline((s) => s.setParam)
  const pointsName = block && Object.keys(block.effect.params).find((name) => block.effect.params[name].type === 'points')
  const points = block && pointsName ? (block.params[pointsName] as readonly ImagePoint[]) : null

  /** While picking: adds a point, or removes the one that was clicked. */
  const pick = ({ x, y }: Point) => {
    if (!block || !pointsName || !points || !view || !image) return
    const [width, height] = [image.width * view.scale, image.height * view.scale]
    const distances = points.map((p) => Math.hypot(view.x + p.x * width - x, view.y + p.y * height - y))
    const nearest = distances.indexOf(Math.min(...distances))
    if (nearest >= 0 && distances[nearest] <= MARKER_REACH) {
      setParam(block.id, pointsName, points.toSpliced(nearest, 1))
      return
    }
    const point = { x: (x - view.x) / width, y: (y - view.y) / height }
    const { region } = result
    const isInside =
      point.x >= region.x && point.y >= region.y && point.x < region.x + region.width && point.y < region.y + region.height
    if (isInside) setParam(block.id, pointsName, [...points, point])
  }
  const { view, isPanning, fit, viewportHandlers } = usePanZoom(viewportRef, image, result.region, pick)

  const save = async () => {
    if (!image || !imageViewRef.current || isSaving) return
    clearErrors()
    setIsSaving(true)
    // Picking hides the later effects, and they belong in the saved picture.
    // flushSync: starts the render with all of them now, so that toPng() waits for it.
    flushSync(() => usePipeline.getState().setPicking(false))
    try {
      await platform.saveFile(await imageViewRef.current.toPng(), exportName(image.name))
    } catch (e) {
      setSaveError({ image, message: (e as Error).message })
    } finally {
      setIsSaving(false)
    }
  }

  const message = error ?? (saveError?.image === image ? saveError?.message : null)
  const alert = <ErrorMessage onClose={clearErrors}>{message}</ErrorMessage>
  // Without an image, the text in the middle says that the example is loading.
  const busy = isSaving ? 'Saving…' : opening === 'file' ? 'Opening…' : null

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
              disabled={!isWorking}
              title="Hold to see the image without the effects"
            >
              Hold for original
            </HoldButton>
            <Button onClick={fit} disabled={!isWorking} title="Center the image and fit it to the preview">
              Fit
            </Button>
            <Button onClick={onOpenClick}>{isSmall ? 'Open' : 'Open image…'}</Button>
            <Button
              onClick={save}
              disabled={!isWorking}
              title={isWorking ? `Save the result at ${result.width} × ${result.height} px` : undefined}
            >
              {isSmall ? 'Save' : 'Save PNG'}
            </Button>
          </div>
        </div>
      )}

      <div
        ref={viewportRef}
        tabIndex={isWorking ? 0 : undefined}
        role={isWorking ? 'region' : undefined}
        aria-label={isWorking ? 'Image preview. Use arrow keys to pan, plus and minus to zoom, 0 to fit.' : undefined}
        // Not without an image: capturing the pointer would keep clicks from the button.
        {...(isWorking && viewportHandlers)}
        // touch-none: fingers move and zoom the picture instead of the page.
        className={`relative min-h-0 flex-1 overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-400 ${isWorking ? `touch-none select-none ${points ? 'cursor-crosshair' : isPanning ? 'cursor-grabbing' : 'cursor-grab'}` : ''}`}
      >
        {setupError !== null ? (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="max-h-full max-w-md overflow-y-auto">
              <RenderError error={setupError} />
            </div>
          </div>
        ) : image ? (
          <ImageView
            ref={imageViewRef}
            image={image}
            view={view}
            showOriginal={showOriginal}
            result={result}
            onResult={updateResult}
            onSetupError={setSetupError}
            onContextLostChange={handleContextLostChange}
          />
        ) : (
          // The key restarts the delay of appear-late: a quick start shows nothing before the example.
          <div
            key={opening === 'example' ? 'example' : 'empty'}
            className={`absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center ${opening === 'example' ? 'animate-appear-late' : ''}`}
          >
            <p className="text-sm text-neutral-400">
              {opening === 'example' ? 'Loading example…' : 'Drop an image here, or'}
            </p>
            <Button onClick={onOpenClick}>Open image…</Button>
            <p className="text-xs text-neutral-600">{ACCEPTED_FORMATS_LABEL}</p>
          </div>
        )}

        {isWorking && view && points && <PointMarkers points={points} image={image} view={view} />}

        {/* ImageView stays mounted underneath so its canvas still receives webglcontextrestored. */}
        {isContextLost && setupError === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-900/90 p-4 text-center">
            <div className="max-w-md">
              <ErrorMessage>
                The GPU was reset, so the preview stopped. It should come back on its own in a moment.
              </ErrorMessage>
            </div>
            <Button onClick={() => location.reload()} title="Starts again with the example image">
              Reload
            </Button>
          </div>
        )}

        {isDragging && (
          <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-lg border-2 border-dashed border-neutral-500 bg-neutral-900/80">
            <p className="text-sm text-neutral-200">Drop to open</p>
          </div>
        )}

        {busy && (
          <div className="pointer-events-none absolute inset-x-4 top-4 flex justify-center">
            <BusyMessage>{busy}</BusyMessage>
          </div>
        )}

        {!isSmall && message && <div className="absolute inset-x-4 bottom-4 cursor-auto select-text">{alert}</div>}
      </div>
      {/* On a phone nothing covers the picture, so there it goes below. */}
      {isSmall && message && <div className="p-2">{alert}</div>}
    </div>
  )
}
