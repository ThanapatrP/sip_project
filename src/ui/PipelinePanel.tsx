import { useState } from 'react'
import { usePipeline } from '../pipeline/store'
import { AddEffectList } from './AddEffectList'
import { BlockRow } from './BlockRow'
import { Button } from './Button'
import { PanelSection } from './PanelSection'

// The block list. Unlike Photoshop layers, it reads top to bottom: the first
// block gets the source image, and the last block's output is what you see.
export function PipelinePanel() {
  const blocks = usePipeline((s) => s.blocks)
  const selectedId = usePipeline((s) => s.selectedId)
  const addBlock = usePipeline((s) => s.addBlock)
  const [isAdding, setIsAdding] = useState(false)

  return (
    <PanelSection
      title="Pipeline"
      action={
        <Button onClick={() => setIsAdding(!isAdding)} expanded={isAdding}>
          {isAdding ? 'Cancel' : 'Add effect'}
        </Button>
      }
    >
      {isAdding && (
        <AddEffectList
          onPick={(effect) => {
            addBlock(effect)
            setIsAdding(false)
          }}
        />
      )}
      {blocks.length > 0 ? (
        <ol className="flex flex-col gap-1">
          {blocks.map((block) => (
            <BlockRow key={block.id} block={block} isSelected={block.id === selectedId} />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-neutral-500">No effects yet. Effects run from top to bottom.</p>
      )}
    </PanelSection>
  )
}
