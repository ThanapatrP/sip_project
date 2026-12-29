import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bayerDither } from '../effects/bayerDither'
import { colorControl } from '../effects/colorControl'
import { invert } from '../effects/invert'
import { replaceColors } from '../effects/replaceColors'
import { createBlock } from './block'
import { onEdit, usePipeline } from './store'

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

  describe('undo and redo', () => {
    const brightness = () => state().blocks[1].params.brightness

    it('goes back and forward through every kind of edit', () => {
      const lists = [state().blocks]
      const did = (edit: () => void) => {
        edit()
        lists.push(state().blocks)
      }
      did(() => state().addBlock(colorControl))
      did(() => state().addBlock(invert))
      const [a, b, c] = state().blocks
      did(() => state().setParam(b.id, 'brightness', 0.5))
      did(() => state().setEnabled(a.id, false))
      did(() => state().moveBlock(c.id, 0))
      did(() => state().removeBlock(b.id))
      did(() => state().openPreset({ info: { name: 'Test' }, blocks: [createBlock(invert)] }))
      for (const blocks of lists.toReversed().slice(1)) {
        state().undo()
        expect(state().blocks).toBe(blocks)
      }
      expect(state()).toMatchObject({ past: [], presetInfo: {} })
      for (const blocks of lists.slice(1)) {
        state().redo()
        expect(state().blocks).toBe(blocks)
      }
      expect(state()).toMatchObject({ future: [], presetInfo: { name: 'Test' } })
    })

    it('joins changes to one setting into one step until the edit ends', () => {
      const [, b] = threeBlocks()
      for (const value of [0.1, 0.2, 0.3]) state().setParam(b.id, 'brightness', value)
      state().endEdit()
      for (const value of [0.4, 0.5]) state().setParam(b.id, 'brightness', value)
      state().undo()
      expect(brightness()).toBe(0.3)
      state().undo()
      expect(brightness()).toBe(0)
      state().redo()
      state().redo()
      expect(brightness()).toBe(0.5)
    })

    it('makes a step of its own for another setting, also without endEdit', () => {
      const [, b] = threeBlocks()
      state().setParam(b.id, 'brightness', 0.1)
      state().setParam(b.id, 'contrast', 0.2)
      state().undo()
      expect(state().blocks[1].params).toMatchObject({ brightness: 0.1, contrast: 0 })
    })

    it('makes no step when nothing changes, or a drag ends where it began', () => {
      const [, b, c] = threeBlocks()
      const steps = state().past.length
      state().setParam(b.id, 'brightness', 0)
      state().moveBlock(c.id, 2)
      expect(state().past).toHaveLength(steps)
      state().setParam(b.id, 'brightness', 0.4)
      state().setParam(b.id, 'brightness', 0)
      state().endEdit()
      expect(state().past).toHaveLength(steps)
    })

    it('forgets the undone steps after a new edit', () => {
      state().addBlock(invert)
      state().undo()
      state().addBlock(colorControl)
      state().redo()
      expect(names()).toEqual(['bayer-dither', 'color-control'])
    })

    it('selects the block that changed, and otherwise keeps the selection', () => {
      const [a, b, c] = threeBlocks()
      state().setParam(b.id, 'brightness', 0.5)
      state().selectBlock(a.id)
      state().undo()
      expect(state().selectedId).toBe(b.id)
      state().selectBlock(a.id)
      state().undo() // the last block goes away
      expect(state().selectedId).toBe(a.id)
      state().redo()
      expect(state().selectedId).toBe(c.id)
    })

    it('does nothing when there is nothing to undo or redo', () => {
      const { blocks, selectedId } = state()
      state().undo()
      state().redo()
      expect(state()).toMatchObject({ blocks, selectedId, past: [], future: [] })
    })

    it('keeps the last 100 steps', () => {
      const [a] = state().blocks
      for (let i = 0; i < 130; i++) state().setEnabled(a.id, i % 2 === 1)
      expect(state().past).toHaveLength(100)
    })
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

describe('points', () => {
  const point = { x: 0.5, y: 0.5 }
  const selected = () => state().blocks.find((b) => b.id === state().selectedId)!

  it('are one undo step each', () => {
    state().addBlock(replaceColors)
    const { id } = selected()
    state().setParam(id, 'points', [point])
    state().endEdit()
    state().setParam(id, 'points', [point, { x: 0, y: 0 }])
    state().undo()
    expect(selected().params.points).toEqual([point])
  })

  it('are gone everywhere once another image is opened, along with their undo steps', () => {
    state().addBlock(replaceColors)
    const { id } = selected()
    state().setParam(id, 'points', [point])
    state().setParam(id, 'tolerance', 0.3)
    state().setParam(id, 'points', [])
    state().undo()
    state().clearPoints()
    expect(selected().params).toMatchObject({ points: [], tolerance: 0.3 })
    expect(state().future).toEqual([])
    state().undo()
    expect(selected().params).toMatchObject({ points: [], tolerance: 0.1 })
    state().undo()
    expect(names()).toEqual(['bayer-dither'])
    state().redo()
    state().redo()
    expect(selected().params).toMatchObject({ points: [], tolerance: 0.3 })
  })

  it('leaves blocks without points alone', () => {
    const blocks = threeBlocks()
    state().clearPoints()
    state().blocks.forEach((block, i) => expect(block).toBe(blocks[i]))
    expect(state().past).toHaveLength(2)
  })
})

describe('onEdit', () => {
  it('reports every edit, undo and redo, and nothing else', () => {
    const callback = vi.fn()
    const stop = onEdit(callback)
    const { id } = state().blocks[0]

    state().setParam(id, 'strength', 0.5)
    expect(callback).toHaveBeenCalledTimes(1)
    state().addBlock(replaceColors)
    expect(callback).toHaveBeenCalledTimes(2)
    state().undo()
    state().redo()
    expect(callback).toHaveBeenCalledTimes(4)

    state().selectBlock(id)
    state().setPicking(true)
    state().endEdit()
    state().clearPoints() // there are none
    state().setParam(id, 'strength', 0.5) // the same value
    expect(callback).toHaveBeenCalledTimes(4)

    stop()
    state().removeBlock(id)
    expect(callback).toHaveBeenCalledTimes(4)
  })

  it('reports it when points are cleared', () => {
    state().addBlock(replaceColors)
    state().setParam(state().selectedId!, 'points', [{ x: 0.5, y: 0.5 }])
    const callback = vi.fn()
    const stop = onEdit(callback)
    state().clearPoints()
    stop()
    expect(callback).toHaveBeenCalledTimes(1)
  })
})
