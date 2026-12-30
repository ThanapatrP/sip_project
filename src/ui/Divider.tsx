import { type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { useIsSideBySide } from './useIsSmallScreen'

interface Props {
  /** The panel's part of the window, from 0 to 1. */
  share: number
  min: number
  max: number
  onChange(share: number): void
  /** Double-click or double-tap: back to the normal size. */
  onReset(): void
}

// The handle between the preview and the panel. Dragging it makes one bigger and
// the other smaller. It is the panel's first child, so it takes its space from
// the panel and never covers the preview.
export function Divider({ share, min, max, onChange, onReset }: Props) {
  const isSideBySide = useIsSideBySide()
  // How far from the panel's edge it was grabbed, so the edge doesn't jump to the pointer.
  const grabbedAt = useRef<number | null>(null)

  const change = (next: number) => onChange(Math.min(max, Math.max(min, next)))

  /** The panel's edge and the whole window, along the direction of the drag. */
  const measure = (e: PointerEvent<HTMLElement>) => {
    const panel = e.currentTarget.parentElement!.getBoundingClientRect()
    return isSideBySide
      ? { pointer: e.clientX, edge: panel.left, end: panel.right, total: window.innerWidth }
      : { pointer: e.clientY, edge: panel.top, end: panel.bottom, total: window.innerHeight }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    // Toward the preview makes the panel bigger.
    const [bigger, smaller] = isSideBySide ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    if (e.key === bigger || e.key === smaller) {
      e.preventDefault()
      change(share + (e.key === bigger ? 0.05 : -0.05))
    } else if (e.key === 'Home') {
      e.preventDefault()
      change(min)
    } else if (e.key === 'End') {
      e.preventDefault()
      change(max)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      onReset()
    }
  }

  const release = () => {
    grabbedAt.current = null
  }

  return (
    <div
      role="separator"
      aria-label="Resize the panel"
      aria-orientation={isSideBySide ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(share * 100)}
      aria-valuemin={min * 100}
      aria-valuemax={max * 100}
      title="Drag to resize, double-click or press Enter to reset"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const { pointer, edge } = measure(e)
        grabbedAt.current = pointer - edge
      }}
      onPointerMove={(e) => {
        if (grabbedAt.current === null || !e.isPrimary) return
        const { pointer, end, total } = measure(e)
        change((end - (pointer - grabbedAt.current)) / total)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      // Wide enough for a finger on phones, slim on desktop.
      className="group flex h-6 shrink-0 cursor-row-resize touch-none items-center justify-center select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-400 landscape:h-auto landscape:w-5 landscape:cursor-col-resize desktop:h-auto desktop:w-2 desktop:cursor-col-resize"
    >
      <div className="h-1 w-10 rounded-full bg-neutral-600 group-hover:bg-neutral-400 group-active:bg-neutral-300 landscape:h-10 landscape:w-1 desktop:h-10 desktop:w-1" />
    </div>
  )
}
