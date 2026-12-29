import { useEffect, useRef, useState } from 'react'
import { usePipeline } from '../pipeline/store'
import { AddEffectList } from './AddEffectList'
import { BlockList } from './BlockList'
import { Button } from './Button'
import { ErrorMessage } from './Message'
import { PanelSection } from './PanelSection'
import { UndoButtons } from './UndoButtons'
import type { PresetFile } from './usePresetFile'

interface Props {
  presetFile: PresetFile
  /** A block was clicked, which also selected it. */
  onOpenBlock(): void
  /** Shows the effects to choose from somewhere else. Left out: they open inside this panel. */
  onAddEffect?: () => void
}

// The block list. Unlike Photoshop layers, it reads top to bottom: the first
// block gets the source image, and the last block's output is what you see.
export function PipelinePanel({ presetFile, onOpenBlock, onAddEffect }: Props) {
  const isEmpty = usePipeline((s) => s.blocks.length === 0)
  const presetInfo = usePipeline((s) => s.presetInfo)
  const addBlock = usePipeline((s) => s.addBlock)
  const [isOpen, setIsAdding] = useState(false)
  const isAdding = isOpen && !onAddEffect
  const actions = useRef<HTMLDivElement>(null)
  const dropdown = useRef<HTMLDivElement>(null)

  // Like any dropdown, a click elsewhere or Escape closes it. The buttons don't
  // count as elsewhere: "Cancel" would close it, and its click open it again.
  useEffect(() => {
    if (!isAdding) return
    const onPointerDown = ({ target }: PointerEvent) => {
      const isInside = [actions, dropdown].some((ref) => ref.current?.contains(target as Node))
      if (!isInside) setIsAdding(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setIsAdding(false)
      actions.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isAdding])

  return (
    <PanelSection
      title="Pipeline"
      besideTitle={<UndoButtons />}
      wrap
      action={
        <div ref={actions} className="flex flex-wrap gap-2">
          <Button onClick={presetFile.pick} title="Replace the pipeline with one from a preset file">
            Open preset…
          </Button>
          <Button onClick={presetFile.save} title="Save the pipeline as a preset file, without the image">
            Save preset
          </Button>
          <Button onClick={onAddEffect ?? (() => setIsAdding(!isAdding))} expanded={isAdding}>
            {isAdding ? 'Cancel' : 'Add effect'}
          </Button>
        </div>
      }
      dropdown={
        isAdding && (
          <div ref={dropdown} className="flex min-h-0 flex-col">
            <AddEffectList
              onPick={(effect) => {
                addBlock(effect)
                setIsAdding(false)
              }}
            />
          </div>
        )
      }
    >
      {presetFile.error && (
        <div className="mb-3">
          <ErrorMessage onClose={presetFile.clearError}>{presetFile.error}</ErrorMessage>
        </div>
      )}
      {presetInfo.name && (
        <p className="mb-2 truncate text-sm text-neutral-400" title={presetInfo.note}>
          {presetInfo.name}
        </p>
      )}
      {isEmpty ? (
        <p className="text-sm text-neutral-500">No effects yet. Effects run from top to bottom.</p>
      ) : (
        <BlockList onOpenBlock={onOpenBlock} />
      )}
    </PanelSection>
  )
}
