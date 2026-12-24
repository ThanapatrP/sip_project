import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { fitView, panBy, wheelZoomFactor, zoomAt, type Size, type View } from './viewTransform'

/**
 * Pan (left-drag on the image) and zoom (mouse wheel / trackpad) for the preview.
 *
 * `content` is the image being shown. A new object means a newly opened
 * image, which is fitted to the viewport.
 */
export function usePanZoom(viewportRef: RefObject<HTMLElement | null>, content: Size | null) {
  const [view, setView] = useState<View | null>(null)
  const [isPanning, setIsPanning] = useState(false)

  // While true, the image is re-fitted whenever the viewport changes size
  // (e.g. the window is resized). Panning or zooming turns it off; Fit turns
  // it back on.
  const followFit = useRef(true)

  const fit = useCallback(() => {
    const el = viewportRef.current
    if (!el || !content) return
    followFit.current = true
    setView(fitView(content, { width: el.clientWidth, height: el.clientHeight }))
  }, [viewportRef, content])

  // Fit each newly opened image. A layout effect runs before the browser
  // paints, so a new image never shows for a frame at the old image's position.
  useLayoutEffect(() => {
    fit()
  }, [fit])

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      if (followFit.current) fit()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [viewportRef, fit])

  const hasContent = content !== null
  useEffect(() => {
    const el = viewportRef.current
    if (!el || !hasContent) return
    const onWheel = (e: WheelEvent) => {
      // Stop the page from scrolling, and Chrome from zooming the whole page on a pinch.
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const factor = wheelZoomFactor(e)
      followFit.current = false
      // Functional update: always zooms from the latest view, never a stale copy.
      setView((v) => v && zoomAt(v, factor, e.clientX - rect.left, e.clientY - rect.top))
    }
    // React's onWheel listener is passive, and passive listeners can't call
    // preventDefault, so this one is added by hand.
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [viewportRef, hasContent])

  // Last pointer position during a drag; null when not dragging. A ref, not
  // state: it changes on every mouse move and nothing on screen shows it.
  const lastPointer = useRef<{ x: number; y: number } | null>(null)

  const endPan = () => {
    lastPointer.current = null
    setIsPanning(false)
  }

  const imageHandlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0) return // left button only
      // Capture: keep receiving moves even when the pointer leaves the image
      // or the window, so a fast drag doesn't drop the image halfway.
      e.currentTarget.setPointerCapture(e.pointerId)
      lastPointer.current = { x: e.clientX, y: e.clientY }
      setIsPanning(true)
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const last = lastPointer.current
      if (!last) return
      const dx = e.clientX - last.x
      const dy = e.clientY - last.y
      lastPointer.current = { x: e.clientX, y: e.clientY }
      followFit.current = false
      setView((v) => v && panBy(v, dx, dy))
    },
    onPointerUp: endPan,
    onPointerCancel: endPan,
    onLostPointerCapture: endPan,
  }

  return { view, isPanning, fit, imageHandlers }
}
