import { usePipeline } from '../pipeline/store'

const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent)

const STYLE =
  'grid size-8 shrink-0 place-items-center rounded-md text-neutral-300 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-neutral-400 disabled:bg-transparent disabled:text-neutral-700'

// Drawn, because the arrow characters look different in every font. Redo is the mirror image.
function Arrow({ isRedo = false }: { isRedo?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`size-4 ${isRedo ? '-scale-x-100' : ''}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5.5 2.5 2.5 5.5l3 3M2.5 5.5h7a4 4 0 0 1 0 8H6" />
    </svg>
  )
}

export function UndoButtons() {
  const canUndo = usePipeline((s) => s.past.length > 0)
  const canRedo = usePipeline((s) => s.future.length > 0)
  const undo = usePipeline((s) => s.undo)
  const redo = usePipeline((s) => s.redo)

  return (
    <div className="flex shrink-0">
      <button
        type="button"
        aria-label="Undo"
        title={`Undo (${isApple ? '⌘Z' : 'Ctrl+Z'})`}
        disabled={!canUndo}
        onClick={undo}
        className={STYLE}
      >
        <Arrow />
      </button>
      <button
        type="button"
        aria-label="Redo"
        title={`Redo (${isApple ? '⇧⌘Z' : 'Ctrl+Shift+Z'})`}
        disabled={!canRedo}
        onClick={redo}
        className={STYLE}
      >
        <Arrow isRedo />
      </button>
    </div>
  )
}
