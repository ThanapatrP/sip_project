// The pipeline being edited: the block list and which block is selected. The
// list, the settings panel and the preview all read it from here, and change it
// only through the actions below.
//
// Nothing is changed in place. An edit makes a new list, with a new object for
// the edited block only; all other blocks stay the same objects. React uses
// that to see what to redraw, and the engine to see what to re-run (chain.ts).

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

interface PipelineState extends RenderInfo {
  /** Top to bottom: the first block gets the source image. */
  readonly blocks: readonly Block[]
  /** The block whose settings are shown. null only when the list is empty. */
  readonly selectedId: string | null
  /** The name, note and seed of the opened preset, so that saving keeps them. */
  readonly presetInfo: PresetInfo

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
}

const firstBlock = createBlock(bayerDither)

export const usePipeline = create<PipelineState>()((set) => {
  const editBlock = (id: string, edit: (block: Block) => Block) =>
    set(({ blocks }) => ({ blocks: blocks.map((block) => (block.id === id ? edit(block) : block)) }))

  return {
    // Not empty at the start, so the first image opened already looks like something.
    blocks: [firstBlock],
    selectedId: firstBlock.id,
    limitedBlocks: [],
    usedPalettes: {},
    presetInfo: {},

    addBlock: (effect) =>
      set(({ blocks }) => {
        const block = createBlock(effect)
        return { blocks: [...blocks, block], selectedId: block.id }
      }),

    removeBlock: (id) =>
      set(({ blocks, selectedId }) => {
        const index = blocks.findIndex((block) => block.id === id)
        const rest = blocks.filter((block) => block.id !== id)
        if (selectedId !== id) return { blocks: rest }
        // The next block moves up into this position; after the last one, take the one before.
        const next = rest[index] ?? rest.at(-1)
        return { blocks: rest, selectedId: next?.id ?? null }
      }),

    selectBlock: (id) => set({ selectedId: id }),

    setEnabled: (id, enabled) => editBlock(id, (block) => ({ ...block, enabled })),

    setParam: (id, name, value) =>
      editBlock(id, (block) => ({ ...block, params: { ...block.params, [name]: value } })),

    moveBlock: (id, index) =>
      set(({ blocks }) => {
        const block = blocks.find((b) => b.id === id)
        return block ? { blocks: blocks.filter((b) => b !== block).toSpliced(index, 0, block) } : {}
      }),

    setRenderInfo: ({ limitedBlocks, usedPalettes }) => set({ limitedBlocks, usedPalettes }),

    openPreset: ({ info, blocks }) => set({ blocks, presetInfo: info, selectedId: blocks[0]?.id ?? null }),
  }
})
