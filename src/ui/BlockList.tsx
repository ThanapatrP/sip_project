import { useRef } from 'react'
import { flushSync } from 'react-dom'
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { usePipeline } from '../pipeline/store'
import { BlockRow } from './BlockRow'

/** Rows only move up and down, however the pointer moves. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })

// The blocks, in an order that can be changed by dragging a row's handle, or
// with the keyboard: Space on the handle, arrow keys, Space again.
//
// While dragging, dnd-kit only shifts the rows on screen. The store changes
// once, on release, so the pipeline runs once instead of at every row passed.
export function BlockList({ onOpenBlock }: { onOpenBlock(): void }) {
  const blocks = usePipeline((s) => s.blocks)
  const selectedId = usePipeline((s) => s.selectedId)
  const moveBlock = usePipeline((s) => s.moveBlock)
  const removeBlock = usePipeline((s) => s.removeBlock)
  const listRef = useRef<HTMLOListElement>(null)
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || over.id === active.id) return
    moveBlock(
      String(active.id),
      blocks.findIndex((block) => block.id === over.id),
    )
  }

  const focusBlockAt = (index: number) => {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-block-select]')
    if (!buttons || buttons.length === 0) return false
    const clamped = Math.min(buttons.length - 1, Math.max(0, index))
    buttons[clamped].focus()
    return true
  }

  const handleRemove = (id: string, index: number) => {
    // Capture the parent section before removal; the <ol> unmounts if this was the last block.
    const section = listRef.current?.closest('section')
    flushSync(() => removeBlock(id))
    if (!focusBlockAt(index)) {
      section?.querySelector<HTMLElement>('[aria-expanded]')?.focus()
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
        <ol ref={listRef} className="flex flex-col gap-1">
          {blocks.map((block, index) => (
            <BlockRow
              key={block.id}
              block={block}
              isSelected={block.id === selectedId}
              onOpen={onOpenBlock}
              onRemove={() => handleRemove(block.id, index)}
              onNavigate={(target) => {
                if (target === 'prev') focusBlockAt(index - 1)
                else if (target === 'next') focusBlockAt(index + 1)
                else if (target === 'first') focusBlockAt(0)
                else focusBlockAt(blocks.length - 1)
              }}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
