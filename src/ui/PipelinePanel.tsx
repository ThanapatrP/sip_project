import { useState } from 'react'
import { usePipeline } from '../pipeline/store'
import { AddEffectList } from './AddEffectList'
import { BlockList } from './BlockList'
import { Button } from './Button'
import { PanelSection } from './PanelSection'

// The block list. Unlike Photoshop layers, it reads top to bottom: the first
// block gets the source image, and the last block's output is what you see.
export function PipelinePanel() {
  const isEmpty = usePipeline((s) => s.blocks.length === 0)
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
      {isEmpty ? (
        <p className="text-sm text-neutral-500">No effects yet. Effects run from top to bottom.</p>
      ) : (
        <BlockList />
      )}
    </PanelSection>
  )
}
