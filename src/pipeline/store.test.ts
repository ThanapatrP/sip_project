import { beforeEach, describe, expect, it } from 'vitest'
import { bayerDither } from '../effects/bayerDither'
import { colorControl } from '../effects/colorControl'
import { invert } from '../effects/invert'
import { createBlock } from './block'
import { usePipeline } from './store'

const state = () => usePipeline.getState()
const names = () => state().blocks.map((b) => b.effect.id)

beforeEach(() => usePipeline.setState(usePipeline.getInitialState(), true))

/** Starts from three blocks: bayer-dither, color-control, invert. The last one is selected. */
function threeBlocks() {
  state().addBlock(colorControl)
  state().addBlock(invert)
  return state().blocks
}

describe('pipeline store', () => {
  it('starts with one selected dither block', () => {
    expect(names()).toEqual([bayerDither.id])
    expect(state().selectedId).toBe(state().blocks[0].id)
  })

  it('adds blocks at the end and selects them', () => {
    const blocks = threeBlocks()
    expect(names()).toEqual(['bayer-dither', 'color-control', 'invert'])
    expect(state().selectedId).toBe(blocks[2].id)
    expect(blocks[1].params).toEqual({ brightness: 0, contrast: 0, hue: 0, saturation: 0 })
  })

  it('can hold the same effect twice, with separate settings', () => {
    state().addBlock(colorControl)
    state().addBlock(colorControl)
    const [, first, second] = state().blocks
    expect(first.id).not.toBe(second.id)
    state().setParam(second.id, 'brightness', 0.5)
    expect(state().blocks.map((b) => b.params.brightness)).toEqual([undefined, 0, 0.5])
  })

  it('selects a neighbor when the selected block is removed', () => {
    const [a, b, c] = threeBlocks()
    state().selectBlock(b.id)
    state().removeBlock(b.id)
    expect(state().selectedId).toBe(c.id)
    state().removeBlock(c.id)
    expect(state().selectedId).toBe(a.id)
    state().removeBlock(a.id)
    expect(state()).toMatchObject({ blocks: [], selectedId: null })
  })

  it('keeps the selection when another block is removed', () => {
    const [a, , c] = threeBlocks()
    state().removeBlock(a.id)
    expect(state().selectedId).toBe(c.id)
  })

  // The engine compares params objects to see what changed.
  it('gives only the edited block a new params object', () => {
    const [a, b, c] = threeBlocks()
    state().setParam(b.id, 'brightness', 0.3)
    const [a2, b2, c2] = state().blocks
    expect(b2.params).not.toBe(b.params)
    expect(a2).toBe(a)
    expect(c2).toBe(c)
  })

  it('keeps the params object when a block is turned off and on', () => {
    const [a] = threeBlocks()
    state().setEnabled(a.id, false)
    expect(state().blocks[0]).toMatchObject({ enabled: false })
    expect(state().blocks[0].params).toBe(a.params)
  })

  it('replaces everything when a preset is opened', () => {
    threeBlocks()
    const blocks = [createBlock(invert), createBlock(colorControl)]
    state().openPreset({ info: { name: 'Test' }, blocks })
    expect(state()).toMatchObject({ blocks, selectedId: blocks[0].id, presetInfo: { name: 'Test' } })
    state().openPreset({ info: {}, blocks: [] })
    expect(state()).toMatchObject({ blocks: [], selectedId: null, presetInfo: {} })
  })

  it.each([
    { from: 0, to: 2, order: ['color-control', 'invert', 'bayer-dither'] },
    { from: 2, to: 0, order: ['invert', 'bayer-dither', 'color-control'] },
    { from: 1, to: 1, order: ['bayer-dither', 'color-control', 'invert'] },
  ])('moves a block from $from to $to', ({ from, to, order }) => {
    const blocks = threeBlocks()
    state().moveBlock(blocks[from].id, to)
    expect(names()).toEqual(order)
  })
})
