import { useEffect, useRef, useState } from 'react'
import { PRESET_FILE_TYPES, presetFileName, presetFromText, presetToText } from '../pipeline/presetFile'
import { usePipeline } from '../pipeline/store'
import { platform } from '../platform'
import { AddEffectList } from './AddEffectList'
import { BlockList } from './BlockList'
import { Button } from './Button'
import { PanelSection } from './PanelSection'
import { UndoButtons } from './UndoButtons'

interface Props {
  /** A block was clicked, which also selected it. */
  onOpenBlock(): void
  /** Shows the effects to choose from somewhere else. Left out: they open inside this panel. */
  onAddEffect?: () => void
}

// The block list. Unlike Photoshop layers, it reads top to bottom: the first
// block gets the source image, and the last block's output is what you see.
export function PipelinePanel({ onOpenBlock, onAddEffect }: Props) {
  const isEmpty = usePipeline((s) => s.blocks.length === 0)
  const presetInfo = usePipeline((s) => s.presetInfo)
  const addBlock = usePipeline((s) => s.addBlock)
  const openPreset = usePipeline((s) => s.openPreset)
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

  const [error, setError] = useState<string | null>(null)

  const open = async () => {
    const file = await platform.pickFile(PRESET_FILE_TYPES)
    if (!file) return
    try {
      // If anything is wrong with the file this throws first, so the current pipeline stays as it is.
      openPreset(presetFromText(await file.text()))
      setError(null)
    } catch (e) {
      setError(`Couldn't open "${file.name}". ${(e as Error).message}`)
    }
  }

  const save = async () => {
    // Read at the moment of saving, so this component doesn't re-render on every slider step.
    const { blocks } = usePipeline.getState()
    const text = presetToText({ info: presetInfo, blocks })
    try {
      await platform.saveFile(new Blob([text], { type: 'application/json' }), presetFileName(presetInfo.name))
      setError(null)
    } catch (e) {
      setError(`Couldn't save the preset. ${(e as Error).message}`)
    }
  }

  return (
    <PanelSection
      title="Pipeline"
      besideTitle={<UndoButtons />}
      wrap
      action={
        <div ref={actions} className="flex flex-wrap gap-2">
          <Button onClick={open} title="Replace the pipeline with one from a preset file">
            Open preset…
          </Button>
          <Button onClick={save} title="Save the pipeline as a preset file, without the image">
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
      {error && (
        <p role="alert" className="mb-3 rounded-md bg-red-950/90 px-3 py-2 text-sm break-words text-red-200">
          {error}
        </p>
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
