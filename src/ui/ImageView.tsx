import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEventHandler } from 'react'
import { Renderer, ShaderError, type RGBA } from '../gl'
import { ShaderErrorPanel } from './ShaderErrorPanel'
import type { View } from './view/viewTransform'

interface Props {
  bitmap: ImageBitmap
  /** null until the viewport has been measured; the image stays hidden until then. */
  view: View | null
  isPanning: boolean
  handlers: {
    onPointerDown: PointerEventHandler<HTMLElement>
    onPointerMove: PointerEventHandler<HTMLElement>
    onPointerUp: PointerEventHandler<HTMLElement>
    onPointerCancel: PointerEventHandler<HTMLElement>
    onLostPointerCapture: PointerEventHandler<HTMLElement>
  }
}

// Task 1.4: the GPU fills an image-sized canvas with one color, to check the
// drawing path. The image itself comes back in 1.5, through a texture.
const TEST_COLOR: RGBA = [1.0, 0.5, 0.2, 1.0]

// The WebGL canvas, sized to the image and placed by pan/zoom.
export function ImageView({ bitmap, view, isPanning, handlers }: Props) {
  const rendererRef = useRef<Renderer | null>(null)
  const [setupError, setSetupError] = useState<unknown>(null)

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

  // Redraw only when the image changes. Panning and zooming re-render this
  // component but only change CSS, so the GPU doesn't draw again for them.
  // Ref callbacks run before effects, so the renderer already exists here.
  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer) return
    renderer.resize(bitmap.width, bitmap.height)
    renderer.draw(TEST_COLOR)
  }, [bitmap])

  return (
    <>
      <canvas
        ref={canvasRef}
        {...handlers}
        // touch-none: on touch screens, a drag pans the image instead of scrolling the page.
        className={`absolute top-0 left-0 max-w-none touch-none ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{
          // Laid out at its full pixel size, then moved and scaled by the GPU
          // compositor. transform-origin 0 0 makes (x, y) the image's top-left corner.
          width: bitmap.width,
          height: bitmap.height,
          transformOrigin: '0 0',
          transform: view ? `translate(${view.x}px, ${view.y}px) scale(${view.scale})` : undefined,
          visibility: view ? 'visible' : 'hidden',
          // Above 100%, show image pixels as sharp squares; below, let the browser smooth.
          imageRendering: view && view.scale > 1 ? 'pixelated' : 'auto',
        }}
      />
      {setupError !== null && (
        <div className="absolute inset-x-4 top-4">
          {setupError instanceof ShaderError ? (
            <ShaderErrorPanel error={setupError} />
          ) : (
            <p role="alert" className="rounded-md bg-red-950/90 px-3 py-2 text-sm text-red-200">
              {(setupError as Error).message}
            </p>
          )}
        </div>
      )}
    </>
  )
}
