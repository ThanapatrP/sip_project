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

export class BlockChain<F> {
  private readonly host: ChainHost<F>
  /** The number of the newest run. A run with a lower number is outdated. */
  private latest = 0
  /** What the last finished run returned, unless that was the source itself. */
  private result: F | null = null

  constructor(host: ChainHost<F>) {
    this.host = host
  }

  /**
   * Runs the enabled blocks on `source` and returns the last one's output, or
   * `source` itself if there are none. The result belongs to the chain: it
   * stays valid until a later run finishes, or until reset().
   *
   * Runs can overlap, because a block may have to wait (for a Worker, say)
   * while the user keeps dragging a slider. Without care, an old run could
   * finish last and replace the newer result. So every run gets a number, and
   * one that is no longer the newest stops and returns null.
   */
  async run(source: F, blocks: readonly Block[]): Promise<F | null> {
    const id = ++this.latest
    const isCurrent = () => id === this.latest
    let image = source
    // Frees an image between two blocks. The source isn't ours to free.
    const release = (used: F) => {
      if (used !== source) this.host.release(used)
    }

    for (const block of blocks) {
      if (!block.enabled) continue
      let output: F | null
      try {
        output = await this.host.run(block, image, isCurrent)
      } catch (e) {
        release(image)
        // Nobody is waiting for an outdated run, so its errors don't matter either.
        if (!isCurrent()) return null
        throw e
      }
      release(image)
      if (!output) return null
      if (!isCurrent()) {
        this.host.release(output)
        return null
      }
      image = output
    }

    this.replaceResult(image === source ? null : image)
    return image
  }

  /** Stops the current run and frees the result. Call it when the source image changes. */
  reset() {
    this.latest++
    this.replaceResult(null)
  }

  private replaceResult(next: F | null) {
    if (this.result !== null) this.host.release(this.result)
    this.result = next
  }
}
