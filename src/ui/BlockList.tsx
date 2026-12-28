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

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-1">
          {blocks.map((block) => (
            <BlockRow key={block.id} block={block} isSelected={block.id === selectedId} onOpen={onOpenBlock} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
