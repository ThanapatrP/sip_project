// The pipeline being edited: the block list and which block is selected. The
// list, the settings panel and the preview all read it from here, and change it
// only through the actions below.
//
// Nothing is changed in place. An edit makes a new list, with a new object for
// the edited block only; all other blocks stay the same objects. React uses
// that to see what to redraw, and the engine to see what to re-run (chain.ts).
//
// It also makes undo simple: the old lists still exist, unchanged. `past` keeps
// them, and undo puts the last one back. No block is ever copied for it, since
// neighboring lists share all blocks that didn't change.

import { create } from 'zustand'
import { bayerDither } from '../effects/bayerDither'
import { type Block, createBlock } from './block'
import type { AnyEffect } from './effect'
import type { PaletteUse } from './frame'
import type { Param, ParamValue } from './params'
import type { Preset, PresetInfo } from './preset'

/** What the last render found out about the blocks, by block id. Set by the preview. */
export interface RenderInfo {
  /** Held back by the 2048 px limit. */
  readonly limitedBlocks: readonly string[]
  readonly usedPalettes: Readonly<Record<string, PaletteUse>>
}

/** What undo brings back. */
interface Snapshot {
  readonly blocks: readonly Block[]
  readonly presetInfo: PresetInfo
}

/** How many steps can be undone. */
const MAX_STEPS = 100

interface PipelineState extends RenderInfo, Snapshot {
  /** Top to bottom: the first block gets the source image. */
  readonly blocks: readonly Block[]
  /** The block whose settings are shown. null only when the list is empty. */
  readonly selectedId: string | null
  /** The name, note and seed of the opened preset, so that saving keeps them. */
  readonly presetInfo: PresetInfo
  /** The states to go back to, the newest last. */
  readonly past: readonly Snapshot[]
  /** The undone states, the next one to redo last. Any new edit clears them. */
  readonly future: readonly Snapshot[]
  /** The setting being changed. Until endEdit(), more changes to it belong to the same step. */
  readonly openEdit: { readonly id: string; readonly name: string } | null
  /** Whether a click on the preview adds a point to the selected block. */
  readonly isPicking: boolean

  /** Adds a block with default settings at the end, and selects it. */
  addBlock(effect: AnyEffect): void
  /** Removes a block. If it was selected, the one that takes its place becomes selected. */
  removeBlock(id: string): void
  selectBlock(id: string): void
  setEnabled(id: string, enabled: boolean): void
  setParam(id: string, name: string, value: ParamValue<Param>): void
  /** Moves a block to position `index` in the list. */
  moveBlock(id: string, index: number): void
  setRenderInfo(info: RenderInfo): void
  /** Replaces the whole pipeline. */
  openPreset(preset: Preset): void
  setPicking(isPicking: boolean): void
  /** For when another image is opened: points only fit the image they were picked on. Can't be undone. */
  clearPoints(): void
  /** The next change starts a new step, even if it is to the same setting. */
  endEdit(): void
  undo(): void
  redo(): void
}

/** Settings are numbers, texts, booleans, or (lists of) colors or points, so comparing them as text is enough. */
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** `past` without its last step if that changed nothing, like a slider dragged away and back again. */
function finishedSteps({ past, blocks, openEdit }: PipelineState): readonly Snapshot[] {
  const before = past.at(-1)
  if (!openEdit || !before) return past
  const valueIn = (list: readonly Block[]) => list.find((b) => b.id === openEdit.id)?.params[openEdit.name]
  return isSame(valueIn(before.blocks), valueIn(blocks)) ? past.slice(0, -1) : past
}

/** Added to every edit: remembers how things were before it. */
function newStep(state: PipelineState) {
  const { blocks, presetInfo } = state
  return {
    past: [...finishedSteps(state), { blocks, presetInfo }].slice(-MAX_STEPS),
    future: [],
    openEdit: null,
  }
}

/** Puts a snapshot back and selects the block that changed, so its settings show what happened. */
function restore(state: PipelineState, { blocks, presetInfo }: Snapshot) {
  const changed = blocks.find((block) => !state.blocks.includes(block))
  const selected = blocks.find((block) => block.id === state.selectedId)
  return { blocks, presetInfo, selectedId: (changed ?? selected ?? blocks.at(-1))?.id ?? null, openEdit: null }
}

/** The state without any points, also in the steps to undo and redo. */
function withoutPoints(state: PipelineState) {
  // Snapshots share the blocks that didn't change between them, and have to go on doing so.
  const cleared = new Map<Block, Block>()
  const clear = (block: Block) => {
    const names = Object.keys(block.params).filter((name) => block.effect.params[name].type === 'points')
    if (names.every((name) => isSame(block.params[name], []))) return block
    if (!cleared.has(block)) {
      cleared.set(block, { ...block, params: { ...block.params, ...Object.fromEntries(names.map((n) => [n, []])) } })
    }
    return cleared.get(block)!
  }
  const clearAll = <T extends Snapshot>(s: T): T => ({ ...s, blocks: s.blocks.map(clear) })

  // Steps that only changed points now change nothing, so they go.
  const content = ({ blocks, presetInfo }: Snapshot) => [presetInfo, blocks.map((b) => [b.id, b.enabled, b.params])]
  const now = clearAll<Snapshot>({ blocks: state.blocks, presetInfo: state.presetInfo })
  const past = finishedSteps(state).map(clearAll)
  const future = state.future.map(clearAll)
  return {
    ...now,
    past: past.filter((s, i) => !isSame(content(s), content(past[i + 1] ?? now))),
    future: future.filter((s, i) => !isSame(content(s), content(future[i + 1] ?? now))),
    openEdit: null,
  }
}

/**
 * Calls `callback` after every edit, also undo, redo and opening a preset, but not
 * when only the selection changed. Returns a function that stops it.
 */
export function onEdit(callback: () => void): () => void {
  return usePipeline.subscribe(({ blocks }, { blocks: old }) => {
    // Block by block: clearPoints() makes a new list even if there was nothing to clear.
    if (blocks !== old && (blocks.length !== old.length || blocks.some((block, i) => block !== old[i]))) callback()
  })
}

const firstBlock = createBlock(bayerDither)

export const usePipeline = create<PipelineState>()((set) => {
  const editBlock = (blocks: readonly Block[], id: string, change: Partial<Block>) =>
    blocks.map((block) => (block.id === id ? { ...block, ...change } : block))

  return {
    // Not empty at the start, so the first image opened already looks like something.
    blocks: [firstBlock],
    selectedId: firstBlock.id,
    limitedBlocks: [],
    usedPalettes: {},
    presetInfo: {},
    past: [],
    future: [],
    openEdit: null,
    isPicking: false,

    addBlock: (effect) =>
      set((state) => {
        const block = createBlock(effect)
        return { ...newStep(state), blocks: [...state.blocks, block], selectedId: block.id }
      }),

    removeBlock: (id) =>
      set((state) => {
        const { blocks, selectedId } = state
        const index = blocks.findIndex((block) => block.id === id)
        if (index < 0) return {}
        const rest = blocks.filter((block) => block.id !== id)
        if (selectedId !== id) return { ...newStep(state), blocks: rest }
        // The next block moves up into this position; after the last one, take the one before.
        const next = rest[index] ?? rest.at(-1)
        return { ...newStep(state), blocks: rest, selectedId: next?.id ?? null }
      }),

    selectBlock: (id) => set({ selectedId: id }),

    setEnabled: (id, enabled) =>
      set((state) => ({ ...newStep(state), blocks: editBlock(state.blocks, id, { enabled }) })),

    setParam: (id, name, value) =>
      set((state) => {
        const block = state.blocks.find((b) => b.id === id)
        if (!block || isSame(block.params[name], value)) return {}
        const blocks = editBlock(state.blocks, id, { params: { ...block.params, [name]: value } })
        // Still the same drag: `past` already has how it was before it.
        if (state.openEdit?.id === id && state.openEdit.name === name) return { blocks }
        return { ...newStep(state), blocks, openEdit: { id, name } }
      }),

    moveBlock: (id, index) =>
      set((state) => {
        const from = state.blocks.findIndex((b) => b.id === id)
        if (from < 0 || from === index) return {}
        return { ...newStep(state), blocks: state.blocks.toSpliced(from, 1).toSpliced(index, 0, state.blocks[from]) }
      }),

    setRenderInfo: ({ limitedBlocks, usedPalettes }) => set({ limitedBlocks, usedPalettes }),

    openPreset: ({ info, blocks }) =>
      set((state) => ({ ...newStep(state), blocks, presetInfo: info, selectedId: blocks[0]?.id ?? null })),

    setPicking: (isPicking) => set({ isPicking }),

    clearPoints: () => set(withoutPoints),

    endEdit: () => set((state) => (state.openEdit ? { past: finishedSteps(state), openEdit: null } : state)),

    undo: () =>
      set((state) => {
        const past = finishedSteps(state)
        const before = past.at(-1)
        if (!before) return { past, openEdit: null }
        const { blocks, presetInfo } = state
        return { ...restore(state, before), past: past.slice(0, -1), future: [...state.future, { blocks, presetInfo }] }
      }),

    redo: () =>
      set((state) => {
        const after = state.future.at(-1)
        if (!after) return {}
        const { blocks, presetInfo } = state
        return { ...restore(state, after), past: [...state.past, { blocks, presetInfo }], future: state.future.slice(0, -1) }
      }),
  }
})
