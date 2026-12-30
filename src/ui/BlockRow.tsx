import type { KeyboardEvent } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import type { Block } from '../pipeline/block'
import { usePipeline } from '../pipeline/store'

interface Props {
  block: Block
  isSelected: boolean
  /** Its name was clicked. The row has selected it already. */
  onOpen(): void
  /** Removes this block and moves keyboard focus to a neighbor. */
  onRemove(): void
  /** Moves keyboard focus to another row in the list. */
  onNavigate(target: 'prev' | 'next' | 'first' | 'last'): void
}

// One block in the pipeline list. Clicking its name selects it, which shows
// its settings below. The name is a real button, so the keyboard works too.
export function BlockRow({ block, isSelected, onOpen, onRemove, onNavigate }: Props) {
  const selectBlock = usePipeline((s) => s.selectBlock)
  const setEnabled = usePipeline((s) => s.setEnabled)
  const name = block.name ?? block.effect.name
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: block.id,
  })

  const onSelectKeyDown = (e: KeyboardEvent) => {
    const map = { ArrowUp: 'prev', ArrowDown: 'next', Home: 'first', End: 'last' } as const
    if (!(e.key in map)) return
    e.preventDefault()
    onNavigate(map[e.key as keyof typeof map])
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined, transition }}
      className={`flex items-center rounded-md ${isSelected ? 'bg-neutral-800' : 'bg-neutral-950 hover:bg-neutral-900'} ${isDragging ? 'relative z-10 shadow-lg shadow-black' : ''}`}
    >
      {/* Only the handle drags, so clicking and scrolling the list keep working.
          touch-none: a finger on the handle moves the row instead of scrolling. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Move ${name}`}
        title="Drag to reorder, or press Space then arrow keys"
        className="shrink-0 cursor-grab touch-none self-stretch rounded-md pr-1 pl-2 text-neutral-600 hover:text-neutral-300 focus-visible:outline-2 focus-visible:outline-neutral-400"
      >
        ⠿
      </button>
      {/* The label makes a bigger target than the box itself, for fingers. */}
      <label className="flex shrink-0 items-center self-stretch px-1" title={block.enabled ? 'Turn off' : 'Turn on'}>
        <input
          type="checkbox"
          aria-label={`${name} on`}
          checked={block.enabled}
          onChange={(e) => setEnabled(block.id, e.target.checked)}
          className="size-4 rounded-sm accent-neutral-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
        />
      </label>
      <button
        type="button"
        data-block-select
        aria-current={isSelected || undefined}
        title={block.note}
        onKeyDown={onSelectKeyDown}
        onClick={() => {
          selectBlock(block.id)
          onOpen()
        }}
        className={`min-w-0 flex-1 truncate rounded-md py-2 pl-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-neutral-400 ${block.enabled ? 'text-neutral-200' : 'text-neutral-500'}`}
      >
        {name}
      </button>
      <button
        type="button"
        aria-label={`Remove ${name}`}
        title="Remove"
        onClick={onRemove}
        className="shrink-0 rounded-md px-3 py-2 text-sm text-neutral-500 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-400"
      >
        ✕
      </button>
    </li>
  )
}
