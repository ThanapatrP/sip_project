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

  // Like any dropdown, a click elsewhere, tabbing away or Escape closes it.
  // The trigger button doesn't count as elsewhere: "Cancel" closes it directly.
  useEffect(() => {
    if (!isAdding) return
    const trigger = actions.current?.querySelector<HTMLElement>('[aria-expanded]')
    // Move keyboard focus into the list so arrow keys and Enter work right away.
    dropdown.current?.querySelector<HTMLButtonElement>('button')?.focus()

    const onPointerDown = ({ target }: PointerEvent) => {
      const isInside = [actions, dropdown].some((ref) => ref.current?.contains(target as Node))
      if (!isInside) setIsAdding(false)
    }
    const onFocusIn = ({ target }: FocusEvent) => {
      const node = target as Node | null
      const isInside = dropdown.current?.contains(node) || trigger?.contains(node)
      if (!isInside) setIsAdding(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      setIsAdding(false)
      trigger?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('focusin', onFocusIn)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('focusin', onFocusIn)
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
                actions.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus()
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
