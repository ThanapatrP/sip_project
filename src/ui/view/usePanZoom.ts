import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { type Region, WHOLE_IMAGE } from '../../pipeline/frame'
import { fitView, panBy, pinch, union, wheelZoomFactor, zoomAt, type Point, type Size, type View } from './viewTransform'

/** A press that moves less than this, in CSS pixels, is a tap and not a drag. */
const TAP_DISTANCE = 6
/** How far one arrow press pans the preview, in CSS pixels (Shift multiplies by 3). */
const KEY_PAN = 40
/** How much one +/- key press zooms the preview. */
const KEY_ZOOM = 1.25

/**
 * Pan (left-drag, or one finger) and zoom (mouse wheel, trackpad, or two
 * fingers) for the preview.
 *
 * `content` is the opened image, and all positions are measured in its pixels.
 * A new object means a newly opened image, which is fitted to the viewport.
 * `region` is the part of it that the result shows, after crops and extends.
 * `onTap` gets clicks and taps, as a position in the viewport.
 */
export function usePanZoom(
  viewportRef: RefObject<HTMLElement | null>,
  content: Size | null,
  region: Region,
  onTap?: (at: Point) => void,
) {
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

  // Where every pressed pointer is: the mouse, or one per finger. A ref, not
  // state: it changes on every move and nothing on screen shows it.
  const pointers = useRef(new Map<number, Point>())
  // Where the current press started, while it can still become a tap.
  const tap = useRef<Point | null>(null)

  const release = (e: PointerEvent<HTMLElement>) => {
    // The other finger, if there is one, goes on dragging from where it is.
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) setIsPanning(false)
  }

  /** For the whole viewport, so that a finger next to the picture counts too. */
  const viewportHandlers = {
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return
      const el = viewportRef.current
      if (!el) return

      const step = e.shiftKey ? KEY_PAN * 3 : KEY_PAN
      const pan: Record<string, [number, number]> = {
        ArrowLeft: [step, 0],
        ArrowRight: [-step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
      }
      if (e.key in pan) {
        const [dx, dy] = pan[e.key]
        following.current = null
        setView((v) => v && panBy(v, dx, dy))
      } else if (e.key === '+' || e.key === '=') {
        following.current = null
        setView((v) => v && zoomAt(v, KEY_ZOOM, el.clientWidth / 2, el.clientHeight / 2))
      } else if (e.key === '-' || e.key === '_') {
        following.current = null
        setView((v) => v && zoomAt(v, 1 / KEY_ZOOM, el.clientWidth / 2, el.clientHeight / 2))
      } else if (e.key === '0') {
        fit()
      } else {
        return
      }
      e.preventDefault()
    },
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0) return // left button only
      // Text in an error message can still be selected.
      if ((e.target as Element).closest('[role="alert"]')) return
      // Capture: keep receiving moves even when the pointer leaves the viewport
      // or the window, so a fast drag doesn't drop the image halfway.
      e.currentTarget.setPointerCapture(e.pointerId)
      // A second finger makes it a pinch.
      tap.current = pointers.current.size === 0 ? pointIn(e) : null
      pointers.current.set(e.pointerId, pointIn(e))
      setIsPanning(true)
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const before = pointers.current.get(e.pointerId)
      if (!before) return
      const after = pointIn(e)
      if (tap.current) {
        // Hands shake: the picture stays still until it is clearly a drag.
        if (Math.hypot(after.x - tap.current.x, after.y - tap.current.y) < TAP_DISTANCE) return
        tap.current = null
      }
      // Every finger has its own move events, so one moves while the other stands still.
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1]
      pointers.current.set(e.pointerId, after)
      following.current = null
      setView((v) => {
        if (!v) return v
        return other ? pinch(v, [before, other], [after, other]) : panBy(v, after.x - before.x, after.y - before.y)
      })
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      if (tap.current && pointers.current.has(e.pointerId)) onTap?.(tap.current)
      tap.current = null
      release(e)
    },
    onPointerCancel: release,
    onLostPointerCapture: release,
  }

  return { view, isPanning, fit, viewportHandlers }
}

function pointIn(e: PointerEvent<HTMLElement>): Point {
  const rect = e.currentTarget.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}
