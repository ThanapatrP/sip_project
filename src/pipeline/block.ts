import type { AnyEffect } from './effect'
import { defaultParams, type ParamSchema, type ParamValues } from './params'

/**
 * One entry in the pipeline: an effect plus this block's own settings. Never
 * changed in place. An edit makes a new Block with a new `params` object, so
 * "did this block change?" is a simple `===`.
 */
export interface Block {
  /** Tells blocks apart while the app runs, e.g. two of the same effect. Not stored in presets. */
  readonly id: string
  readonly effect: AnyEffect
  readonly params: ParamValues<ParamSchema>
  /** Blocks that are off stay in the list, but the image skips them. */
  readonly enabled: boolean
  /** From a preset, shown instead of the effect's name. */
  readonly name?: string
  /** From a preset: a comment by its author. */
  readonly note?: string
}

// A counter, not crypto.randomUUID(): browsers only offer that on HTTPS and
// localhost, so it would fail when testing from a phone over the network.
let lastId = 0

/** A new block with the effect's default settings. */
export function createBlock(effect: AnyEffect): Block {
  return { id: `block-${++lastId}`, effect, params: defaultParams(effect.params), enabled: true }
}
