import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { type Region, WHOLE_IMAGE } from '../../pipeline/frame'
import { fitView, panBy, union, wheelZoomFactor, zoomAt, type Size, type View } from './viewTransform'

/**
 * Pan (left-drag on the image) and zoom (mouse wheel / trackpad) for the preview.
 *
 * `content` is the opened image, and all positions are measured in its pixels.
 * A new object means a newly opened image, which is fitted to the viewport.
 * `region` is the part of it that the result shows, after crops and extends.
 */
export function usePanZoom(viewportRef: RefObject<HTMLElement | null>, content: Size | null, region: Region) {
  const [view, setView] = useState<View | null>(null)
  const [isPanning, setIsPanning] = useState(false)

  // What is kept fitted when the viewport or the result changes size:
  //  - 'all': the opened image plus whatever sticks out of it. While cropping
  //    this stays the same, so the picture doesn't move and only its edges do.
  //    While extending it grows, so the view zooms out to show the new space.
  //  - 'result': only what is left after a crop. That is what Fit shows.
  //  - null: nothing. Panning or zooming means the user chose their own view.
  const following = useRef<'all' | 'result' | null>('all')

  const refit = useCallback(() => {
    const el = viewportRef.current
    if (!el || !content || !following.current) return
    const { x, y, width, height } = following.current === 'all' ? union(region, WHOLE_IMAGE) : region
    const area = {
      x: x * content.width,
      y: y * content.height,
      width: width * content.width,
      height: height * content.height,
    }
    setView(fitView(area, { width: el.clientWidth, height: el.clientHeight }))
  }, [viewportRef, content, region])

  // Fits each newly opened image, and follows crops and extends. A layout effect
  // runs before the browser paints, so nothing shows for a frame at the old position.
  const lastContent = useRef<Size | null>(null)
  useLayoutEffect(() => {
    const isNewImage = content !== lastContent.current
    lastContent.current = content
    if (isNewImage || following.current) following.current = 'all'
    refit()
  }, [content, refit])

  const fit = () => {
    following.current = 'result'
    refit()
  }

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const observer = new ResizeObserver(refit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [viewportRef, refit])

  const hasContent = content !== null
  useEffect(() => {
    const el = viewportRef.current
    if (!el || !hasContent) return
    const onWheel = (e: WheelEvent) => {
      // Stop the page from scrolling, and Chrome from zooming the whole page on a pinch.
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const factor = wheelZoomFactor(e)
      following.current = null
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
      following.current = null
      setView((v) => v && panBy(v, dx, dy))
    },
    onPointerUp: endPan,
    onPointerCancel: endPan,
    onLostPointerCapture: endPan,
  }

  return { view, isPanning, fit, imageHandlers }
}
