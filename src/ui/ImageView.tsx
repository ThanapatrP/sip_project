import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { PointerEventHandler, Ref } from 'react'
import { Renderer, ShaderError } from '../gl'
import type { SourceImage } from '../image/sourceImage'
import type { Size } from '../pipeline/frame'
import { usePipeline } from '../pipeline/store'
import { ShaderErrorPanel } from './ShaderErrorPanel'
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
  /** The size of the last result, as reported through onResultSize. */
  resultSize: Size
  /** Called after every render, also when the size is still the same. */
  onResultSize(size: Size): void
  isPanning: boolean
  handlers: {
    onPointerDown: PointerEventHandler<HTMLElement>
    onPointerMove: PointerEventHandler<HTMLElement>
    onPointerUp: PointerEventHandler<HTMLElement>
    onPointerCancel: PointerEventHandler<HTMLElement>
    onLostPointerCapture: PointerEventHandler<HTMLElement>
  }
}

// The WebGL canvas, placed by pan/zoom.
//
// It has two sizes. Its real pixels are the pipeline's result: at most 2048 px,
// and much less after a Downscale. But it is laid out on the page at the opened
// image's *real* size, and the browser stretches the pixels to fill that. So
// the view and the zoom % use one coordinate system, the opened image, and the
// picture stays in place when its number of pixels changes.
export function ImageView({ ref, image, view, showOriginal, resultSize, onResultSize, isPanning, handlers }: Props) {
  const { bitmap } = image
  const blocks = usePipeline((s) => s.blocks)
  const rendererRef = useRef<Renderer | null>(null)
  const [setupError, setSetupError] = useState<unknown>(null)
  const [renderError, setRenderError] = useState<unknown>(null)

  // A callback ref: React calls it with the canvas element when the element
  // appears, and calls the function it returns when the element goes away.
  // So the renderer lives exactly as long as its canvas. useCallback keeps it
  // the same function; a new one on each render would tear down and rebuild
  // the renderer every time.
  //
  // In dev, StrictMode attaches, detaches and re-attaches once on the same
  // canvas. That works because dispose() frees our program but leaves the
  // context alive (see gl/context.ts).
  const canvasRef = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return
    let renderer: Renderer
    try {
      renderer = new Renderer(canvas)
    } catch (e) {
      setSetupError(e)
      // Always return a cleanup, even an empty one: if a ref callback returns
      // nothing, React calls it again with null when the element goes away.
      return () => {}
    }
    rendererRef.current = renderer
    return () => {
      renderer.dispose()
      rendererRef.current = null
    }
  }, [])

  // Uploading and rendering are separate effects because they are needed at
  // different times. An upload copies the whole image to the GPU (up to 16 MB),
  // so it runs only for a new image. Rendering stays on the GPU, so it can run
  // on every slider step. Panning and zooming re-render this component but
  // only change CSS, so none of these effects run for them.
  //
  // Ref callbacks run before effects, so the renderer already exists here.
  // Effects run in the order they are written: a new image is uploaded, then rendered.
  useEffect(() => {
    rendererRef.current?.setImage(bitmap)
  }, [bitmap])

  useEffect(() => {
    // A failed render keeps the last good result on screen, with the error over it.
    rendererRef.current?.render(blocks).then((size) => {
      setRenderError(null)
      if (size) onResultSize(size)
    }, setRenderError)
  }, [bitmap, blocks, onResultSize])

  useEffect(() => {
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
  const shownWidth = showOriginal ? bitmap.width : resultSize.width
  const shownPixelSize = view ? (view.scale * image.width) / shownWidth : 0

  const error = setupError ?? renderError

  return (
    <>
      <canvas
        ref={canvasRef}
        {...handlers}
        // touch-none: on touch screens, a drag pans the image instead of scrolling the page.
        className={`absolute top-0 left-0 max-w-none touch-none ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{
          // Laid out at the image's real size, then moved and scaled by the GPU
          // compositor. transform-origin 0 0 makes (x, y) the image's top-left corner.
          width: image.width,
          height: image.height,
          transformOrigin: '0 0',
          transform: view ? `translate(${view.x}px, ${view.y}px) scale(${view.scale})` : undefined,
          visibility: view ? 'visible' : 'hidden',
          imageRendering: shownPixelSize > 1 ? 'pixelated' : 'auto',
        }}
      />
      {error !== null && (
        <div className="absolute inset-x-4 top-4">
          {error instanceof ShaderError ? (
            <ShaderErrorPanel error={error} />
          ) : (
            <p role="alert" className="rounded-md bg-red-950/90 px-3 py-2 text-sm text-red-200">
              {(error as Error).message}
            </p>
          )}
        </div>
      )}
    </>
  )
}
