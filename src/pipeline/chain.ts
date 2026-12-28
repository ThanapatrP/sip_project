// Runs a list of blocks in order: each block's output is the next one's input.
//
// Only the bookkeeping lives here: what runs when, and which images can be
// freed. The actual drawing is the host's job (gl/blockRunner.ts), so all of
// this can be tested without a GPU. F is whatever the host uses as an image.

import type { Block } from './block'

export interface ChainHost<F> {
  /**
   * Runs one block and returns a new image. Never changes `input`.
   *
   * It may have to wait, and `input` can be freed during a wait if a newer run
   * starts. So after every `await` it must check isCurrent(), and return null
   * without touching `input` if that is false.
   */
  run(block: Block, input: F, isCurrent: () => boolean): Promise<F | null>
  /** Frees an image that run() returned. */
  release(image: F): void
}

/** A block that has run, and what came out. */
interface CacheEntry<F> {
  readonly block: Block
  readonly output: F
}

export class BlockChain<F> {
  private readonly host: ChainHost<F>
  /** The number of the newest run. A run with a lower number is outdated. */
  private latest = 0
  private source: F | null = null
  /**
   * The output of every block that has run, in pipeline order. Entry 0 ran on
   * the source, and every other entry on the output of the one before it.
   */
  private cache: CacheEntry<F>[] = []
  /** What the last finished run returned, unless that was the source itself. Usually also the last cache entry. */
  private result: F | null = null

  constructor(host: ChainHost<F>) {
    this.host = host
  }

  /**
   * Runs the enabled blocks (without idle ones, see Effect.isIdle) on `source` and returns the last one's output, or
   * `source` itself if there are none. The result belongs to the chain: it
   * stays valid until a later run finishes, or until reset().
   *
   * Blocks before the first change are not run again: their output is still in
   * the cache. Everything after it has to be, because its input changed.
   *
   * Runs can overlap, because a block may have to wait (for a Worker, say)
   * while the user keeps dragging a slider. Without care, an old run could
   * finish last and replace the newer result. So every run gets a number, and
   * one that is no longer the newest stops and returns null.
   */
  async run(source: F, blocks: readonly Block[]): Promise<F | null> {
    const id = ++this.latest
    const isCurrent = () => id === this.latest
    if (source !== this.source) this.dropCacheFrom(0)
    this.source = source

    const enabled = blocks.filter((block) => block.enabled && !block.effect.isIdle?.(block.params))
    let unchanged = 0
    while (
      unchanged < Math.min(enabled.length, this.cache.length) &&
      givesSameOutput(enabled[unchanged], this.cache[unchanged].block)
    ) {
      unchanged++
    }
    this.dropCacheFrom(unchanged)

    let image = this.cache.at(-1)?.output ?? source
    for (const block of enabled.slice(unchanged)) {
      let output: F | null
      try {
        output = await this.host.run(block, image, isCurrent)
      } catch (e) {
        // Nobody is waiting for an outdated run, so its errors don't matter either.
        if (!isCurrent()) return null
        throw e
      }
      if (!output) return null
      // A newer run has already changed the cache, so this output has no place in it.
      if (!isCurrent()) {
        this.host.release(output)
        return null
      }
      this.cache.push({ block, output })
      image = output
    }

    this.replaceResult(image === source ? null : image)
    return image
  }

  /** Stops the current run and frees everything. Call it before freeing the source image. */
  reset() {
    this.latest++
    this.dropCacheFrom(0)
    this.replaceResult(null)
    this.source = null
  }

  private dropCacheFrom(index: number) {
    for (const { output } of this.cache.splice(index)) {
      // The last result is still on screen, so it has to outlive its cache entry.
      if (output !== this.result) this.host.release(output)
    }
  }

  private replaceResult(next: F | null) {
    const previous = this.result
    this.result = next
    if (previous === null || previous === next) return
    if (!this.cache.some(({ output }) => output === previous)) this.host.release(previous)
  }
}

/**
 * Whether two blocks turn the same input into the same output. An edit always
 * makes a new params object (block.ts), so comparing the objects is enough.
 */
function givesSameOutput(a: Block, b: Block): boolean {
  return a.effect === b.effect && a.params === b.params
}
