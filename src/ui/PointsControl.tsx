import { useEffect } from 'react'
import type { ImagePoint } from '../pipeline/frame'
import { usePipeline } from '../pipeline/store'
import { Button } from './Button'

interface Props {
  label: string
  value: readonly ImagePoint[]
  onChange(value: readonly ImagePoint[]): void
}

// Turns picking on and off. The picking itself happens on the preview
// (PreviewArea.tsx), for the points of the selected block.
export function PointsControl({ label, value, onChange }: Props) {
  const isPicking = usePipeline((s) => s.isPicking)
  const setPicking = usePipeline((s) => s.setPicking)

  // Picking ends when these settings disappear: another block is selected, this
  // one is removed, or the settings window on a phone is closed.
  useEffect(() => () => setPicking(false), [setPicking])

  useEffect(() => {
    if (!isPicking) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Capture phase + stopPropagation: exits picking without also closing a phone settings popup.
      e.preventDefault()
      e.stopPropagation()
      setPicking(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isPicking, setPicking])

  const hint = isPicking
    ? 'Click the areas to change. Click a dot to remove it. Later effects are hidden until you are done.'
    : 'No points yet, so this effect does nothing. Pick the areas to change on the picture.'

  return (
    <div className="text-sm text-neutral-300">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {label} <span className="text-neutral-500 tabular-nums">{value.length}</span>
        </span>
        <div className="flex gap-2">
          {value.length > 0 && <Button onClick={() => onChange([])}>Clear</Button>}
          <Button onClick={() => setPicking(!isPicking)}>{isPicking ? 'Done' : 'Pick on picture'}</Button>
        </div>
      </div>
      {(isPicking || value.length === 0) && <p className="mt-2 text-neutral-500">{hint}</p>}
    </div>
  )
}
