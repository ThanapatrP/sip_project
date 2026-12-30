import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Ref } from 'react'
import { flushSync } from 'react-dom'
import { Renderer, type RenderResult } from '../gl'
import type { SourceImage } from '../image/sourceImage'
import { WHOLE_IMAGE } from '../pipeline/frame'
import { usePipeline } from '../pipeline/store'
import { RenderError } from './RenderError'
import type { View } from './view/viewTransform'

/** What the parent can ask this component to do, through its ref. */
export interface ImageViewHandle {
  /** The current result as a PNG. */
  toPng(): Promise<Blob>
}

interface Props {
  ref?: Ref<ImageViewHandle>
  image: SourceImage
  /** null until the viewport has been measured; the image stays hidden until then. */
  view: View | null
  /** Show the image without the effects. */
  showOriginal: boolean
  /** The last result, as reported through onResult. */
  result: RenderResult
  /** Called after every render, also when nothing about the size changed. */
  onResult(result: RenderResult): void
  /** The preview can't work at all, for example without WebGL2. */
  onSetupError(error: unknown): void
  /** Called when the browser resets the GPU context, and again once it comes back. */
  onContextLostChange(isLost: boolean): void
}

// The WebGL canvas, placed by pan/zoom.
//
// It has two sizes. Its real pixels are the pipeline's result: at most 2048 px,
// and much less after a Downscale. But it is laid out on the page at the opened
// image's *real* size, and the browser stretches the pixels to fill that. So
// the view and the zoom % use one coordinate system, the opened image, and the
// picture stays in place when its number of pixels changes. After a crop or an
// extend, the canvas covers only the region that the result shows.
export function ImageView({ ref, image, view, showOriginal, result, onResult, onSetupError, onContextLostChange }: Props) {
  const { bitmap } = image
  const allBlocks = usePipeline((s) => s.blocks)
  // While picking points, the picture stops at the block they are for. It would
  // be hard to pick a spot on a halftone, or on a part that is cropped off later.
  const lastId = usePipeline((s) => (s.isPicking ? s.selectedId : null))
  const blocks = useMemo(
    () => (lastId === null ? allBlocks : allBlocks.slice(0, allBlocks.findIndex((b) => b.id === lastId) + 1)),
    [allBlocks, lastId],
  )
  const rendererRef = useRef<Renderer | null>(null)
  const [renderError, setRenderError] = useState<unknown>(null)
  // Bumped each time the GPU context comes back, so the upload and render
  // effects run again with the current bitmap and blocks.
  const [restoreCount, setRestoreCount] = useState(0)

  // A callback ref: React calls it with the canvas element when the element
  // appears, and calls the function it returns when the element goes away.
  // So the renderer lives exactly as long as its canvas. useCallback keeps it
  // the same function; a new one on each render would tear down and rebuild
  // the renderer every time.
  //
  // In dev, StrictMode attaches, detaches and re-attaches once on the same
  // canvas. That works because dispose() frees our program but leaves the
  // context alive (see gl/context.ts).
  const canvasRef = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return
      let renderer: Renderer
      try {
        renderer = new Renderer(canvas, {
          onContextLost() {
            setRenderError(null)
            onContextLostChange(true)
          },
          onContextRestored() {
            onContextLostChange(false)
            setRestoreCount((n) => n + 1)
          },
          onRestoreError(error) {
            onContextLostChange(false)
            onSetupError(error)
          },
        })
      } catch (e) {
        onSetupError(e)
        // Always return a cleanup, even an empty one: if a ref callback returns
        // nothing, React calls it again with null when the element goes away.
        return () => {}
      }
      rendererRef.current = renderer
      onContextLostChange(renderer.isContextLost)
      return () => {
        renderer.dispose()
        rendererRef.current = null
      }
    },
    [onContextLostChange, onSetupError],
  )

  // Uploading and rendering are separate effects because they are needed at
  // different times. An upload copies the whole image to the GPU (up to 16 MB),
  // so it runs only for a new image (or after a lost GPU context comes back).
  // Rendering stays on the GPU, so it can run on every slider step. Panning
  // and zooming re-render this component but only change CSS, so none of these
  // effects run for them.
  //
  // Ref callbacks run before effects, so the renderer already exists here.
  // Effects run in the order they are written: a new image is uploaded, then rendered.
  useEffect(() => {
    rendererRef.current?.setImage(bitmap)
  }, [bitmap, restoreCount])

  useEffect(() => {
    // A failed render keeps the last good result on screen, with the error over it.
    rendererRef.current?.render(blocks).then((next) => {
      // The canvas has its new pixels already. flushSync also updates its
      // position and size right now, before the browser paints. Otherwise a crop
      // would show for a moment stretched over the old area.
      flushSync(() => {
        setRenderError(null)
        if (next) onResult(next)
      })
    }, setRenderError)
  }, [bitmap, blocks, onResult, restoreCount])

  // A layout effect, for the same reason: it redraws before the browser paints the new position.
  useLayoutEffect(() => {
    rendererRef.current?.setShowOriginal(showOriginal)
  }, [showOriginal])

  // The renderer stays private to this component; the Save button, which lives
  // in the parent, only gets this one function.
  useImperativeHandle(
    ref,
    () => ({
      async toPng() {
        if (!rendererRef.current) throw new Error("Couldn't save: the preview isn't running.")
        return rendererRef.current.toPng()
      },
    }),
    [],
  )

  // How big one pixel of the shown picture is on screen, in CSS pixels. Above
  // 1, pixels are shown as sharp squares; below, the browser smooths them.
  const shown = showOriginal ? { width: bitmap.width, region: WHOLE_IMAGE } : result
  const width = shown.region.width * image.width
  const shownPixelSize = view ? (view.scale * width) / shown.width : 0
  const x = view ? view.x + shown.region.x * image.width * view.scale : 0
  const y = view ? view.y + shown.region.y * image.height * view.scale : 0

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute top-0 left-0 max-w-none"
        style={{
          // Laid out at the real size, then moved and scaled by the GPU
          // compositor. transform-origin 0 0 makes (x, y) the top-left corner.
          width,
          height: shown.region.height * image.height,
          transformOrigin: '0 0',
          transform: view ? `translate(${x}px, ${y}px) scale(${view.scale})` : undefined,
          visibility: view ? 'visible' : 'hidden',
          // A checkerboard behind transparent parts. Divided by the scale, so its
          // squares are always 8 px on screen.
          background: 'repeating-conic-gradient(#262626 0 25%, #333333 0 50%)',
          backgroundSize: view ? `${16 / view.scale}px ${16 / view.scale}px` : undefined,
          imageRendering: shownPixelSize > 1 ? 'pixelated' : 'auto',
        }}
      />
      {renderError !== null && (
        <div className="absolute inset-x-4 top-4 cursor-auto select-text">
          <RenderError error={renderError} />
        </div>
      )}
    </>
  )
}
