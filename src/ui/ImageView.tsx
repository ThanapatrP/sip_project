import { useEffect, useRef } from 'react'
import type { PointerEventHandler } from 'react'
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

// Temporary: draws the bitmap on a 2D canvas so opening, panning and zooming
// can be checked now. The WebGL canvas replaces it in 1.4–1.6, and the
// pan/zoom placement below works the same for it.
export function ImageView({ bitmap, view, isPanning, handlers }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Draw only when the bitmap changes. Panning and zooming re-render this
  // component, but they only change CSS, so the pixels are never redrawn.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    ctx.drawImage(bitmap, 0, 0)
  }, [bitmap])

  return (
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
  )
}
